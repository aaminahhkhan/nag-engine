"""Real PostgreSQL, all project migrations, owner lock before trivial task count.

Uses a new disposable database exclusively on the isolated CI service. No
production data or credentials. Holding the existing occurrence lock forces
both requests to contend at the critical pre-count boundary.
"""
import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import UUID, uuid4
import psycopg
from psycopg.conninfo import conninfo_to_dict, make_conninfo

BASE = conninfo_to_dict(os.environ["REWARD_TEST_DSN"])
assert BASE["dbname"] == "reward_test" and BASE["host"] in ("127.0.0.1", "localhost")
DSN = make_conninfo(**{**BASE, "dbname": "task_reward_test"})
MIGRATIONS = Path(__file__).resolve().parents[2] / "migrations"
OWNER, OTHER = uuid4(), uuid4()

with psycopg.connect(make_conninfo(**{**BASE, "dbname": "postgres"}), autocommit=True) as admin:
    assert admin.execute("select count(*) from pg_database where datname='task_reward_test'").fetchone()[0] == 0
    admin.execute("create database task_reward_test")

def actor(conn, owner, sql, args=()):
    with conn.transaction():
        conn.execute("set local role authenticated")
        conn.execute("select set_config('test.uid',%s,true)", (str(owner),))
        return conn.execute(sql,args).fetchone()

def task(conn, owner, day):
    return actor(conn,owner,"select * from create_task('Small task','one_off',1::smallint,false,null,10,null,%s)",(day,))[1]

def complete(conn, owner, occurrence):
    return actor(conn,owner,"select complete_occurrence(%s,%s)",(occurrence,uuid4()))[0]

with psycopg.connect(DSN, autocommit=True) as control:
    control.execute("""
      create schema auth;
      create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
      create function auth.uid() returns uuid stable language sql as
        $$select nullif(current_setting('test.uid',true),'')::uuid$$;
      grant usage on schema auth to authenticated;
    """)
    for path in sorted(MIGRATIONS.glob("*.sql")):
        control.execute(path.read_text())
    control.execute("insert into auth.users(id,email) values(%s,'one@example.invalid'),(%s,'two@example.invalid')",(OWNER,OTHER))
    control.execute("update config set value='false'::jsonb where key='dev_tools_enabled'; update config set value='2'::jsonb where key='trivial_full_xp_per_day'; update config set value=to_jsonb('legacy_capped'::text) where key='task_earning_model'")
    day=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    old,first,second=(task(control,OWNER,day) for _ in range(3))
    full=complete(control,OWNER,old)["xp_awarded"]
    unrelated=task(control,OTHER,day)
    with (psycopg.connect(DSN) as gate, psycopg.connect(DSN) as a,
          psycopg.connect(DSN) as b, ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('occurrence_state:'||%s,0))",(str(OWNER),))
            futures=[pool.submit(complete,a,OWNER,first),pool.submit(complete,b,OWNER,second)]
            deadline=time.monotonic()+10
            while time.monotonic()<deadline:
                blocked=[control.execute("select cardinality(pg_blocking_pids(%s))",(c.info.backend_pid,)).fetchone()[0] for c in (a,b)]
                if all(blocked): break
                assert not any(f.done() for f in futures),"Task bypassed owner occurrence lock"
                time.sleep(.025)
            else: raise AssertionError("Both competing requests must reach the lock")
            # A different account must still be able to complete independently.
            assert complete(control,OTHER,unrelated)["xp_awarded"]==full
            gate.commit()
            values=[f.result(timeout=10)["xp_awarded"] for f in futures]
            assert sorted(values)==[full//2,full],values
        finally:
            gate.rollback()
    xp,coins,ledger_xp,ledger_coins=control.execute("""
      select xp_total,coins,
        (select sum(delta) from xp_ledger where user_id=%s),
        (select sum(delta) from coin_ledger where user_id=%s)
      from user_state where user_id=%s
    """,(OWNER,OWNER,OWNER)).fetchone()
    assert xp==ledger_xp==2*full+full//2
    assert coins==ledger_coins
print("PASS: latest full migrations, competing trivial completions consume distinct reward slots; independent owner and consistent wallet.")

# A second real multi-connection transaction proves a reviewed zone change
# serializes against stale clock writes, without blocking a different owner.
TRAVEL=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'travel@example.invalid')",(TRAVEL,))
    control.execute("update profiles set onboarded_at=now(),prayer_location='{\"enabled\":false}'::jsonb where user_id=%s",(TRAVEL,))
    day,hour=control.execute("select (public._now() at time zone 'UTC')::date,extract(hour from public._now() at time zone 'UTC')").fetchone()
    target="Etc/GMT-1" if hour<23 else "Etc/GMT+1"
    row=actor(control,TRAVEL,"select * from create_task('Untimed','one_off',1::smallint,false,null,10,null,%s)",(day,))
    reviewed=actor(control,TRAVEL,"select review_profile_timezone(%s)",(target,))[0]
    assert reviewed["applyAllowed"],reviewed["applyBlockers"]
    def wait_blocked(conn,future):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            if control.execute("select cardinality(pg_blocking_pids(%s))",(conn.info.backend_pid,)).fetchone()[0]:return
            assert not future.done(),"Calendar operation bypassed the owner lock"
            time.sleep(.025)
        raise AssertionError("Calendar operation failed to reach the owner lock")
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as saver,
          psycopg.connect(DSN) as writer,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(TRAVEL),))
            # Direct metadata update returns an explicit retry instead of
            # deadlocking on a row lock held before a trigger.
            try:
                actor(control,TRAVEL,"update tasks set title='Stale change' where id=%s returning id",(row[0],))
            except psycopg.errors.SerializationFailure: pass
            else: raise AssertionError("Raw task metadata bypassed calendar lock")
            apply_future=pool.submit(actor,saver,TRAVEL,"select apply_reviewed_profile_timezone(%s,%s,%s,%s)",(TRAVEL,uuid4(),reviewed["reviewRevision"],target))
            wait_blocked(saver,apply_future)
            stale_future=pool.submit(actor,writer,TRAVEL,"select * from create_reviewed_task('UTC',%s,'Old client clock','one_off',1::smallint,false,'09:00',10,null,%s)",(day,day))
            wait_blocked(writer,stale_future)
            assert task(control,OTHER,day) # unrelated owners continue
            gate.commit()
            result=apply_future.result(timeout=10)[0]
            assert result["outcome"]=="applied",result
            try: stale_future.result(timeout=10)
            except psycopg.errors.SerializationFailure: pass
            else: raise AssertionError("Stale clock request committed after timezone transition")
        finally:gate.rollback()
    assert control.execute("select count(*) from tasks where user_id=%s and title='Old client clock'",(TRAVEL,)).fetchone()[0]==0
    assert control.execute("select timezone from profiles where user_id=%s",(TRAVEL,)).fetchone()[0]==target
print("PASS: serialized reviewed calendar change, retryable raw metadata contention, queued stale clock rejected, independent owner still active.")

# Exact carry-forward vs old completion and two competing recovery requests.
# Both routes acquire the same canonical calendar lock before inspecting the
# source. This proves the original cannot mint a reward after retirement.
from datetime import timedelta

RECOVERY=uuid4()
RECOVERY_RETRY=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'carry@example.invalid'),(%s,'carry-retry@example.invalid')",(RECOVERY,RECOVERY_RETRY))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    yesterday=today-timedelta(days=1)
    def seed_past(owner):
        original=control.execute("insert into tasks(user_id,title,kind,effort,important,duration_min) values(%s,'Reviewed old task','one_off',2,false,20) returning id",(owner,)).fetchone()[0]
        occ=control.execute("insert into task_occurrences(user_id,task_id,occurrence_date,status) values(%s,%s,%s,'pending') returning id",(owner,original,yesterday)).fetchone()[0]
        control.execute("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values(%s,%s,1,0,false)",(owner,yesterday))
        return original,occ
    def carry(conn,owner,occ):
        return actor(conn,owner,"select carry_forward_one_off_task(%s,'UTC',%s,%s,%s,'Reviewed old task',2::smallint,false,20)",(owner,today,occ,yesterday))[0]
    def try_complete(conn,owner,occ):
        try:return complete(conn,owner,occ)
        except psycopg.Error as e:
            assert e.sqlstate=='55000' and 'already brought forward' in str(e),e
            return None
    def wait_on_lock(conn,future):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            if control.execute("select cardinality(pg_blocking_pids(%s))",(conn.info.backend_pid,)).fetchone()[0]:return
            assert not future.done(),"Recovery bypassed calendar lock"
            time.sleep(.025)
        raise AssertionError("Recovery request did not wait on owner lock")
    first,old_occ=seed_past(RECOVERY)
    closure=control.execute("select to_jsonb(d) from day_closures d where user_id=%s",(RECOVERY,)).fetchone()[0]
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,
          psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(RECOVERY),))
            carry_future=pool.submit(carry,a,RECOVERY,old_occ)
            wait_on_lock(a,carry_future)
            complete_future=pool.submit(try_complete,b,RECOVERY,old_occ)
            wait_on_lock(b,complete_future)
            gate.commit()
            carried=carry_future.result(timeout=10)
            original_result=complete_future.result(timeout=10)
            if carried["outcome"]=="carried":
                assert original_result is None
                assert control.execute("select status from task_occurrences where id=%s",(old_occ,)).fetchone()[0]=="pending"
                earned=complete(control,RECOVERY,UUID(carried["successor_occurrence_id"]))
            else:
                assert carried["outcome"]=="source_changed" and original_result is not None,carried
                earned=original_result
            assert control.execute("select count(*) from xp_ledger where user_id=%s and reason='task_completed'",(RECOVERY,)).fetchone()[0]==1
            assert control.execute("select xp_total from user_state where user_id=%s",(RECOVERY,)).fetchone()[0]==earned["xp_awarded"]
            assert control.execute("select to_jsonb(d) from day_closures d where user_id=%s",(RECOVERY,)).fetchone()[0]==closure
        finally:gate.rollback()
    _,retry_occ=seed_past(RECOVERY_RETRY)
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,
          psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(RECOVERY_RETRY),))
            f1=pool.submit(carry,a,RECOVERY_RETRY,retry_occ)
            wait_on_lock(a,f1)
            f2=pool.submit(carry,b,RECOVERY_RETRY,retry_occ)
            wait_on_lock(b,f2)
            assert task(control,OTHER,today),"Unrelated owner should proceed"
            gate.commit()
            one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert one==two and one["outcome"]=="carried",(one,two)
        finally:gate.rollback()
    assert control.execute("select count(*) from task_carry_forward_receipts where user_id=%s",(RECOVERY_RETRY,)).fetchone()[0]==1
    assert control.execute("select count(*) from tasks where user_id=%s and archived_at is null",(RECOVERY_RETRY,)).fetchone()[0]==1
    assert control.execute("select count(*) from xp_ledger where user_id=%s",(RECOVERY_RETRY,)).fetchone()[0]==0
print("PASS: competing carry-forward versus source completion gives one reward, exact concurrent recovery gives one successor, no history rewrite, unrelated owner proceeds.")

# Real competing proof operations exercise the private owner revision lock.
# This is not production data or a real uploaded photo.
import json
PROOF_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'proof-race@example.invalid')",(PROOF_OWNER,))
    def proof(name):
        return {"id":name,"title":"Fictional "+name,"note":"test only","createdAt":"2026-12-23T10:15:00.000Z","photo":{"mime":"image/png","base64":"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX9sAAAAASUVORK5CYII="}}
    def save_proof(conn,rev,card):
        return actor(conn,PROOF_OWNER,"select lifequest_save_achievement_backup(%s,%s,%s::jsonb)",(PROOF_OWNER,rev,json.dumps(card)))[0]
    def delete_proof(conn,rev,receipt):
        return actor(conn,PROOF_OWNER,"select lifequest_remove_achievement_backup(%s,%s,%s,%s)",(PROOF_OWNER,rev,receipt["id"],UUID(receipt["token"])))[0]
    def wait_proof(conn,future):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            if control.execute("select cardinality(pg_blocking_pids(%s))",(conn.info.backend_pid,)).fetchone()[0]:return
            assert not future.done(),"Proof write bypassed private owner revision lock"
            time.sleep(.025)
        raise AssertionError("Proof request did not wait on owner lock")
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,
          psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('achievement-backup:'||%s,0))",(str(PROOF_OWNER),))
            f1=pool.submit(save_proof,a,0,proof("first"));wait_proof(a,f1)
            f2=pool.submit(save_proof,b,0,proof("second"));wait_proof(b,f2)
            assert actor(control,OTHER,"select lifequest_achievement_backups(%s)",(OTHER,))[0]["rows"]==[]
            gate.commit()
            responses=[f1.result(timeout=10),f2.result(timeout=10)]
            assert sorted(r["outcome"] for r in responses)==["saved","stale"],responses
            winner=next(r for r in responses if r["outcome"]=="saved")
        finally:gate.rollback()
    assert save_proof(control,0,proof(winner["id"]))["outcome"]=="already_saved"
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,
          psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('achievement-backup:'||%s,0))",(str(PROOF_OWNER),))
            f1=pool.submit(delete_proof,a,1,winner);wait_proof(a,f1)
            f2=pool.submit(save_proof,b,0,proof(winner["id"]));wait_proof(b,f2)
            gate.commit()
            assert f1.result(timeout=10)["outcome"]=="removed"
            assert f2.result(timeout=10)["outcome"] in ("already_saved","stale")
        finally:gate.rollback()
    assert actor(control,PROOF_OWNER,"select lifequest_achievement_backups(%s)",(PROOF_OWNER,))[0]["rows"]==[]
print("PASS: real competing proof saves serialize; old retry cannot resurrect a deleted backup; unrelated owner proceeds.")

# The daily vow cap and an immutable correction share the calendar lock.
# Two connections replaying the same reviewed correction cannot debit twice.
VOW_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'vow-race@example.invalid')",(VOW_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(VOW_OWNER,))
    day=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    first,second=[control.execute("insert into promises(user_id,text,check_type) values(%s,'Fictional vow','vow') returning id",(VOW_OWNER,)).fetchone()[0] for _ in range(2)]
    def check_vow(conn,p,request):
        return actor(conn,VOW_OWNER,"select reviewed_vow_checkin(%s,'UTC',%s,%s,true,%s)",(VOW_OWNER,day,p,request))[0]
    paid=check_vow(control,first,uuid4())
    assert paid["trust_delta"]==1,paid
    result=control.execute("select id from promise_results where user_id=%s and promise_id=%s and result_date=%s",(VOW_OWNER,first,day)).fetchone()[0]
    request=uuid4()
    def correct_vow(conn,req):
        return actor(conn,VOW_OWNER,"select correct_vow_result(%s,'UTC',%s,%s,%s,'kept',1,%s)",(VOW_OWNER,day,first,result,req))[0]
    def wait_vow(conn,future):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            if control.execute("select cardinality(pg_blocking_pids(%s))",(conn.info.backend_pid,)).fetchone()[0]:return
            assert not future.done(),"A vow operation bypassed the calendar lock"
            time.sleep(.025)
        raise AssertionError("Vow operation did not reach the owner calendar lock")
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,
          psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(VOW_OWNER),))
            f1=pool.submit(correct_vow,a,request);wait_vow(a,f1)
            f2=pool.submit(correct_vow,b,request);wait_vow(b,f2)
            assert actor(control,OTHER,"select count(*) from vow_result_corrections")[0]==0
            gate.commit()
            c1,c2=f1.result(timeout=10),f2.result(timeout=10)
            assert c1==c2 and c1["trust_delta"]==-1 and c1["result"]=="broken",(c1,c2)
        finally:gate.rollback()
    assert check_vow(control,second,uuid4())["trust_delta"]==0
    assert control.execute("select count(*) from vow_result_corrections where user_id=%s",(VOW_OWNER,)).fetchone()[0]==1
    assert control.execute("select result,trust_delta from promise_results where id=%s",(result,)).fetchone()==("kept",1)
    assert control.execute("select sum(delta) from trust_ledger where user_id=%s and reason in ('vow_checkin','vow_correction')",(VOW_OWNER,)).fetchone()[0]==0
    # Older personal corrections serialize too, but can never debit the old award.
    past_id=control.execute("insert into promise_results(user_id,promise_id,result_date,result,trust_delta) values(%s,%s,%s::date-1,'kept',1) returning id",(VOW_OWNER,first,day)).fetchone()[0]
    state=control.execute("select to_jsonb(s) from user_state s where user_id=%s",(VOW_OWNER,)).fetchone()[0]
    ledger_count=control.execute("select count(*) from trust_ledger where user_id=%s",(VOW_OWNER,)).fetchone()[0]
    def personal_vow(conn,req):
        return actor(conn,VOW_OWNER,"select correct_older_vow_result(%s,'UTC',%s,%s,%s,%s::date-1,'kept',1,%s)",(VOW_OWNER,day,first,past_id,day,req))[0]
    past_request=uuid4()
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,
          psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(VOW_OWNER),))
            f1=pool.submit(personal_vow,a,past_request);wait_vow(a,f1)
            f2=pool.submit(personal_vow,b,past_request);wait_vow(b,f2)
            gate.commit()
            c1,c2=f1.result(timeout=10),f2.result(timeout=10)
            assert c1==c2 and c1["trust_delta"]==0 and c1["result"]=="broken",(c1,c2)
        finally:gate.rollback()
    try:
        personal_vow(control,uuid4())
    except psycopg.Error as error:
        assert "already_corrected" in str(error),error
    else:raise AssertionError("A second personal correction was accepted")
    assert control.execute("select result,trust_delta from promise_results where id=%s",(past_id,)).fetchone()==("kept",1)
    assert control.execute("select to_jsonb(s) from user_state s where user_id=%s",(VOW_OWNER,)).fetchone()[0]==state
    assert control.execute("select count(*) from trust_ledger where user_id=%s",(VOW_OWNER,)).fetchone()[0]==ledger_count
print("PASS: real concurrent vow correction replay yields one compensating receipt; original and daily gain cap preserved; older personal retry preserves the game state.")

# Imported local work gets one exact reviewed receipt, even with two
# competing connections and a later canonical task deletion.
GUEST_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'guest-race@example.invalid')",(GUEST_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(GUEST_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    import_id=uuid4()
    def receive_guest(conn,title='Fictional guest work'):
        return actor(conn,GUEST_OWNER,"select import_guest_plan_v2(%s,'UTC',%s,%s,%s,'one_off',2::smallint,true,'18:00',25,null,%s)",(GUEST_OWNER,today,import_id,title,today))[0]
    def wait_guest(conn,future):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            if control.execute("select cardinality(pg_blocking_pids(%s))",(conn.info.backend_pid,)).fetchone()[0]:return
            assert not future.done(),"Guest import bypassed its reviewed calendar lock"
            time.sleep(.025)
        raise AssertionError("Guest import did not reach exact owner lock")
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,
          psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(GUEST_OWNER),))
            f1=pool.submit(receive_guest,a);wait_guest(a,f1)
            f2=pool.submit(receive_guest,b);wait_guest(b,f2)
            assert task(control,OTHER,today)
            gate.commit()
            one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert one["task_id"]==two["task_id"] and sorted([one["imported"],two["imported"]])==[False,True],(one,two)
        finally:gate.rollback()
    assert control.execute("select count(*) from tasks where user_id=%s",(GUEST_OWNER,)).fetchone()[0]==1
    assert control.execute("select count(*) from xp_ledger where user_id=%s",(GUEST_OWNER,)).fetchone()[0]==0
    control.execute("delete from tasks where id=%s",(one["task_id"],))
    assert receive_guest(control)["task_id"]==one["task_id"]
    assert control.execute("select count(*) from tasks where user_id=%s",(GUEST_OWNER,)).fetchone()[0]==0
    assert control.execute("select count(*) from lifequest_private.guest_import_review_receipts where user_id=%s",(GUEST_OWNER,)).fetchone()[0]==1
print("PASS: real competing exact guest imports produce one canonical task and durable receipt after deletion; no XP awarded.")

# The new optional player look must use the same locked wallet as room goods.
# Two identical reviewed purchases produce one debit; a concurrent room
# purchase makes an outdated balance review fail closed rather than overspend.
LOOK_OWNER, COMPETING = uuid4(), uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'look@example.invalid'),(%s,'wallet-race@example.invalid')",(LOOK_OWNER,COMPETING))
    for owner,balance in [(LOOK_OWNER,90),(COMPETING,60)]:
        control.execute("update user_state set level=5,coins=%s where user_id=%s",(balance,owner))
        control.execute("insert into coin_ledger(user_id,delta,reason) values(%s,%s,'fixture')",(owner,balance))
    def buy_look(conn,owner,balance):
        return actor(conn,owner,"select buy_lifequest_player_look('raincoat_traveler',%s,45,%s)",(balance,owner))[0]
    def wait_wallet(conn,future):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            if control.execute("select cardinality(pg_blocking_pids(%s))",(conn.info.backend_pid,)).fetchone()[0]:return
            assert not future.done(),"Player look bypassed canonical wallet lock"
            time.sleep(.025)
        raise AssertionError("Player look did not wait for wallet lock")
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select user_id from user_state where user_id=%s for update",(LOOK_OWNER,))
            f1=pool.submit(buy_look,a,LOOK_OWNER,90);wait_wallet(a,f1)
            f2=pool.submit(buy_look,b,LOOK_OWNER,90);wait_wallet(b,f2)
            gate.commit();one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert sorted([one['outcome'],two['outcome']])==['already_owned','purchased'],(one,two)
            assert control.execute("select coins,player_look_owned,equipped_character from user_state where user_id=%s",(LOOK_OWNER,)).fetchone()==(45,['raincoat_traveler'],None)
            assert control.execute("select count(*),sum(delta) from coin_ledger where user_id=%s and reason='player_look_purchase'",(LOOK_OWNER,)).fetchone()==(1,-45)
            gate.execute("set local role authenticated");gate.execute("select set_config('test.uid',%s,true)",(str(COMPETING),))
            room=gate.execute("select x_rewards_action('buy','lamp',%s)",(COMPETING,)).fetchone()[0];assert room['outcome']=='purchased'
            f=pool.submit(buy_look,a,COMPETING,60);wait_wallet(a,f);gate.commit()
            stale=f.result(timeout=10);assert stale['outcome']=='wallet_changed' and stale['coins']==40,stale
            assert buy_look(control,COMPETING,40)['outcome']=='not_enough_coins'
            assert control.execute("select count(*) from coin_ledger where user_id=%s and reason='player_look_purchase'",(COMPETING,)).fetchone()[0]==0
        finally:gate.rollback()
print("PASS: real concurrent look purchases debit once; competing room purchase invalidates old wallet review.")

# Earning a photo is tied to actual canonical progression, even if the
# player doesn't open the room until later. Two devices trying to view the
# same photo concurrently can produce only one first-view reaction.
PHOTO_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'photo-race@example.invalid')",(PHOTO_OWNER,))
    control.execute("update user_state set level=20,trust=75 where user_id=%s",(PHOTO_OWNER,))
    control.execute("update user_state set level=1,trust=0 where user_id=%s",(PHOTO_OWNER,))
    before=control.execute("select xp_total,coins,trust,earned_room_photos,viewed_room_photos from user_state where user_id=%s",(PHOTO_OWNER,)).fetchone()
    assert before[3:]==(['nap','mic','caught'],[]),before
    def view_photo(conn):
        return actor(conn,PHOTO_OWNER,"select x_room_photo_progress('nap',%s)",(PHOTO_OWNER,))[0]
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select user_id from user_state where user_id=%s for update",(PHOTO_OWNER,))
            f1=pool.submit(view_photo,a);wait_wallet(a,f1)
            f2=pool.submit(view_photo,b);wait_wallet(b,f2)
            gate.commit();first,second=f1.result(timeout=10),f2.result(timeout=10)
            assert sorted([first['first_view'],second['first_view']])==[False,True],(first,second)
        finally:gate.rollback()
    after=control.execute("select xp_total,coins,trust,earned_room_photos,viewed_room_photos from user_state where user_id=%s",(PHOTO_OWNER,)).fetchone()
    assert after==(*before[:4],['nap']),after
print("PASS: photo milestone survives unopened-room progression drop; concurrent devices get one first-view receipt.")

# Gift photo progress is a consequence of the canonical fifth-day gift, not a
# second claim endpoint. Concurrent legacy and reviewed clients earn once.
GIFT_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'gift-photo-race@example.invalid')",(GIFT_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(GIFT_OWNER,))
    control.execute("insert into x_rewards(user_id,gift_day,last_gift_date,gift_timezone) values(%s,4,(statement_timestamp() at time zone 'UTC')::date-1,'UTC')",(GIFT_OWNER,))
    def gift_photo(conn,legacy=False):
        if legacy:return actor(conn,GIFT_OWNER,"select x_rewards_action('gift',null)")[0]
        return actor(conn,GIFT_OWNER,"select x_rewards_action('gift',null,%s)",(GIFT_OWNER,))[0]
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select user_id from user_state where user_id=%s for update",(GIFT_OWNER,))
            f1=pool.submit(gift_photo,a,True);wait_wallet(a,f1)
            f2=pool.submit(gift_photo,b);wait_wallet(b,f2)
            gate.commit();one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert sorted([one['outcome'],two['outcome']])==['already_claimed','gift_claimed'],(one,two)
            assert control.execute("select gift_day,gift_photo_pieces from x_rewards where user_id=%s",(GIFT_OWNER,)).fetchone()==(5,1)
            assert control.execute("select count(*),sum(delta) from coin_ledger where user_id=%s and reason='x_daily_gift'",(GIFT_OWNER,)).fetchone()==(1,15)
        finally:gate.rollback()
print("PASS: simultaneous legacy and owner-bound fifth gift earns one fragment and one original Coin receipt.")

# The seventh-day note is also recorded atomically in the original gift
# transaction; competing devices cannot advance it twice.
NOTE_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'gift-note-race@example.invalid')",(NOTE_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(NOTE_OWNER,))
    control.execute("insert into x_rewards(user_id,gift_day,last_gift_date,gift_timezone) values(%s,6,(statement_timestamp() at time zone 'UTC')::date-1,'UTC')",(NOTE_OWNER,))
    def gift_note(conn):
        return actor(conn,NOTE_OWNER,"select x_rewards_action('gift',null,%s)",(NOTE_OWNER,))[0]
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select user_id from user_state where user_id=%s for update",(NOTE_OWNER,))
            f1=pool.submit(gift_note,a);wait_wallet(a,f1)
            f2=pool.submit(gift_note,b);wait_wallet(b,f2)
            gate.commit();one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert sorted([one['outcome'],two['outcome']])==['already_claimed','gift_claimed'],(one,two)
            assert control.execute("select gift_day,gift_note_pages from x_rewards where user_id=%s",(NOTE_OWNER,)).fetchone()==(7,1)
            assert control.execute("select count(*),sum(delta) from coin_ledger where user_id=%s and reason='x_daily_gift'",(NOTE_OWNER,)).fetchone()==(1,40)
        finally:gate.rollback()
print("PASS: two concurrent seventh-step gift claims earn one authored note page and one original Coin receipt.")

# A style purchase shares the canonical wallet with physical room goods and
# the existing player look. Two devices cannot debit the same item twice.
STYLE_OWNER,STYLE_COMPETITOR=uuid4(),uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'style-race@example.invalid'),(%s,'style-wallet@example.invalid')",(STYLE_OWNER,STYLE_COMPETITOR))
    for owner in (STYLE_OWNER,STYLE_COMPETITOR):
        control.execute("update user_state set level=5,coins=90 where user_id=%s",(owner,))
        control.execute("insert into coin_ledger(user_id,delta,reason) values(%s,90,'fixture')",(owner,))
    def buy_style(conn,owner):
        return actor(conn,owner,"select buy_lifequest_player_style('rainy_teal',90,55,%s)",(owner,))[0]
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select user_id from user_state where user_id=%s for update",(STYLE_OWNER,))
            f1=pool.submit(buy_style,a,STYLE_OWNER);wait_wallet(a,f1)
            f2=pool.submit(buy_style,b,STYLE_OWNER);wait_wallet(b,f2)
            gate.commit();one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert sorted([one['outcome'],two['outcome']])==['already_owned','purchased'],(one,two)
            assert control.execute("select coins,player_style_owned,equipped_theme from user_state where user_id=%s",(STYLE_OWNER,)).fetchone()==(35,['rainy_teal'],None)
            assert control.execute("select count(*),sum(delta) from coin_ledger where user_id=%s and reason='player_style_purchase'",(STYLE_OWNER,)).fetchone()==(1,-55)
            gate.execute("set local role authenticated");gate.execute("select set_config('test.uid',%s,true)",(str(STYLE_COMPETITOR),))
            room=gate.execute("select x_rewards_action('buy','lamp',%s)",(STYLE_COMPETITOR,)).fetchone()[0];assert room['outcome']=='purchased'
            f=pool.submit(buy_style,a,STYLE_COMPETITOR);wait_wallet(a,f);gate.commit()
            stale=f.result(timeout=10);assert stale['outcome']=='wallet_changed' and stale['coins']==70,stale
            assert control.execute("select count(*) from coin_ledger where user_id=%s and reason='player_style_purchase'",(STYLE_COMPETITOR,)).fetchone()[0]==0
        finally:gate.rollback()
print("PASS: competing style purchases debit once and the room-wallet race rejects the stale review.")

# A reviewed promise is a single, exact creation even when two devices retry
# before the response arrives. A different request for the same check is
# refused, not awarded as a second source of Trust.
PROMISE_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'promise-review-race@example.invalid')",(PROMISE_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(PROMISE_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    request=uuid4()
    def add_promise(conn,request=request):
        return actor(conn,PROMISE_OWNER,"select create_reviewed_promise(%s,'UTC',%s,%s,'Finish two tasks','task_linked','{\"task_goal\":\"count\",\"min_tasks\":2}'::jsonb)",(PROMISE_OWNER,today,request))[0]
    with (psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool):
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(PROMISE_OWNER),))
            f1=pool.submit(add_promise,a);wait_wallet(a,f1)
            f2=pool.submit(add_promise,b);wait_wallet(b,f2)
            gate.commit();one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert one['promise_id']==two['promise_id'] and sorted([one['replayed'],two['replayed']])==[False,True],(one,two)
        finally:gate.rollback()
    assert add_promise(control,uuid4())['reason']=='duplicate_check'
    assert control.execute("select count(*) from promises where user_id=%s",(PROMISE_OWNER,)).fetchone()[0]==1
    assert control.execute("select count(*) from lifequest_private.reviewed_promise_creation where user_id=%s",(PROMISE_OWNER,)).fetchone()[0]==1
print("PASS: competing reviewed promise creation produces one exact receipt and one active task check.")

# A selected task can disappear while a second device confirms its review.
# Calendar serialization must reject that stale review rather than creating
# an orphaned promise or a duplicate Trust source.
SELECTED_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'selected-promise-race@example.invalid')",(SELECTED_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(SELECTED_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    task=actor(control,SELECTED_OWNER,"select task_id from create_task('Selected report','one_off',1::smallint,false,null,15,null,%s)",(today,))[0]
    request=uuid4()
    def add_selected(conn):
        return actor(conn,SELECTED_OWNER,"select create_reviewed_promise(%s,'UTC',%s,%s,'Finish the report','task_linked',jsonb_build_object('task_goal','selected','task_id',%s::text,'task_title','Selected report','task_kind','one_off'))",(SELECTED_OWNER,today,request,task))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as other,ThreadPoolExecutor(max_workers=1) as pool:
        try:
            gate.execute("set local role authenticated")
            gate.execute("select set_config('test.uid',%s,true)",(str(SELECTED_OWNER),))
            gate.execute("select delete_task(%s,%s)",(task,uuid4()))
            future=pool.submit(add_selected,other)
            wait_wallet(other,future)
            gate.commit()
            assert future.result(timeout=10)['reason']=='target_changed'
        finally:gate.rollback()
    assert control.execute("select count(*) from promises where user_id=%s",(SELECTED_OWNER,)).fetchone()[0]==0
    assert control.execute("select count(*) from lifequest_private.reviewed_promise_creation where user_id=%s",(SELECTED_OWNER,)).fetchone()[0]==0
print("PASS: concurrent task deletion refuses an exact selected-promise review without writing a receipt.")

# The same historical prayer evidence correction must compensate only once,
# even when both devices resend the exact reviewed receipt concurrently.
PRAYER_CORRECTION_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'prayer-correction-race@example.invalid')",(PRAYER_CORRECTION_OWNER,))
    control.execute("update profiles set timezone='UTC',prayer_location='{\"enabled\":true}'::jsonb where user_id=%s",(PRAYER_CORRECTION_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    promise=control.execute("""insert into promises(user_id,text,check_type,params,starts_at)
      values(%s,'Review Isha evidence','prayer_linked','{"prayer_goal":"selected","prayer":"isha","timing":"in_window"}',public._now()-interval '3 days') returning id""",(PRAYER_CORRECTION_OWNER,)).fetchone()[0]
    control.execute("""insert into prayer_occurrences(user_id,prayer,occurrence_date,window_start,window_end)
      values(%s,'isha',%s::date-1,(%s::date-1)::timestamp+interval '20 hours',(%s::date-1)::timestamp+interval '23 hours')""",(PRAYER_CORRECTION_OWNER,today,today,today))
    delta=control.execute("select adjust_trust(%s,2,'promise_kept_auto','promise',%s)",(PRAYER_CORRECTION_OWNER,promise)).fetchone()[0]['trust_delta']
    assert delta==2
    result=control.execute("insert into promise_results(user_id,promise_id,result_date,result,trust_delta) values(%s,%s,%s::date-1,'kept',%s) returning id",(PRAYER_CORRECTION_OWNER,promise,today,delta)).fetchone()[0]
    request=uuid4()
    def fix_prayer(conn):
        return actor(conn,PRAYER_CORRECTION_OWNER,"select correct_prayer_promise_evidence(%s,'UTC',%s,%s,%s,'kept',2,'broken',%s)",(PRAYER_CORRECTION_OWNER,today,promise,result,request))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(PRAYER_CORRECTION_OWNER),))
            f1=pool.submit(fix_prayer,a);wait_wallet(a,f1)
            f2=pool.submit(fix_prayer,b);wait_wallet(b,f2)
            gate.commit();one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert one==two and one['trust_delta']==-2,(one,two)
        finally:gate.rollback()
    assert control.execute("select count(*) from prayer_promise_corrections where user_id=%s",(PRAYER_CORRECTION_OWNER,)).fetchone()[0]==1
    assert control.execute("select count(*),sum(delta) from trust_ledger where user_id=%s and reason='prayer_promise_correction'",(PRAYER_CORRECTION_OWNER,)).fetchone()==(1,-2)
    assert control.execute("select result from promise_results where id=%s",(result,)).fetchone()[0]=='kept'
print("PASS: concurrent prayer evidence correction compensates the original Trust once and preserves the original result.")

# Proof attachment is an explicit record, with no reward path. Competing
# retries cannot attach a card or produce another result twice.
PROOF_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'proof-promise-race@example.invalid')",(PROOF_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(PROOF_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    promise=actor(control,PROOF_OWNER,"select create_reviewed_promise(%s,'UTC',%s,%s,'Document this work','proof','{\"proof_goal\":\"photo_note\"}'::jsonb)",(PROOF_OWNER,today,uuid4()))[0]['promise_id']
    card_time=control.execute("select public._now()").fetchone()[0]
    request=uuid4()
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(PROOF_OWNER,)).fetchone()
    def proof_link(conn):
        return actor(conn,PROOF_OWNER,"select complete_proof_promise(%s,'UTC',%s,%s,%s,'device','proof-race-card',%s,null)",(PROOF_OWNER,today,promise,request,card_time))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(PROOF_OWNER),))
            f1=pool.submit(proof_link,a);wait_wallet(a,f1)
            f2=pool.submit(proof_link,b);wait_wallet(b,f2)
            gate.commit();one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert one['id']==two['id'] and one['result_id']==two['result_id'] and sorted([one['replayed'],two['replayed']])==[False,True],(one,two)
        finally:gate.rollback()
    assert control.execute("select count(*) from proof_promise_links where user_id=%s",(PROOF_OWNER,)).fetchone()[0]==1
    assert control.execute("select count(*),sum(trust_delta) from promise_results where user_id=%s",(PROOF_OWNER,)).fetchone()==(1,0)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(PROOF_OWNER,)).fetchone()==before
print("PASS: concurrent proof reference attachment creates one receipt and zero reward change.")

# Grace purchase and use are separate, exact virtual-wallet transactions.
GRACE_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'grace-race@example.invalid')",(GRACE_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(GRACE_OWNER,))
    control.execute("update user_state set level=5,coins=80 where user_id=%s",(GRACE_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    request=uuid4()
    def buy_grace(conn):
        return actor(conn,GRACE_OWNER,"select buy_streak_grace(%s,'UTC',%s,%s,80,25)",(GRACE_OWNER,today,request))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(GRACE_OWNER),))
            f1=pool.submit(buy_grace,a);wait_wallet(a,f1)
            f2=pool.submit(buy_grace,b);wait_wallet(b,f2)
            gate.commit();one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert one['outcome']==two['outcome']=='purchased' and sorted([one['replayed'],two['replayed']])==[False,True],(one,two)
        finally:gate.rollback()
    assert control.execute("select coins from user_state where user_id=%s",(GRACE_OWNER,)).fetchone()[0]==55
    assert control.execute("select count(*),sum(delta) from coin_ledger where user_id=%s and reason='streak_grace_purchase'",(GRACE_OWNER,)).fetchone()==(1,-25)
    # An older earned pass and the actual two closed-day records simulate
    # next-day eligibility without touching the global development clock.
    control.execute("update streak_grace_tokens set earned_day=%s::date-1 where user_id=%s",(today,GRACE_OWNER))
    control.execute("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values(%s,%s::date-2,1,1,true),(%s,%s::date-1,1,0,false)",(GRACE_OWNER,today,GRACE_OWNER,today))
    use_req=uuid4()
    before=control.execute("select xp_total,coins,trust,streak_current,streak_best from user_state where user_id=%s",(GRACE_OWNER,)).fetchone()
    def use_grace(conn):
        return actor(conn,GRACE_OWNER,"select use_streak_grace(%s,'UTC',%s,%s,%s::date-1,1,1,%s)",(GRACE_OWNER,today,request,today,use_req))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(GRACE_OWNER),))
            f1=pool.submit(use_grace,a);wait_wallet(a,f1)
            f2=pool.submit(use_grace,b);wait_wallet(b,f2)
            gate.commit();one,two=f1.result(timeout=10),f2.result(timeout=10)
            assert one['outcome']==two['outcome']=='used' and sorted([one['replayed'],two['replayed']])==[False,True],(one,two)
        finally:gate.rollback()
    assert control.execute("select count(*) from streak_grace_tokens where user_id=%s and used_day is not null",(GRACE_OWNER,)).fetchone()[0]==1
    assert control.execute("select xp_total,coins,trust,streak_current,streak_best from user_state where user_id=%s",(GRACE_OWNER,)).fetchone()==before
print("PASS: competing grace purchases debit once and competing uses preserve canonical streak and Trust.")

# Concurrent out-of-order day closure is chronological, including a missed
# important day, even if the newer request reaches the calendar lock first.
CLOSURE_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'closure-race@example.invalid')",(CLOSURE_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(CLOSURE_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    for offset,status,important in [(3,'done',False),(2,'pending',True),(1,'done',False)]:
        ident=control.execute("insert into tasks(user_id,title,kind,important) values(%s,'Closure fixture','one_off',%s) returning id",(CLOSURE_OWNER,important)).fetchone()[0]
        control.execute("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values(%s,%s,%s::date-%s,%s,case when %s='done' then now() else null end)",(CLOSURE_OWNER,ident,today,offset,status,status))
    start_trust=control.execute("select trust from user_state where user_id=%s",(CLOSURE_OWNER,)).fetchone()[0]
    def settle(conn,offset,legacy):
        if legacy:
            return actor(conn,CLOSURE_OWNER,"select close_day(%s::date-%s)",(today,offset))[0]
        return actor(conn,CLOSURE_OWNER,"select close_day(%s::date-%s,%s,'UTC',%s)",(today,offset,CLOSURE_OWNER,today))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(CLOSURE_OWNER),))
            f1=pool.submit(settle,a,1,True);wait_wallet(a,f1)
            f2=pool.submit(settle,b,2,False);wait_wallet(b,f2)
            gate.commit()
            assert f1.result(timeout=10)['streak_current']==1
            assert f2.result(timeout=10)['already_closed'] is True
        finally:gate.rollback()
    assert control.execute("select streak_current,streak_best,trust from user_state where user_id=%s",(CLOSURE_OWNER,)).fetchone()==(1,1,start_trust+1)
    assert control.execute("select count(*) from day_closures where user_id=%s",(CLOSURE_OWNER,)).fetchone()[0]==7
    assert control.execute("select count(*),sum(delta) from trust_ledger where user_id=%s and ref_type='day_closure'",(CLOSURE_OWNER,)).fetchone()==(3,1)
print("PASS: competing newest-first day closures settle actual missed days in order and cannot double-credit progression.")

# A full reviewed streak goal may be completed in only one transaction,
# even when two devices reopen after the last day closes.
GOAL_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'streak-goal-race@example.invalid')",(GOAL_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(GOAL_OWNER,))
    control.execute("update user_state set level=10 where user_id=%s",(GOAL_OWNER,))
    control.execute("update config set value='true'::jsonb where key='dev_tools_enabled';update config set value='-5760'::jsonb where key='dev_clock_offset_minutes'")
    try:
        day=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
        from datetime import timedelta
        rule={"streak_goal":"consecutive_good_days","target_days":3,"start_day":str(day+timedelta(days=1)),"streak_zone":"UTC"}
        from psycopg.types.json import Jsonb
        result=actor(control,GOAL_OWNER,"select create_reviewed_promise(%s,'UTC',%s,%s,'Build a real streak','streak',%s)",(GOAL_OWNER,day,uuid4(),Jsonb(rule)))[0]
        assert result['ok'],result
        promise=result['promise_id']
    finally:
        control.execute("update config set value='false'::jsonb where key='dev_tools_enabled';update config set value='0'::jsonb where key='dev_clock_offset_minutes'")
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    for offset in (3,2,1):
        ident=control.execute("insert into tasks(user_id,title,kind,important) values(%s,'Good day','one_off',false) returning id",(GOAL_OWNER,)).fetchone()[0]
        control.execute("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values(%s,%s,%s::date-%s,'done',now())",(GOAL_OWNER,ident,today,offset))
    def goal_evaluate(conn):
        return actor(conn,GOAL_OWNER,"select evaluate_promises(%s,%s,'UTC',%s)",(today,GOAL_OWNER,today))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(GOAL_OWNER),))
            f1=pool.submit(goal_evaluate,a);wait_wallet(a,f1)
            f2=pool.submit(goal_evaluate,b);wait_wallet(b,f2)
            gate.commit()
            assert sorted([f1.result(timeout=10)['kept_count'],f2.result(timeout=10)['kept_count']])==[0,1]
        finally:gate.rollback()
    assert control.execute("select status from promises where id=%s",(promise,)).fetchone()[0]=='kept'
    assert control.execute("select count(*),sum(trust_delta) from promise_results where user_id=%s and promise_id=%s",(GOAL_OWNER,promise)).fetchone()==(1,2)
    assert control.execute("select count(*),sum(delta) from trust_ledger where user_id=%s and reason='promise_kept_auto'",(GOAL_OWNER,)).fetchone()==(1,2)
print("PASS: competing streak-goal evaluations use saved consecutive days and finish exactly once.")

# A free monthly perk wins over a stale paid review, even if the shop
# request reaches the lock first. Competing claims share one durable slot.
MONTHLY_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'monthly-grace-race@example.invalid')",(MONTHLY_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(MONTHLY_OWNER,))
    control.execute("update user_state set level=10,coins=80 where user_id=%s",(MONTHLY_OWNER,))
    today,month=control.execute("select (public._now() at time zone 'UTC')::date,date_trunc('month',public._now() at time zone 'UTC')::date").fetchone()
    req=uuid4()
    def claim(conn):
        return actor(conn,MONTHLY_OWNER,"select claim_monthly_streak_grace(%s,'UTC',%s,%s,%s)",(MONTHLY_OWNER,today,req,month))[0]
    def buy(conn):
        return actor(conn,MONTHLY_OWNER,"select buy_streak_grace(%s,'UTC',%s,%s,80,25)",(MONTHLY_OWNER,today,uuid4()))[0]
    before=control.execute("select coins,trust,xp_total,streak_current,streak_best from user_state where user_id=%s",(MONTHLY_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(MONTHLY_OWNER),))
            f1=pool.submit(buy,a);wait_wallet(a,f1)
            f2=pool.submit(claim,b);wait_wallet(b,f2)
            gate.commit()
            assert f1.result(timeout=10)['outcome']=='monthly_available'
            assert f2.result(timeout=10)['outcome']=='claimed'
        finally:gate.rollback()
    with psycopg.connect(DSN,autocommit=True) as a:
        assert claim(a)['replayed'] is True
        assert buy(a)['outcome']=='already_owned'
    assert control.execute("select count(*) from streak_grace_tokens where user_id=%s and source='monthly'",(MONTHLY_OWNER,)).fetchone()[0]==1
    assert control.execute("select coins,trust,xp_total,streak_current,streak_best from user_state where user_id=%s",(MONTHLY_OWNER,)).fetchone()==before
    assert control.execute("select count(*) from coin_ledger where user_id=%s and reason='streak_grace_purchase'",(MONTHLY_OWNER,)).fetchone()[0]==0
print("PASS: competing paid and monthly grace requests preserve the free entitlement and original wallet.")

# Two requests compete for the final 25 XP on different occurrence dates.
# Both are legitimate open tasks; both finish, only one receives credit.
BUDGET_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'bounded-reward-race@example.invalid')",(BUDGET_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(BUDGET_OWNER,))
    control.execute("update config set value='100'::jsonb where key='task_daily_xp_budget'")
    try:
        today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
        from datetime import timedelta
        def important(day):
            return actor(control,BUDGET_OWNER,"select * from create_task('Budget fixture','one_off',5::smallint,true,null,25,null,%s)",(day,))[1]
        first=important(today)
        a_occ=important(today)
        b_occ=important(today-timedelta(days=1))
        assert complete(control,BUDGET_OWNER,first)['xp_awarded']==75
        with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
            try:
                gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(BUDGET_OWNER),))
                f1=pool.submit(complete,a,BUDGET_OWNER,a_occ);wait_wallet(a,f1)
                f2=pool.submit(complete,b,BUDGET_OWNER,b_occ);wait_wallet(b,f2)
                gate.commit()
                assert sorted([f1.result(timeout=10)['xp_awarded'],f2.result(timeout=10)['xp_awarded']])==[0,25]
            finally:gate.rollback()
        assert control.execute("select count(*),sum(xp_awarded),sum(coins_awarded) from task_occurrences where user_id=%s and status='done'",(BUDGET_OWNER,)).fetchone()==(3,100,20)
        assert control.execute("select xp_total,coins from user_state where user_id=%s",(BUDGET_OWNER,)).fetchone()==(100,20)
    finally:
        control.execute("update config set value='300'::jsonb where key='task_daily_xp_budget'")
print("PASS: competing task checkmarks on different dates share the same actual-day reward budget without blocking completion.")

# Two stale reviews of a closed occurrence cannot both append revision 1;
# the winning completed report also prevents a stale carry-forward.
CORRECTION_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'task-correction-race@example.invalid')",(CORRECTION_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(CORRECTION_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    old=today-timedelta(days=1)
    source=actor(control,CORRECTION_OWNER,"select * from create_task('Correction fixture','one_off',2::smallint,false,null,25,null,%s)",(old,))[1]
    actor(control,CORRECTION_OWNER,"select close_day(%s)",(old,))
    before=control.execute("select xp_total,coins,trust,streak_current from user_state where user_id=%s",(CORRECTION_OWNER,)).fetchone()
    def correct_history(conn,request):
        return actor(conn,CORRECTION_OWNER,"select correct_closed_task_history(%s,'UTC',%s,%s,%s,'Correction fixture','pending',0,'done',%s)",(CORRECTION_OWNER,today,old,source,request))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(CORRECTION_OWNER),))
            f1=pool.submit(correct_history,a,uuid4());wait_wallet(a,f1)
            f2=pool.submit(correct_history,b,uuid4());wait_wallet(b,f2)
            gate.commit()
            assert sorted([f1.result(timeout=10)['outcome'],f2.result(timeout=10)['outcome']])==['saved','source_changed']
        finally:gate.rollback()
    assert control.execute("select count(*) from task_history_corrections where user_id=%s",(CORRECTION_OWNER,)).fetchone()[0]==1
    assert actor(control,CORRECTION_OWNER,"select carry_forward_one_off_task(%s,'UTC',%s,%s,%s,'Correction fixture',2::smallint,false,25)",(CORRECTION_OWNER,today,source,old))[0]['outcome']=='source_changed'
    assert control.execute("select xp_total,coins,trust,streak_current from user_state where user_id=%s",(CORRECTION_OWNER,)).fetchone()==before
    assert control.execute("select status from task_occurrences where id=%s",(source,)).fetchone()[0]=='pending'
print("PASS: competing personal history corrections append one revision and block stale carry-forward without rewriting rewards.")

# New default model: no checkbox grants spendable currency, but an actual
# explicitly confirmed timed session can be claimed once under contention.
FOCUS_OWNER, FOCUS_OTHER = uuid4(),uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("update config set value=to_jsonb('focus'::text) where key='task_earning_model'")
    control.execute("insert into auth.users(id,email) values(%s,'focus-race@example.invalid'),(%s,'focus-other@example.invalid')",(FOCUS_OWNER,FOCUS_OTHER))
    control.execute("update profiles set timezone='UTC' where user_id in (%s,%s)",(FOCUS_OWNER,FOCUS_OTHER))
    day=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    occ=actor(control,FOCUS_OWNER,"select occurrence_id from create_task('Focus race check','one_off',1::smallint,false,null,10,null,%s)",(day,))[0]
    session_a,session_b=uuid4(),uuid4()
    def earn(conn,action,id,minutes=None,owner=FOCUS_OWNER):
        return actor(conn,owner,"select reviewed_focus_reward_action(%s,%s,%s,%s)",(owner,action,id,minutes))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(FOCUS_OWNER),))
            f1=pool.submit(earn,a,"start",session_a,15);wait_wallet(a,f1)
            f2=pool.submit(earn,b,"start",session_b,25);wait_wallet(b,f2)
            gate.commit();receipts=[f1.result(timeout=10),f2.result(timeout=10)]
            assert sorted(r['outcome'] for r in receipts)==['active','active_exists']
            assert receipts[0]['id']==receipts[1]['id']
        finally:gate.rollback()
    actual=UUID(receipts[0]['id']);mins=receipts[0]['duration_minutes']
    assert earn(control,'view',actual,owner=FOCUS_OTHER)['outcome']=='none'
    assert earn(control,'confirm',actual)['outcome']=='too_early'
    control.execute("update focus_reward_sessions set starts_at=clock_timestamp()-make_interval(secs=>%s) where user_id=%s and id=%s",(mins*30+10,FOCUS_OWNER,actual))
    assert earn(control,'confirm',actual)['outcome']=='confirmed'
    control.execute("update focus_reward_sessions set starts_at=starts_at-make_interval(secs=>%s),confirmed_at=confirmed_at-make_interval(secs=>%s) where user_id=%s and id=%s",(mins*30+10,mins*30+10,FOCUS_OWNER,actual))
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,psycopg.connect(DSN) as c,ThreadPoolExecutor(max_workers=3) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(FOCUS_OWNER),))
            f1=pool.submit(earn,a,"claim",actual);wait_wallet(a,f1)
            f2=pool.submit(earn,b,"claim",actual);wait_wallet(b,f2)
            f3=pool.submit(complete,c,FOCUS_OWNER,occ);wait_wallet(c,f3)
            gate.commit()
            for claim in [f1.result(timeout=10),f2.result(timeout=10)]:
                assert (claim['outcome'],claim['xp_awarded'],claim['coins_awarded'])==('claimed',mins,mins//15)
            checked=f3.result(timeout=10);assert checked['xp_awarded']==0 and checked['coins_awarded']==0 and checked['earning_model']=='focus'
        finally:gate.rollback()
    assert control.execute("select xp_total,coins from user_state where user_id=%s",(FOCUS_OWNER,)).fetchone()==(mins,mins//15)
    assert control.execute("select count(*),sum(delta) from xp_ledger where user_id=%s",(FOCUS_OWNER,)).fetchone()==(1,mins)
    assert control.execute("select count(*),sum(delta) from coin_ledger where user_id=%s",(FOCUS_OWNER,)).fetchone()==(1,mins//15)
    assert control.execute("select status from task_occurrences where id=%s",(occ,)).fetchone()[0]=='done'
    actor(control,FOCUS_OWNER,"select uncomplete_occurrence(%s,%s)",(occ,uuid4()))
    assert control.execute("select xp_total,coins from user_state where user_id=%s",(FOCUS_OWNER,)).fetchone()==(mins,mins//15)
print("PASS: competing starts share one actual session; concurrent focus claims and zero-credit checkbox complete once, exact ledger and undo isolation.")

# Two overlapping multi-task reviews contend on one account calendar. Each
# would be valid in isolation, but the loser must never retain its first row
# or its confirmed move event when the second row conflicts.
from datetime import datetime,timezone
BATCH_PLAN_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'batch-plan-race@example.invalid')",(BATCH_PLAN_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(BATCH_PLAN_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    target=today+timedelta(days=1)
    def create_plan_task(title,time):
        tid,oid=actor(control,BATCH_PLAN_OWNER,"select task_id,occurrence_id from create_task(%s,'one_off',2::smallint,false,null,25,null,%s)",(title,target))
        start=datetime.fromisoformat(str(target)+"T"+time+":00+00:00")
        return {"id":str(oid),"task_id":str(tid),"title":title,"minutes":25,"time":time,"at":start.isoformat(),"end_at":(start+timedelta(minutes=25)).isoformat()}
    plans=[{"day":str(target),"start":"08:00","end":"12:00","rest":0,"rows":[create_plan_task("Plan A first","09:00"),create_plan_task("Plan A second","10:00")]},
           {"day":str(target),"start":"08:00","end":"12:00","rest":0,"rows":[create_plan_task("Plan B first","08:00"),create_plan_task("Plan B second","10:10")]}]
    requests=[uuid4(),uuid4()]
    def schedule_batch(conn,i):
        return actor(conn,BATCH_PLAN_OWNER,"select save_reviewed_agenda_schedule(%s,'UTC',%s,%s,%s::jsonb)",(BATCH_PLAN_OWNER,today,requests[i],json.dumps(plans[i])))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(BATCH_PLAN_OWNER),))
            f1=pool.submit(schedule_batch,a,0);wait_wallet(a,f1)
            f2=pool.submit(schedule_batch,b,1);wait_wallet(b,f2)
            gate.commit()
            results=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["outcome"] for r in results)==["changed","saved"]
    winning=next(i for i,r in enumerate(results) if r["outcome"]=="saved")
    assert schedule_batch(control,winning)==results[winning]
    assert control.execute("select count(*) from agenda_schedule_receipts where user_id=%s",(BATCH_PLAN_OWNER,)).fetchone()[0]==1
    assert control.execute("select count(*) from task_occurrences where user_id=%s and scheduled_at is not null",(BATCH_PLAN_OWNER,)).fetchone()[0]==2
    assert control.execute("select count(*) from events where user_id=%s and type='task_move_confirmed'",(BATCH_PLAN_OWNER,)).fetchone()[0]==2
    assert control.execute("select xp_total,coins from user_state where user_id=%s",(BATCH_PLAN_OWNER,)).fetchone()==(0,0)
    for row in plans[1-winning]["rows"]:
        assert control.execute("select scheduled_at from task_occurrences where id=%s",(UUID(row["id"]),)).fetchone()[0] is None
print("PASS: competing agenda batch reviews save one complete set; loser rolls back all times/events and exact retry stays one receipt.")

# Separate dates share one transaction; both parents can fit their first date
# independently but a later overlapping time permits only one full parent.
MULTI_AGENDA_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'multi-agenda-race@example.invalid')",(MULTI_AGENDA_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(MULTI_AGENDA_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    targets=[today+timedelta(days=2),today+timedelta(days=4)]
    def multi_plan_row(title,target,clock):
        tid,oid=actor(control,MULTI_AGENDA_OWNER,"select task_id,occurrence_id from create_task(%s,'one_off',2::smallint,false,null,25,null,%s)",(title,target))
        start=datetime.fromisoformat(str(target)+"T"+clock+":00+00:00")
        return {"id":str(oid),"task_id":str(tid),"title":title,"minutes":25,"time":clock,"at":start.isoformat(),"end_at":(start+timedelta(minutes=25)).isoformat()}
    def daily_plan(target,title,clock):
        return {"request_id":str(uuid4()),"plan":{"day":str(target),"start":"08:00","end":"12:00","rest":0,"rows":[multi_plan_row(title,target,clock)]}}
    groups=[[daily_plan(targets[0],"Group A first","08:30"),daily_plan(targets[1],"Group A second","10:00")],
            [daily_plan(targets[0],"Group B first","09:30"),daily_plan(targets[1],"Group B second","10:10")]]
    parents=[uuid4(),uuid4()]
    def schedule_multi(conn,i):
        return actor(conn,MULTI_AGENDA_OWNER,"select save_reviewed_multi_agenda_schedule(%s,'UTC',%s,%s,%s::jsonb)",(MULTI_AGENDA_OWNER,today,parents[i],json.dumps(groups[i])))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(MULTI_AGENDA_OWNER),))
            f1=pool.submit(schedule_multi,a,0);wait_wallet(a,f1)
            f2=pool.submit(schedule_multi,b,1);wait_wallet(b,f2)
            gate.commit()
            results=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["outcome"] for r in results)==["changed","saved"],results
    winner=next(i for i,r in enumerate(results) if r["outcome"]=="saved");loser=1-winner
    assert schedule_multi(control,winner)==results[winner]
    assert control.execute("select count(*) from agenda_schedule_receipts where user_id=%s",(MULTI_AGENDA_OWNER,)).fetchone()[0]==3
    for rid in [parents[loser],*[UUID(x["request_id"]) for x in groups[loser]]]:
        assert actor(control,MULTI_AGENDA_OWNER,"select reviewed_agenda_schedule_status(%s,%s)",(MULTI_AGENDA_OWNER,rid))[0]["outcome"]=="none"
    for group in groups[loser]:
        assert control.execute("select scheduled_at from task_occurrences where id=%s",(UUID(group["plan"]["rows"][0]["id"]),)).fetchone()[0] is None
    assert control.execute("select count(*) from events where user_id=%s and type='task_move_confirmed'",(MULTI_AGENDA_OWNER,)).fetchone()[0]==2
    assert control.execute("select xp_total,coins from user_state where user_id=%s",(MULTI_AGENDA_OWNER,)).fetchone()==(0,0)
print("PASS: competing multi-date Agenda parents serialize; later conflict rolls back earlier date and child receipts, exact parent replay is immutable.")


# Explicit recovery of genuine older closed one-off evidence is repeatable,
# but competing review IDs must not duplicate the promise outcome or reward.
HISTORICAL_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'historical-one-off-race@example.invalid')",(HISTORICAL_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(HISTORICAL_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    historical_day=today-timedelta(days=4)
    task_id=control.execute("insert into tasks(user_id,title,kind,effort,important,created_at) values(%s,'Historical report','one_off',1,false,%s::date-10) returning id",(HISTORICAL_OWNER,today)).fetchone()[0]
    occurrence_id=control.execute("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values(%s,%s,%s,'done',%s::date+time '09:00') returning id",(HISTORICAL_OWNER,task_id,historical_day,historical_day)).fetchone()[0]
    rule={"task_goal":"selected","task_id":str(task_id),"task_title":"Historical report","task_kind":"one_off"}
    promise_id=control.execute("insert into promises(user_id,text,check_type,params,starts_at) values(%s,'Finish historical report','task_linked',%s::jsonb,%s::date-10) returning id",(HISTORICAL_OWNER,json.dumps(rule),today)).fetchone()[0]
    control.execute("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values(%s,%s,1,1,true)",(HISTORICAL_OWNER,historical_day))
    candidate=actor(control,HISTORICAL_OWNER,"select review_missed_one_off_promise(%s,'UTC',%s,%s)",(HISTORICAL_OWNER,today,promise_id))[0]["candidate"]
    assert candidate["occurrence_id"]==str(occurrence_id)
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(HISTORICAL_OWNER,)).fetchone()
    trust_before=control.execute("select count(*),coalesce(sum(delta),0) from trust_ledger where user_id=%s",(HISTORICAL_OWNER,)).fetchone()
    ids=[uuid4(),uuid4()]
    def resolve(conn,request):
        return actor(conn,HISTORICAL_OWNER,"select confirm_missed_one_off_promise(%s,'UTC',%s,%s,%s,%s::jsonb)",(HISTORICAL_OWNER,today,promise_id,request,json.dumps(candidate)))[0]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(HISTORICAL_OWNER),))
            f1=pool.submit(resolve,a,ids[0]);wait_wallet(a,f1)
            f2=pool.submit(resolve,b,ids[1]);wait_wallet(b,f2)
            gate.commit()
            results=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["outcome"] for r in results)==["changed","saved"]
    winner=next(i for i,r in enumerate(results) if r["outcome"]=="saved")
    assert resolve(control,ids[winner])==results[winner]
    assert control.execute("select count(*),sum(trust_delta) from promise_results where user_id=%s",(HISTORICAL_OWNER,)).fetchone()==(1,0)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(HISTORICAL_OWNER,)).fetchone()==before
    assert control.execute("select count(*),coalesce(sum(delta),0) from trust_ledger where user_id=%s",(HISTORICAL_OWNER,)).fetchone()==trust_before
print("PASS: competing historical promise reviews produce one exact kept receipt and zero retroactive Trust/rewards.")

# The private-memory collection is a separately consented exact revision.
# Two genuinely concurrent device reviews must not silently replace each other.
MEMORY_OWNER, MEMORY_OTHER=uuid4(),uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'memory-one@example.invalid'),(%s,'memory-other@example.invalid')",(MEMORY_OWNER,MEMORY_OTHER))
    control.execute("update profiles set timezone='UTC' where user_id in (%s,%s)",(MEMORY_OWNER,MEMORY_OTHER))
    def read_memory(conn,owner):
        return actor(conn,owner,"select lifequest_memory_sync_read(%s)",(owner,))[0]
    def write_memory(conn,owner,action,rev,notes=None):
        return actor(conn,owner,"select lifequest_memory_sync_write(%s,%s,%s,%s::jsonb)",(owner,action,rev,json.dumps(notes) if notes is not None else None))[0]
    assert write_memory(control,MEMORY_OWNER,'enable',0)=={"revision":1,"enabled":True}
    assert write_memory(control,MEMORY_OTHER,'enable',0)=={"revision":1,"enabled":True}
    note=lambda label:{"id":label,"text":"Review "+label,"scope":"study","kind":"commitment","useInChat":False,"updatedAt":"2026-12-09T00:00:00.000Z","expiresOn":None}
    variants=[[note('first-device')],[note('second-device')]]
    def publish(conn,index):
        try:return ("saved",index,write_memory(conn,MEMORY_OWNER,'replace',1,variants[index]))
        except psycopg.errors.RaiseException as err:
            assert 'stale_review' in str(err),str(err)
            return ("stale",index,None)
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select owner_id from lifequest_private.memory_sync where owner_id=%s for update",(MEMORY_OWNER,))
            f1=pool.submit(publish,a,0);wait_wallet(a,f1)
            f2=pool.submit(publish,b,1);wait_wallet(b,f2)
            # An unrelated owner can publish while the first collection is locked.
            assert write_memory(control,MEMORY_OTHER,'replace',1,[note('unrelated')])=={"revision":2,"enabled":True}
            gate.commit()
            results=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r[0] for r in results)==["saved","stale"]
    winner=next(r[1] for r in results if r[0]=="saved")
    assert read_memory(control,MEMORY_OWNER)=={"revision":2,"enabled":True,"notes":variants[winner]}
    assert read_memory(control,MEMORY_OTHER)=={"revision":2,"enabled":True,"notes":[note('unrelated')]}
    assert write_memory(control,MEMORY_OWNER,'disable',2)=={"revision":3,"enabled":False}
    assert read_memory(control,MEMORY_OWNER)=={"revision":3,"enabled":False,"notes":[]}
    try:write_memory(control,MEMORY_OWNER,'replace',2,variants[1-winner])
    except psycopg.errors.RaiseException as err:assert 'stale_review' in str(err)
    else:raise AssertionError("Stale post-revocation review resurrected a private cloud note")
    assert read_memory(control,MEMORY_OTHER)["notes"]==[note('unrelated')]
print("PASS: competing private-memory edits save exactly one revision, independent owner continues, revoked collection cannot be restored by stale review.")

# Two device retries of precisely the same ordinary task must not create two
# tasks, occurrences, or wallet changes. Another owner stays independent.
CREATE_OWNER, CREATE_OTHER=uuid4(),uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'create-one@example.invalid'),(%s,'create-other@example.invalid')",(CREATE_OWNER,CREATE_OTHER))
    control.execute("update profiles set timezone='UTC' where user_id in (%s,%s)",(CREATE_OWNER,CREATE_OTHER))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    draft={"title":"Exact reviewed task","kind":"one_off","effort":2,"important":True,"duration":25,"clock":None,"days":None}
    request=uuid4()
    def create_review(conn, owner, payload=draft):
        return actor(conn,owner,"select save_reviewed_task_creation(%s,'UTC',%s,%s,%s::jsonb)",(owner,today,request,json.dumps(payload)))[0]
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(CREATE_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(CREATE_OWNER),))
            f1=pool.submit(create_review,a,CREATE_OWNER);wait_wallet(a,f1)
            f2=pool.submit(create_review,b,CREATE_OWNER);wait_wallet(b,f2)
            distinct=create_review(control,CREATE_OTHER)
            assert distinct["outcome"]=="saved"
            gate.commit()
            first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert first==second and first["outcome"]=="saved" and distinct["task_id"]!=first["task_id"]
    assert control.execute("select count(*) from tasks where user_id=%s",(CREATE_OWNER,)).fetchone()==(1,)
    assert control.execute("select count(*) from task_occurrences where user_id=%s",(CREATE_OWNER,)).fetchone()==(1,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(CREATE_OWNER,)).fetchone()==before
    try:create_review(control,CREATE_OWNER,{**draft,"title":"Changed task"})
    except psycopg.errors.UniqueViolation as err:assert 'request_identity_changed' in str(err)
    else:raise AssertionError("Changed request reused a saved identity")
print("PASS: competing exact task creation retries produce one task and occurrence, zero rewards, independent owner.")

# A future-start routine must be committed once by the same review lock and
# cannot generate an earlier occurrence, even while a duplicate retry waits.
FUTURE_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'future-create@example.invalid')",(FUTURE_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(FUTURE_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    target=today+timedelta(days=1);request=uuid4()
    future={"title":"Future reviewed routine","kind":"routine","effort":2,"important":False,"duration":25,"clock":"09:30","days":[1,2,3,4,5,6,7],"target_day":target.isoformat()}
    def create_future(conn):
        return actor(conn,FUTURE_OWNER,"select save_reviewed_task_creation(%s,'UTC',%s,%s,%s::jsonb)",(FUTURE_OWNER,today,request,json.dumps(future)))[0]
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(FUTURE_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(FUTURE_OWNER),))
            f1=pool.submit(create_future,a);wait_wallet(a,f1)
            f2=pool.submit(create_future,b);wait_wallet(b,f2)
            gate.commit()
            first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert first==second and first["outcome"]=="saved" and first["occurrence_id"] is None
    assert control.execute("select routine_start_date,schedule_time::text from tasks where id=%s",(first["task_id"],)).fetchone()==(target,"09:30:00")
    actor(control,FUTURE_OWNER,"select ensure_occurrences(%s)",(today,))
    actor(control,FUTURE_OWNER,"select ensure_occurrences(%s)",(target,))
    assert control.execute("select occurrence_date,planned_clock::text from task_occurrences where user_id=%s",(FUTURE_OWNER,)).fetchall()==[(target,"09:30:00")]
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(FUTURE_OWNER,)).fetchone()==before
print("PASS: competing future-start routine receipt is unique, first occurrence is on the exact future date, zero rewards.")

# Exact edit and cancellation contend on the same owner calendar lock.
# Whichever request commits first determines the receipt, not network order.
EDIT_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'oneoff-edit@example.invalid')",(EDIT_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(EDIT_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    far=today+timedelta(days=25);target=today+timedelta(days=100);request=uuid4()
    tid,oid=actor(control,EDIT_OWNER,"select * from create_task('Exact later edit','one_off',2::smallint,false,null,25,null,%s)",(far,))
    source=actor(control,EDIT_OWNER,"select review_one_off_edit(%s,'UTC',%s,%s)",(EDIT_OWNER,today,oid))[0]["source"]
    change={"action":"edit","title":"Reviewed later edit","effort":3,"important":True,"minutes":30,"day":target.isoformat(),"clock":"14:00"}
    def apply_edit(conn,cancel=False):
        function="cancel_reviewed_one_off_edit" if cancel else "save_reviewed_one_off_edit"
        return actor(conn,EDIT_OWNER,f"select {function}(%s,'UTC',%s,%s,%s::jsonb,%s::jsonb)",(EDIT_OWNER,today,request,json.dumps(source),json.dumps(change)))[0]
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(EDIT_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(EDIT_OWNER),))
            f1=pool.submit(apply_edit,a);wait_wallet(a,f1)
            f2=pool.submit(apply_edit,b,True);wait_wallet(b,f2)
            gate.commit()
            first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert first==second and first["outcome"] in ("saved","cancelled")
    expected=(target,"14:00:00","Reviewed later edit") if first["outcome"]=="saved" else (far,None,"Exact later edit")
    assert control.execute("select o.occurrence_date,o.planned_clock::text,t.title from task_occurrences o join tasks t on t.id=o.task_id where o.id=%s",(oid,)).fetchone()==expected
    assert control.execute("select count(*) from one_off_edit_receipts where user_id=%s",(EDIT_OWNER,)).fetchone()==(1,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(EDIT_OWNER,)).fetchone()==before
    events=control.execute("select payload from events where user_id=%s and type='task_move_confirmed'",(EDIT_OWNER,)).fetchall()
    assert len(events)==(1 if first["outcome"]=="saved" else 0)
    if events:assert events[0][0]["later"] is False and events[0][0]["later_count"]==0
    # A new timed source and two exact parallel save retries must record one
    # genuine postponement, regardless of which response the client receives.
    tid,oid=actor(control,EDIT_OWNER,"select * from create_task('Timed later task','one_off',2::smallint,false,'09:00',25,null,%s)",(far,))
    source=actor(control,EDIT_OWNER,"select review_one_off_edit(%s,'UTC',%s,%s)",(EDIT_OWNER,today,oid))[0]["source"]
    request=uuid4()
    change={"action":"edit","title":"Timed later task","effort":2,"important":False,"minutes":25,"day":target.isoformat(),"clock":"16:00"}
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(EDIT_OWNER),))
            f1=pool.submit(apply_edit,a);wait_wallet(a,f1)
            f2=pool.submit(apply_edit,b);wait_wallet(b,f2)
            gate.commit()
            first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert first==second and first["outcome"]=="saved" and first["occurrence_id"]==str(oid)
    events=control.execute("select payload from events where user_id=%s and type='task_move_confirmed' and payload->>'occurrence_id'=%s",(EDIT_OWNER,str(oid))).fetchall()
    assert len(events)==1 and events[0][0]["later"] is True and events[0][0]["later_count"]==1
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(EDIT_OWNER,)).fetchone()==before
print("PASS: competing long-range edit/cancel and identical saves produce decisive receipts, one genuine move event, preserve occurrence identity and wallet.")

# Two separate manual timed requests for the same unoccupied interval race.
# The calendar lock lets one create; the other gets a durable reviewable
# conflict, and cannot silently become saved if retried later.
CONFLICT_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'creation-conflict@example.invalid')",(CONFLICT_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(CONFLICT_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    target=today+timedelta(days=8);ids=[uuid4(),uuid4()]
    def draft(i):return {"title":"Concurrent manual "+str(i),"kind":"one_off","effort":2,"important":False,"duration":30,"clock":"14:00","days":None,"target_day":target.isoformat(),"conflict_policy":"check"}
    def create_conflict(conn,i,request=None,payload=None):
        return actor(conn,CONFLICT_OWNER,"select save_reviewed_task_creation(%s,'UTC',%s,%s,%s::jsonb)",(CONFLICT_OWNER,today,request or ids[i],json.dumps(payload or draft(i))))[0]
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(CONFLICT_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(CONFLICT_OWNER),))
            f1=pool.submit(create_conflict,a,0);wait_wallet(a,f1)
            f2=pool.submit(create_conflict,b,1);wait_wallet(b,f2)
            gate.commit()
            results=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["outcome"] for r in results)==["conflict","saved"]
    refused=next(i for i,r in enumerate(results) if r["outcome"]=="conflict")
    assert create_conflict(control,refused)==results[refused]
    assert control.execute("select count(*) from tasks where user_id=%s",(CONFLICT_OWNER,)).fetchone()==(1,)
    override=create_conflict(control,refused,uuid4(),{**draft(refused),"conflict_policy":"allow"})
    assert override["outcome"]=="saved"
    assert control.execute("select count(*) from task_occurrences where user_id=%s",(CONFLICT_OWNER,)).fetchone()==(2,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(CONFLICT_OWNER,)).fetchone()==before
print("PASS: simultaneous manual timed creation produces one save and one durable conflict; explicit new override allowed, zero rewards.")

# Two independent authenticated sessions race for one optional in-app phase.
# The actual calendar lock must serialize them before either device can see
# an affirmative receipt; no history event, wallet or Trust write is made.
NAG_OWNER,NAG_OTHER=uuid4(),uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'nag-owner@example.invalid'),(%s,'nag-other@example.invalid')",(NAG_OWNER,NAG_OTHER))
    control.execute("update profiles set timezone='UTC',onboarded_at=now(),nags_enabled=true where user_id in (%s,%s)",(NAG_OWNER,NAG_OTHER))
    start=control.execute("select date_trunc('minute',public._now())").fetchone()[0].astimezone(timezone.utc)
    day=start.date()
    def seed_nag(owner):
        tid,oid=uuid4(),uuid4()
        control.execute("insert into tasks(id,user_id,title,kind,schedule_time,duration_min) values(%s,%s,'Fixture timed work','one_off',%s,10)",(tid,owner,start.time()))
        control.execute("insert into task_occurrences(id,user_id,task_id,occurrence_date,scheduled_at,planned_clock) values(%s,%s,%s,%s,%s,%s)",(oid,owner,tid,day,start,start.time()))
        return tid,oid
    first=seed_nag(NAG_OWNER)
    separate=seed_nag(NAG_OTHER)
    def request(owner,source,claim_id=None):
        tid,oid=source
        ms=int(start.timestamp()*1000)
        return {"owner_id":str(owner),"claim_id":str(claim_id or uuid4()),"day":day.isoformat(),"zone":"UTC",
                "rule_id":"B1_task_due_at_time","reminder_key":json.dumps([str(tid),str(oid),ms],separators=(",",":")),
                "target":{"kind":"task","task_id":str(tid),"occurrence_id":str(oid),"start_ms":ms,"deferred":False}}
    def claim(conn,owner,payload):
        return actor(conn,owner,"select claim_passive_nag(%s::jsonb)",(json.dumps(payload),))[0]
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(NAG_OWNER,)).fetchone()
    r1,r2=request(NAG_OWNER,first),request(NAG_OWNER,first)
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(NAG_OWNER),))
            f1=pool.submit(claim,a,NAG_OWNER,r1);wait_wallet(a,f1)
            f2=pool.submit(claim,b,NAG_OWNER,r2);wait_wallet(b,f2)
            assert claim(control,NAG_OTHER,request(NAG_OTHER,separate))["outcome"]=="claimed"
            gate.commit()
            results=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["outcome"] for r in results)==["already_claimed","claimed"]
    winner=next(r for r in results if r["outcome"]=="claimed")
    assert claim(control,NAG_OWNER,{k:v for k,v in winner.items() if k!="outcome"})["outcome"]=="already_claimed"
    assert control.execute("select count(*) from lifequest_private.passive_nag_claims where user_id=%s",(NAG_OWNER,)).fetchone()==(1,)
    # A claim queued behind a committed setting change must use the new off state.
    second=seed_nag(NAG_OWNER)
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,ThreadPoolExecutor(max_workers=1) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(NAG_OWNER),))
            f=pool.submit(claim,a,NAG_OWNER,request(NAG_OWNER,second));wait_wallet(a,f)
            gate.execute("update profiles set nags_enabled=false where user_id=%s",(NAG_OWNER,))
            gate.commit()
            assert f.result(timeout=10)["outcome"]=="ineligible"
        finally:gate.rollback()
    assert control.execute("select count(*) from events where user_id=%s and type='nag_shown'",(NAG_OWNER,)).fetchone()==(0,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(NAG_OWNER,)).fetchone()==before
print("PASS: competing passive nags reserve one phase, another owner remains independent, a committed off-switch wins, no fake events or rewards.")

# Same account, independent clients, exact real third move. Sharing a task's
# move history is not enough: the reservation itself must serialize.
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("update profiles set nags_enabled=true where user_id=%s",(NAG_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    target=today+timedelta(days=1)
    tid,oid=actor(control,NAG_OWNER,"select * from create_task('Real repeated move','one_off',2::smallint,false,'08:00',15,null,%s)",(target,))
    for slot in ("09:00","10:00","11:00"):
        at=control.execute("select scheduled_at from task_occurrences where id=%s",(oid,)).fetchone()[0]
        moved=actor(control,NAG_OWNER,"select move_reviewed_one_off_task('UTC',%s,%s,%s,15,%s,%s,%s::time,'[]')",(today,oid,at,target,target,slot))[0]
        assert moved["outcome"]=="moved"
        time.sleep(.005)
    eid,event_ms=control.execute("select client_event_id,floor(extract(epoch from occurred_at)*1000)::bigint from events where user_id=%s and type='task_move_confirmed' and payload->>'occurrence_id'=%s and payload->>'later_count'='3'",(NAG_OWNER,str(oid))).fetchone()
    target_ms=control.execute("select floor(extract(epoch from scheduled_at)*1000)::bigint from task_occurrences where id=%s",(oid,)).fetchone()[0]
    def move_request():
        return {"owner_id":str(NAG_OWNER),"claim_id":str(uuid4()),"day":today.isoformat(),"zone":"UTC","rule_id":"B5_repeated_move","reminder_key":"move/"+str(eid),
                "target":{"kind":"move","task_id":str(tid),"occurrence_id":str(oid),"event_id":str(eid),"target_day":target.isoformat(),"target_ms":target_ms,"event_ms":event_ms}}
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(NAG_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(NAG_OWNER),))
            f1=pool.submit(claim,a,NAG_OWNER,move_request());wait_wallet(a,f1)
            f2=pool.submit(claim,b,NAG_OWNER,move_request());wait_wallet(b,f2)
            gate.commit()
            results=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["outcome"] for r in results)==["already_claimed","claimed"]
    assert control.execute("select count(*) from lifequest_private.passive_nag_claims where user_id=%s and rule_id='B5_repeated_move'",(NAG_OWNER,)).fetchone()==(1,)
    assert control.execute("select count(*) from events where user_id=%s and type='nag_shown'",(NAG_OWNER,)).fetchone()==(0,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(NAG_OWNER,)).fetchone()==before
print("PASS: competing repeated-move cues reserve one exact canonical third move without fake delivery, reward or Trust change.")

# Offline intentions must serialize against each other and ordinary task
# changes on the same calendar. No stale snapshot can create a second check.
OFFLINE_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'offline-status@example.invalid')",(OFFLINE_OWNER,))
    control.execute("update profiles set timezone='UTC',onboarded_at=now() where user_id=%s",(OFFLINE_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    def offline_source(title):
        tid,oid=actor(control,OFFLINE_OWNER,"select * from create_task(%s,'one_off',2::smallint,false,null,20,null,%s)",(title,today))
        rows=actor(control,OFFLINE_OWNER,"select offline_status_snapshot(%s,'UTC',%s)",(OFFLINE_OWNER,today))[0]["rows"]
        return oid,next(row for row in rows if row["id"]==str(oid))
    def make_offline_request(source,request_id=None):
        return {"owner_id":str(OFFLINE_OWNER),"request_id":str(request_id or uuid4()),"day":today.isoformat(),"zone":"UTC","desired":"done" if source["status"]=="pending" else "pending","source":source}
    def review_offline(conn,mode,request):
        return actor(conn,OFFLINE_OWNER,"select review_offline_task_status(%s,%s::jsonb)",(mode,json.dumps(request)))[0]
    oid,source=offline_source("Competing exact offline checks")
    one,two=make_offline_request(source),make_offline_request(source)
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(OFFLINE_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(OFFLINE_OWNER),))
            f1=pool.submit(review_offline,a,"apply",one);wait_wallet(a,f1)
            f2=pool.submit(review_offline,b,"apply",two);wait_wallet(b,f2)
            gate.commit();first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert sorted([first["outcome"],second["outcome"]])==["changed","saved"]
    assert review_offline(control,"check",one)==first and review_offline(control,"apply",two)==second
    assert control.execute("select status from task_occurrences where id=%s",(oid,)).fetchone()==("done",)
    assert control.execute("select count(*) from occurrence_action_results where user_id=%s and occurrence_id=%s",(OFFLINE_OWNER,oid)).fetchone()==(1,)
    other,source=offline_source("Exact offline apply/cancel")
    request=make_offline_request(source)
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(OFFLINE_OWNER),))
            f1=pool.submit(review_offline,a,"apply",request);wait_wallet(a,f1)
            f2=pool.submit(review_offline,b,"cancel",request);wait_wallet(b,f2)
            gate.commit();first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert first==second and first["outcome"] in ("saved","cancelled")
    assert control.execute("select status from task_occurrences where id=%s",(other,)).fetchone()==(("done" if first["outcome"]=="saved" else "pending"),)
    assert control.execute("select count(*) from occurrence_action_results where user_id=%s and occurrence_id=%s",(OFFLINE_OWNER,other)).fetchone()==((1 if first["outcome"]=="saved" else 0),)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(OFFLINE_OWNER,)).fetchone()==before
print("PASS: competing offline task intentions and exact apply/cancel resolve one real check or cancellation, stable receipts and no synthetic rewards.")

# Exact series source and recovery use the same calendar transaction
# as creation/cancellation. Separate simultaneous edits cannot both win.
SERIES_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'series-review@example.invalid')",(SERIES_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(SERIES_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    tid=uuid4()
    control.execute("insert into tasks(id,user_id,title,kind,effort,important,schedule_time,duration_min,recurrence,routine_start_date) values(%s,%s,'Series fixture','routine',2,false,'15:00',20,'{\"days\":[1,2,3,4,5,6,7]}'::jsonb,%s)",(tid,SERIES_OWNER,today))
    def source():
        return control.execute("select jsonb_build_object('id',id,'revision',offline_revision,'start',routine_start_date,'title',title,'effort',effort,'important',important,'duration',duration_min,'clock',schedule_time::text,'days',recurrence->'days') from tasks where id=%s",(tid,)).fetchone()[0]
    def proposal(src,clock):
        draft={"series":src,"title":"Series fixture","kind":"routine","effort":2,"important":False,"duration":20,"clock":clock,"days":[1,2,3,4,5,6,7]}
        projected=actor(control,SERIES_OWNER,"select review_routine_edit_projection(%s,'UTC',%s,%s::jsonb)",(SERIES_OWNER,today,json.dumps(draft)))[0]
        assert projected["outcome"]=="review"
        return {**draft,"projection_token":projected["token"],"conflict_policy":"check"}
    def edit(conn,req,review,cancel=False):
        fn="cancel_reviewed_task_creation" if cancel else "save_reviewed_task_creation"
        return actor(conn,SERIES_OWNER,f"select {fn}(%s,'UTC',%s,%s,%s::jsonb)",(SERIES_OWNER,today,req,json.dumps(review)))[0]
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(SERIES_OWNER,)).fetchone()
    shared=source();req1,req2=uuid4(),uuid4();p1,p2=proposal(shared,"16:00"),proposal(shared,"17:00")
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(SERIES_OWNER),))
            f1=pool.submit(edit,a,req1,p1);wait_wallet(a,f1)
            f2=pool.submit(edit,b,req2,p2);wait_wallet(b,f2)
            gate.commit();first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert sorted([first["outcome"],second["outcome"]])==["saved","series_changed"]
    assert edit(control,req1,p1)==first and edit(control,req2,p2)==second
    assert control.execute("select count(*) from events where user_id=%s and type='task_edited'",(SERIES_OWNER,)).fetchone()==(1,)
    previous=source();request=uuid4();plan=proposal(previous,"18:00")
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(SERIES_OWNER),))
            f1=pool.submit(edit,a,request,plan);wait_wallet(a,f1)
            f2=pool.submit(edit,b,request,plan,True);wait_wallet(b,f2)
            gate.commit();first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert first==second and first["outcome"] in ("saved","cancelled")
    assert source()["clock"]==("18:00:00" if first["outcome"]=="saved" else previous["clock"])
    assert control.execute("select count(*) from tasks where user_id=%s",(SERIES_OWNER,)).fetchone()==(1,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(SERIES_OWNER,)).fetchone()==before
print("PASS: competing exact routine series edits and save/cancel produce one decisive calendar mutation, stable receipts, no duplicate or reward.")

# Repeating older-period recovery is a factual zero-Trust ledger entry.
# Legacy overlapping same-type contracts must not record the same lane/day.
REPEATING_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'historical-repeat-race@example.invalid')",(REPEATING_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(REPEATING_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    dates=[today-timedelta(days=4),today-timedelta(days=5)]
    for day in dates:
        tid=control.execute("insert into tasks(user_id,title,kind,effort,important,created_at) values(%s,'Actual report','one_off',1,false,%s::date-10) returning id",(REPEATING_OWNER,today)).fetchone()[0]
        control.execute("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values(%s,%s,%s,'done',%s::date+time '09:00')",(REPEATING_OWNER,tid,day,day))
        control.execute("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day,created_at) values(%s,%s,1,1,true,%s::date+interval '1 day 12 hours')",(REPEATING_OWNER,day,day))
    ps=[control.execute("insert into promises(user_id,text,check_type,params,starts_at) values(%s,'Daily repeat','task_linked',%s::jsonb,%s::date-20) returning id",(REPEATING_OWNER,json.dumps(rule),today)).fetchone()[0] for rule in [{"task_goal":"all"},{"task_goal":"count","min_tasks":1}]]
    def review(pid,source):
        return actor(control,REPEATING_OWNER,"select review_missed_repeating_promise(%s,'UTC',%s,%s,%s)",(REPEATING_OWNER,today,pid,source))[0]["candidate"]
    def confirm(conn,pid,req,evidence):
        return actor(conn,REPEATING_OWNER,"select confirm_missed_repeating_promise(%s,'UTC',%s,%s,%s,%s::jsonb)",(REPEATING_OWNER,today,pid,req,json.dumps(evidence)))[0]
    evidence=[review(p,dates[0]) for p in ps];assert all(evidence)
    requests=[uuid4(),uuid4()]
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(REPEATING_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(REPEATING_OWNER),))
            f1=pool.submit(confirm,a,ps[0],requests[0],evidence[0]);wait_wallet(a,f1)
            f2=pool.submit(confirm,b,ps[1],requests[1],evidence[1]);wait_wallet(b,f2)
            gate.commit();first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert sorted([first["outcome"],second["outcome"]])==["changed","saved"]
    for i,result in enumerate([first,second]):assert confirm(control,ps[i],requests[i],evidence[i])==result
    exact=review(ps[0],dates[1]);req=uuid4();assert exact
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(REPEATING_OWNER),))
            f1=pool.submit(confirm,a,ps[0],req,exact);wait_wallet(a,f1)
            f2=pool.submit(confirm,b,ps[0],req,exact);wait_wallet(b,f2)
            gate.commit();first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert first==second and first["outcome"]=="saved"
    assert control.execute("select count(*),sum(trust_delta) from promise_results where user_id=%s",(REPEATING_OWNER,)).fetchone()==(2,0)
    assert control.execute("select count(*) from promises where user_id=%s and status='active'",(REPEATING_OWNER,)).fetchone()==(2,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(REPEATING_OWNER,)).fetchone()==before
print("PASS: competing older repeated promise lane/date and identical receipts, continuing contracts, zero Trust or reward.")

# Prayer older-period recovery is a factual zero-Trust ledger entry.
# Legacy overlapping same-type contracts must not record the same lane/day.
PRAYER_RECOVERY_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'historical-prayer-race@example.invalid')",(PRAYER_RECOVERY_OWNER,))
    control.execute("update profiles set timezone='UTC' where user_id=%s",(PRAYER_RECOVERY_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0]
    dates=[today-timedelta(days=4),today-timedelta(days=5)]
    for day in dates:
        control.execute("insert into prayer_occurrences(user_id,prayer,occurrence_date,window_start,window_end,status,marked_at,within_window) values(%s,'isha',%s,%s::date+time '20:00',%s::date+interval '1 day 4 hours','done',%s::date+time '21:00',true)",(PRAYER_RECOVERY_OWNER,day,day,day,day))
    ps=[control.execute("insert into promises(user_id,text,check_type,params,starts_at) values(%s,'Saved Isha','prayer_linked',%s::jsonb,%s::date-20) returning id",(PRAYER_RECOVERY_OWNER,json.dumps(rule),today)).fetchone()[0] for rule in [{"prayer_goal":"selected","prayer":"isha","timing":"marked"},{"prayer_goal":"selected","prayer":"isha","timing":"in_window"}]]
    def review(pid,source):
        return actor(control,PRAYER_RECOVERY_OWNER,"select review_missed_prayer_promise(%s,'UTC',%s,%s,%s)",(PRAYER_RECOVERY_OWNER,today,pid,source))[0]["candidate"]
    def confirm(conn,pid,req,evidence):
        return actor(conn,PRAYER_RECOVERY_OWNER,"select confirm_missed_prayer_promise(%s,'UTC',%s,%s,%s,%s::jsonb)",(PRAYER_RECOVERY_OWNER,today,pid,req,json.dumps(evidence)))[0]
    evidence=[review(p,dates[0]) for p in ps];assert all(evidence)
    requests=[uuid4(),uuid4()]
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(PRAYER_RECOVERY_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(PRAYER_RECOVERY_OWNER),))
            f1=pool.submit(confirm,a,ps[0],requests[0],evidence[0]);wait_wallet(a,f1)
            f2=pool.submit(confirm,b,ps[1],requests[1],evidence[1]);wait_wallet(b,f2)
            gate.commit();first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert sorted([first["outcome"],second["outcome"]])==["changed","saved"]
    for i,result in enumerate([first,second]):assert confirm(control,ps[i],requests[i],evidence[i])==result
    exact=review(ps[0],dates[1]);req=uuid4();assert exact
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(PRAYER_RECOVERY_OWNER),))
            f1=pool.submit(confirm,a,ps[0],req,exact);wait_wallet(a,f1)
            f2=pool.submit(confirm,b,ps[0],req,exact);wait_wallet(b,f2)
            gate.commit();first,second=f1.result(timeout=10),f2.result(timeout=10)
        finally:gate.rollback()
    assert first==second and first["outcome"]=="saved"
    assert control.execute("select count(*),sum(trust_delta) from promise_results where user_id=%s",(PRAYER_RECOVERY_OWNER,)).fetchone()==(2,0)
    assert control.execute("select count(*) from promises where user_id=%s and status='active'",(PRAYER_RECOVERY_OWNER,)).fetchone()==(2,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(PRAYER_RECOVERY_OWNER,)).fetchone()==before
print("PASS: competing older prayer promise lane/date and identical receipts, continuing prayer contracts, zero Trust or reward.")

# B2 has a separate exact target and same calendar lock, so two devices
# cannot both reserve the backlog or claim a stale target after completion.
OVERDUE_OWNER,OVERDUE_OTHER=uuid4(),uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'overdue-owner@example.invalid'),(%s,'overdue-other@example.invalid')",(OVERDUE_OWNER,OVERDUE_OTHER))
    instant=control.execute("select public._now()").fetchone()[0].astimezone(timezone.utc)
    # The exact claim intentionally expires at a 45-minute bucket boundary.
    # Keep this real lock contention outside the final 30 seconds of a bucket.
    remaining=2700-instant.timestamp()%2700
    if remaining<30:
        time.sleep(remaining+1)
        instant=control.execute("select public._now()").fetchone()[0].astimezone(timezone.utc)
    offset=12-instant.hour
    zone="UTC" if not offset else "Etc/GMT"+("-" if offset>0 else "+")+str(abs(offset))
    day=control.execute("select (public._now() at time zone %s)::date",(zone,)).fetchone()[0]
    control.execute("update profiles set timezone=%s,onboarded_at=now(),nags_enabled=true where user_id in (%s,%s)",(zone,OVERDUE_OWNER,OVERDUE_OTHER))
    def seed_overdue(owner,clock,important):
        tid,oid=uuid4(),uuid4()
        control.execute("insert into tasks(id,user_id,title,kind,schedule_time,duration_min,important) values(%s,%s,'Fixture overdue','one_off',%s::time,20,%s)",(tid,owner,clock,important))
        control.execute("insert into task_occurrences(id,user_id,task_id,occurrence_date,scheduled_at,planned_clock) values(%s,%s,%s,%s,(%s::date+%s::time) at time zone %s,%s::time)",(oid,owner,tid,day,day,clock,zone,clock))
        return oid
    a1=seed_overdue(OVERDUE_OWNER,"09:00",False);a2=seed_overdue(OVERDUE_OWNER,"10:00",True)
    seed_overdue(OVERDUE_OTHER,"09:00",False);seed_overdue(OVERDUE_OTHER,"10:00",True)
    def get_overdue(owner):
        return control.execute("select lifequest_private.overdue_checkin_target(%s,%s,%s,public._now())",(owner,day,zone)).fetchone()[0]
    def req(owner,t):
        return {"owner_id":str(owner),"claim_id":str(uuid4()),"day":day.isoformat(),"zone":zone,"rule_id":"B2_tasks_piling_up","reminder_key":"overdue/"+day.isoformat()+"/"+str(t["bucket"]),"target":t}
    def claim_overdue(conn,owner,payload):
        return actor(conn,owner,"select claim_overdue_nag(%s::jsonb)",(json.dumps(payload),))[0]
    target=get_overdue(OVERDUE_OWNER);assert target and target["count"]==2
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(OVERDUE_OWNER,)).fetchone()
    r1,r2=req(OVERDUE_OWNER,target),req(OVERDUE_OWNER,target)
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(OVERDUE_OWNER),))
            f1=pool.submit(claim_overdue,a,OVERDUE_OWNER,r1);wait_wallet(a,f1)
            f2=pool.submit(claim_overdue,b,OVERDUE_OWNER,r2);wait_wallet(b,f2)
            assert claim_overdue(control,OVERDUE_OTHER,req(OVERDUE_OTHER,get_overdue(OVERDUE_OTHER)))["outcome"]=="claimed"
            gate.commit();results=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["outcome"] for r in results)==["already_claimed","claimed"]
    assert control.execute("select count(*) from lifequest_private.passive_nag_claims where user_id=%s",(OVERDUE_OWNER,)).fetchone()==(1,)
    assert control.execute("select count(*) from events where user_id=%s and type='nag_shown'",(OVERDUE_OWNER,)).fetchone()==(0,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(OVERDUE_OWNER,)).fetchone()==before
print("PASS: independent B2 reservations serialize under actual owner calendar lock, isolated second owner, no fabricated dialogue or reward.")

# Two devices independently plan the same named learning step for an exact
# future day. This is not merely a pre-read check: the existing calendar lock
# makes the duplicate decision and ordinary creation one transaction.
LEARNING_OWNER=uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'learning-race@example.invalid')",(LEARNING_OWNER,))
    control.execute("update profiles set timezone='UTC',onboarded_at=now() where user_id=%s",(LEARNING_OWNER,))
    today=control.execute("select (public._now() at time zone 'UTC')::date").fetchone()[0];target=today+timedelta(days=30)
    review={"title":"Read Kotlin","kind":"one_off","effort":2,"important":False,"duration":25,"clock":None,"days":None,"target_day":target.isoformat(),"distinct_title":True}
    ids=[uuid4(),uuid4()]
    def create_learning(conn,i):
        return actor(conn,LEARNING_OWNER,"select save_reviewed_learning_task_creation(%s,'UTC',%s,%s,%s::jsonb)",(LEARNING_OWNER,today,ids[i],json.dumps(review)))[0]
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(LEARNING_OWNER,)).fetchone()
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest_calendar:'||%s,0))",(str(LEARNING_OWNER),))
            f1=pool.submit(create_learning,a,0);wait_wallet(a,f1)
            f2=pool.submit(create_learning,b,1);wait_wallet(b,f2)
            gate.commit();results=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["outcome"] for r in results)==["duplicate","saved"]
    for i,r in enumerate(results):
        assert create_learning(control,i)==r
        assert actor(control,LEARNING_OWNER,"select reviewed_task_creation_status(%s,%s)",(LEARNING_OWNER,ids[i]))[0]==r
        assert r["review"]["task"]==review
    assert control.execute("select count(*) from task_occurrences where user_id=%s and occurrence_date=%s",(LEARNING_OWNER,target)).fetchone()==(1,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(LEARNING_OWNER,)).fetchone()==before
print("PASS: simultaneous learning plans for one date reserve one ordinary task and one immutable duplicate refusal, exact status/retry and no reward.")

# Two owner-authenticated devices cannot publish two independent offers or
# claim one code twice. The status receipt never reveals the claim hash.
PAIR_OWNER,PAIR_OTHER=uuid4(),uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    control.execute("insert into auth.users(id,email) values(%s,'pair-owner@example.invalid'),(%s,'pair-other@example.invalid')",(PAIR_OWNER,PAIR_OTHER))
    before=control.execute("select xp_total,coins,trust from user_state where user_id=%s",(PAIR_OWNER,)).fetchone()
    import base64
    opaque=base64.b64encode(bytes([7])*50).decode()
    hashes=["a"*64,"b"*64]
    def handoff(conn,owner,op,h=None,blob=None,offer=None):
        return actor(conn,owner,"select public.lifequest_folder_handoff(%s,%s,%s,%s,%s)",(owner,op,h,blob,offer))[0]
    def wait_pair_lock(conn,future):
        deadline=time.monotonic()+10
        while time.monotonic()<deadline:
            if control.execute("select cardinality(pg_blocking_pids(%s))",(conn.info.backend_pid,)).fetchone()[0]:return
            assert not future.done(),"Folder handoff bypassed its owner lock"
            time.sleep(.025)
        raise AssertionError("Folder handoff did not reach its owner lock")
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest-folder-handoff:'||%s,0))",(str(PAIR_OWNER),))
            f1=pool.submit(handoff,a,PAIR_OWNER,"create",hashes[0],opaque);wait_pair_lock(a,f1)
            f2=pool.submit(handoff,b,PAIR_OWNER,"create",hashes[1],opaque);wait_pair_lock(b,f2)
            assert handoff(control,PAIR_OTHER,"create",hashes[0],opaque)["status"]=="created"
            gate.commit();offers=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["status"] for r in offers)==["created","pending"]
    assert offers[0]["offer_id"]==offers[1]["offer_id"] and all("token_hash" not in r and "sealed" not in r for r in offers)
    winner=hashes[next(i for i,r in enumerate(offers) if r["status"]=="created")]
    with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
        try:
            gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest-folder-handoff:'||%s,0))",(str(PAIR_OWNER),))
            f1=pool.submit(handoff,a,PAIR_OWNER,"claim",winner);wait_pair_lock(a,f1)
            f2=pool.submit(handoff,b,PAIR_OWNER,"claim",winner);wait_pair_lock(b,f2)
            assert handoff(control,PAIR_OTHER,"status")["status"]=="pending"
            gate.commit();claims=[f1.result(timeout=10),f2.result(timeout=10)]
        finally:gate.rollback()
    assert sorted(r["status"] for r in claims)==["claimed","unavailable"]
    assert [r["sealed"] for r in claims if r["status"]=="claimed"]==[opaque]
    assert handoff(control,PAIR_OTHER,"status")["status"]=="pending"
    assert control.execute("select count(*) from lifequest_private.folder_handoff where owner_id=%s",(PAIR_OWNER,)).fetchone()==(0,)
    assert control.execute("select xp_total,coins,trust from user_state where user_id=%s",(PAIR_OWNER,)).fetchone()==before
print("PASS: real concurrent one-time folder offers and claims serialize per owner; opaque payload only, separate owner unaffected and no reward.")

# A paired folder is a directional, independently approved connection, not a
# permission to inspect a folder remotely. Race actual database transactions
# at invitation, receiver claim, and single-message consumption.
PEER_OWNER,PEER_OTHER=uuid4(),uuid4()
with psycopg.connect(DSN,autocommit=True) as control:
    import hashlib
    control.execute("insert into auth.users(id,email) values(%s,'peer-owner@example.invalid'),(%s,'peer-other@example.invalid')",(PEER_OWNER,PEER_OTHER))
    def peer(conn,owner,op,req=None):
        return actor(conn,owner,"select public.lifequest_folder_peer(%s,%s,%s::jsonb)",(owner,op,json.dumps(req or {})))[0]
    def invitation():
        return {"generation":0,"pair_id":str(uuid4()),"scope_id":str(uuid4()),"device_id":str(uuid4()),"proof":"a"*64,"invite_hash":hashlib.sha256(("c"*64).encode()).hexdigest()}
    invites=[invitation(),invitation()]
    def race(op,req1,req2):
        with psycopg.connect(DSN) as gate,psycopg.connect(DSN) as a,psycopg.connect(DSN) as b,ThreadPoolExecutor(max_workers=2) as pool:
            try:
                gate.execute("select pg_advisory_xact_lock(hashtextextended('lifequest-folder-peer:'||%s,0))",(str(PEER_OWNER),))
                f1=pool.submit(peer,a,PEER_OWNER,op,req1);wait_pair_lock(a,f1)
                f2=pool.submit(peer,b,PEER_OWNER,op,req2);wait_pair_lock(b,f2)
                assert peer(control,PEER_OTHER,"list")["status"]=="none"
                gate.commit();return [f1.result(timeout=10),f2.result(timeout=10)]
            finally:gate.rollback()
    outcomes=race("invite",*invites)
    assert sorted(r["status"] for r in outcomes)==["changed","invited"]
    won=invites[next(i for i,r in enumerate(outcomes) if r["status"]=="invited")]
    receivers=[{"pair_id":won["pair_id"],"device_id":str(uuid4()),"proof":s*64,"join_proof":"c"*64} for s in ("b","d")]
    outcomes=race("join",*receivers)
    assert sorted(r["status"] for r in outcomes)==["requested","unavailable"]
    recv={k:v for k,v in receivers[next(i for i,r in enumerate(outcomes) if r["status"]=="requested")].items() if k!="join_proof"}
    sender={k:won[k] for k in ("pair_id","device_id","proof")}
    assert peer(control,PEER_OWNER,"status",recv)["phase"]=="requested"
    assert peer(control,PEER_OWNER,"approve",{**sender,"receiver_id":recv["device_id"]})["phase"]=="active"
    payloads=[{**sender,"scope_id":won["scope_id"],"sequence":1,"message_id":str(uuid4()),"sealed":opaque} for _ in range(2)]
    outcomes=race("publish",*payloads)
    assert sorted(r["status"] for r in outcomes)==["changed","published"]
    published=payloads[next(i for i,r in enumerate(outcomes) if r["status"]=="published")]
    claim={**recv,"sequence":1,"message_id":published["message_id"]}
    outcomes=race("receive",claim,claim)
    assert sorted(r["status"] for r in outcomes)==["received","unavailable"]
    assert [r["sealed"] for r in outcomes if r["status"]=="received"]==[opaque]
    assert peer(control,PEER_OWNER,"publish",published)["message_outcome"]=="received"
    assert peer(control,PEER_OWNER,"revoke",{"pair_id":won["pair_id"]})["status"]=="revoked"
    assert peer(control,PEER_OWNER,"invite",won)["status"]=="changed"
    assert control.execute("select phase,sealed,sender_hash,receiver_hash from lifequest_private.folder_peer_connection where owner_id=%s",(PEER_OWNER,)).fetchone()==("none",None,None,None)
print("PASS: real paired-device invite, join, publish and receive races serialize, exact revoke invalidates stale invitation, independent owner unaffected.")
