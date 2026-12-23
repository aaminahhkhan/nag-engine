"""Real PostgreSQL, all project migrations, owner lock before trivial task count.

Uses a new disposable database exclusively on the isolated CI service. No
production data or credentials. Holding the existing occurrence lock forces
both requests to contend at the critical pre-count boundary.
"""
import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from uuid import uuid4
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
    control.execute("update config set value='false'::jsonb where key='dev_tools_enabled'; update config set value='2'::jsonb where key='trivial_full_xp_per_day'")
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
