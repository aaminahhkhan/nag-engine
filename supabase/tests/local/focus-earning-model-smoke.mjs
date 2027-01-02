import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href), db=new PGlite();
const A='00000000-0000-4000-8000-000000000811',B='00000000-0000-4000-8000-000000000812',OLD='00000000-0000-4000-8000-000000000813';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const uuid=()=>crypto.randomUUID();
const focus=(owner,action,id=null,minutes=null)=>val('select reviewed_focus_reward_action($1,$2,$3,$4)',[owner,action,id,minutes]);
const reward=(owner,action='view',item=null)=>val('select x_rewards_action($1,$2,$3)',[action,item,owner]);
const wallet=()=>val("select jsonb_build_object('xp',xp_total,'coins',coins,'level',level) from user_state where user_id=auth.uid()");
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url),files=(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort();
 const cut=files.find(f=>f.endsWith('_focus_earning_model.sql'));assert(cut);
 for(const f of files.filter(f=>f<cut))await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'old@example.invalid')",[OLD]);
 await db.query("update profiles set timezone='UTC' where user_id=$1",[OLD]);
 await db.query("update user_state set streak_best=5 where user_id=$1",[OLD]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled'");
 const day=await val("select (public._now() at time zone 'UTC')::date::text");
 const task=async(title='Synthetic task')=>(await db.query("select * from create_task($1,'one_off',3::smallint,false,null,25,null,$2::date)",[title,day])).rows[0];
 const complete=(row,req=uuid())=>val('select complete_occurrence($1,$2)',[row.occurrence_id,req]);
 const undo=row=>val('select uncomplete_occurrence($1,$2)',[row.occurrence_id,uuid()]);
 await actor(OLD);
 let old,oldReceipt,oldId;
 for(let i=0;i<3;i++){old=await task('Historical '+i);oldId=uuid();oldReceipt=await complete(old,oldId);}
 assert(oldReceipt.xp_awarded>0);
 const oldWallet=await wallet();
 await db.exec('reset role');for(const f of files.filter(f=>f>=cut))await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update profiles set timezone='UTC';update profiles set created_at=created_at-interval '3 days'");
 await actor(OLD);assert.deepEqual(await wallet(),oldWallet,'cutover does not change prior wallet');
 assert.deepEqual(await complete(old,oldId),oldReceipt,'exact historical receipt remains intact');
 let oldReward=await reward(OLD);assert.equal(oldReward.first_steps_ready,true);assert.equal(oldReward.showed_up_ready,true);assert(oldReward.outfit_owned.includes('blue_hour_cardigan'));
 assert.equal((await undo(old)).xp_total,oldWallet.xp-oldReceipt.xp_awarded);
 assert.equal((await complete(old)).xp_awarded,0,'recheck is factual after cutover');
 assert.equal((await reward(OLD,'claim','first_steps')).outcome,'achievement_claimed');
 assert.equal((await reward(OLD,'claim','first_steps')).outcome,'already_claimed');
 // The canonical creation and check RPCs are used, not fake completed rows.
 const checkN=async(owner,n)=>{
  await actor(owner);
  await db.exec(`do $$ declare row record; receipt jsonb; begin for i in 1..${n} loop
   select * into row from public.create_task('Checked '||i,'one_off',5::smallint,true,null,25,null,(public._now() at time zone 'UTC')::date);
   receipt:=public.complete_occurrence(row.occurrence_id,gen_random_uuid());
   if receipt->>'earning_model'<>'focus' or (receipt->>'xp_awarded')::int<>0 or (receipt->>'coins_awarded')::int<>0
   then raise exception 'Checklist minted spendable credit';end if;
  end loop;end;$$;`);
  assert.equal(await val("select count(*)::int from task_occurrences where status='done'"),n);assert.deepEqual(await wallet(),{xp:0,coins:0,level:1});
  assert.equal(await val("select count(*)::int from xp_ledger where delta<>0"),0);
 };
 await checkN(A,1000);await checkN(B,25);
 await actor(A);let state=await reward(A);
 assert.equal(state.tasks,1000);assert.equal(state.focus_sessions,0);assert.equal(state.first_steps_ready,false);assert(!state.outfit_owned.includes('blue_hour_cardigan'));
 assert.equal((await reward(A,'claim','first_steps')).outcome,'achievement_locked');
 await db.exec('reset role');await db.query('update user_state set streak_best=5 where user_id=$1',[A]);
 await actor(A);assert.equal((await reward(A,'claim','showed_up')).outcome,'achievement_locked','new check streak alone cannot pay economy bonus');
 // A near-threshold historical ledger fixture tests actual cumulative level earning.
 await db.exec('reset role');const base=await val("select (value #>> '{}')::int from config where key='level_xp_base'");
 await db.query("insert into xp_ledger(user_id,delta,reason) values($1,$2,'qa_fixture')",[A,base*16-1]);
 await db.query('update user_state set xp_total=$2,level=4 where user_id=$1',[A,base*16-1]);
 await actor(A);const first=uuid();const started=await focus(A,'start',first,15);
 assert.equal(started.owner_id,A);assert.equal(started.outcome,'active');assert.equal((await focus(A,'start',first,15)).ends_at,started.ends_at);
 assert.equal((await focus(A,'start',uuid(),45)).outcome,'active_exists');
 await assert.rejects(focus(B,'confirm',first),/account_changed/);
 await actor(B);assert.equal((await focus(B,'view',first)).outcome,'none');assert.equal((await focus(B,'claim',first)).outcome,'none');
 await actor(A);assert.equal((await focus(A,'confirm',first)).outcome,'too_early');assert.equal((await focus(A,'claim',first)).outcome,'needs_confirmation');
 assert.equal((await wallet()).xp,base*16-1);
 const finish=async(id,minutes=15)=>{
  await db.exec('reset role');
  await db.query("update focus_reward_sessions set starts_at=clock_timestamp()-make_interval(secs=>$2) where id=$1",[id,minutes*30+10]);
  await actor(A);let check=await focus(A,'confirm',id);assert.equal(check.outcome,'confirmed');
  assert.equal((await focus(A,'claim',id)).outcome,'too_early');
  await db.exec('reset role');await db.query("update focus_reward_sessions set starts_at=starts_at-make_interval(secs=>$2),confirmed_at=confirmed_at-make_interval(secs=>$2) where id=$1",[id,minutes*30+10]);
  await actor(A);const receipt=await focus(A,'claim',id);assert.equal(receipt.outcome,'claimed');assert.equal(receipt.xp_awarded,minutes);assert.equal(receipt.coins_awarded,Math.floor(minutes/15));
  const wallet1=await wallet();assert.equal((await focus(A,'claim',id)).outcome,'claimed');assert.deepEqual(await wallet(),wallet1);assert.equal((await focus(A,'view',id)).outcome,'claimed');
  return receipt;
 };
 await finish(first);
 assert.equal((await wallet()).level,5);assert.equal((await val("select equip_lifequest_title('steady_steps',null)")).outcome,'equipped');
 const ids=[first];
 for(const minutes of [25,45,15,15]){const id=uuid();ids.push(id);assert.equal((await focus(A,'start',id,minutes)).outcome,'active');await finish(id,minutes);}
 state=await reward(A);assert.equal(state.focus_sessions,5);assert.equal(state.focus_days,1);assert.equal(state.first_steps_ready,true);assert.equal(state.showed_up_ready,false);assert(state.outfit_owned.includes('blue_hour_cardigan'));
 assert.equal((await reward(A,'claim','first_steps')).outcome,'achievement_claimed');
 // Only the fixture owner advances the stored closed timestamps to model
 // prior distinct real earning dates; normal authenticated access stays denied.
 await db.exec('reset role');
 for(let i=0;i<ids.length;i++)await db.query("update focus_reward_sessions set closed_at=closed_at-make_interval(days=>$2),starts_at=starts_at-make_interval(days=>$2),confirmed_at=confirmed_at-make_interval(days=>$2) where id=$1",[ids[i],i]);
 await actor(A);state=await reward(A);assert.equal(state.focus_days,5);assert.equal(state.showed_up_ready,true);
 assert.equal((await reward(A,'claim','showed_up')).outcome,'achievement_claimed');
 assert.equal((await reward(A,'gift')).outcome,'gift_claimed');assert.equal((await reward(A,'gift')).outcome,'already_claimed');
 assert.equal((await reward(A,'buy','lamp')).outcome,'purchased');assert.equal((await reward(A,'buy','lamp')).outcome,'already_owned');
 const beforeCancel=await wallet(),cancel=uuid();await focus(A,'start',cancel,25);assert.equal((await focus(A,'cancel',cancel)).outcome,'cancelled');assert.equal((await focus(A,'claim',cancel)).outcome,'cancelled');
 const expired=uuid();await focus(A,'start',expired,15);
 // A client with the old terminal pointer still sees its exact receipt;
 // the independent read discovers the peer session without starting another.
 assert.equal((await focus(A,'view',cancel)).outcome,'cancelled');
 const peerRecovery=await val('select reviewed_focus_reward_recovery($1)',[A]);
 assert.equal(peerRecovery.active.id,expired);assert.equal(peerRecovery.active.status,'active');
 assert.deepEqual(await val('select reviewed_focus_reward_recovery($1)',[A]),peerRecovery);
 assert.equal((await focus(A,'view',expired)).id,expired);assert.deepEqual(await wallet(),beforeCancel);
 await db.exec('reset role');await db.query("update focus_reward_sessions set starts_at=clock_timestamp()-interval '16 min' where id=$1",[expired]);await actor(A);
 const history=await val('select reviewed_focus_reward_history($1,20)',[A]);
 assert.equal(history.owner_id,A);assert.equal(history.rows.length,7);assert.equal(history.rows.find(r=>r.id===expired).status,'active','history does not expire a previously saved row');
 await assert.rejects(val('select reviewed_focus_reward_history($1,20)',[B]),/account_changed/);
 const recovery=await val('select reviewed_focus_reward_recovery($1)',[A]);
 assert.equal(recovery.owner_id,A);assert.equal(recovery.active.id,expired);assert.equal(recovery.active.status,'active');
 assert.equal(recovery.active.closed_at,null);assert.deepEqual(await wallet(),beforeCancel);
 await assert.rejects(val('select reviewed_focus_reward_recovery($1)',[B]),/account_changed/);
 const archive=await val('select reviewed_focus_reward_archive($1)',[A]);
 assert.deepEqual(archive,{owner_id:A,rows:history.rows});assert.equal(archive.rows.find(r=>r.id===expired).status,'active');
 await assert.rejects(val('select reviewed_focus_reward_archive($1)',[B]),/account_changed/);
 assert.equal((await focus(A,'view',expired)).outcome,'expired');assert.equal((await focus(A,'claim',expired)).outcome,'expired');assert.deepEqual(await wallet(),beforeCancel);
 const sums=await val("select jsonb_build_object('xp',(select coalesce(sum(delta),0) from xp_ledger),'coins',(select coalesce(sum(delta),0) from coin_ledger))");
 assert.equal(sums.xp,beforeCancel.xp);assert.equal(sums.coins,beforeCancel.coins);
 await assert.rejects(db.query('select * from focus_reward_sessions'),/permission denied/);await actor(B);assert.deepEqual(await wallet(),{xp:0,coins:0,level:1});assert.equal((await reward(B)).focus_sessions,0);assert.deepEqual((await val('select reviewed_focus_reward_history($1,20)',[B])).rows,[]);assert.deepEqual(await val('select reviewed_focus_reward_archive($1)',[B]),{owner_id:B,rows:[]});assert.deepEqual(await val('select reviewed_focus_reward_recovery($1)',[B]),{owner_id:B,active:null,latest:null});
 await db.exec('reset role');
 await db.query("insert into focus_reward_sessions(user_id,id,duration_minutes,starts_at,closed_at,status) select $1,gen_random_uuid(),15,clock_timestamp()-make_interval(days=>i),clock_timestamp()-make_interval(days=>i)+interval '1 minute','cancelled' from generate_series(30,51) i",[A]);
 await actor(A);const larger=await val('select reviewed_focus_reward_archive($1)',[A]);assert.equal(larger.rows.length,29);
 assert.equal((await val('select reviewed_focus_reward_history($1,20)',[A])).has_more,true);assert.equal((await val('select reviewed_focus_reward_history($1,20)',[A])).rows.length,20);
 assert.deepEqual(await wallet(),beforeCancel);
 // Complete history is stable across same-millisecond but distinct database
 // instants and exact equal-time UUID ties, without reconciling sessions.
 await db.exec('reset role');
 const low='00000000-0000-4000-8000-000000000001',mid='00000000-0000-4000-8000-000000000002',high='00000000-0000-4000-8000-000000000003';
 await db.query("insert into focus_reward_sessions(user_id,id,duration_minutes,starts_at,closed_at,status) values ($1,$2,15,'2020-01-01 10:00:00.000002+00','2020-01-01 10:01:00+00','cancelled'),($1,$3,15,'2020-01-01 10:00:00.000001+00','2020-01-01 10:01:00+00','cancelled'),($1,$4,15,'2020-01-01 10:00:00.000001+00','2020-01-01 10:01:00+00','cancelled')",[A,low,mid,high]);
 await actor(A);const tied=await val('select reviewed_focus_reward_archive($1)',[A]);assert.equal(tied.rows.length,32);assert.deepEqual(tied.rows.slice(-3).map(r=>r.id),[low,high,mid]);assert.deepEqual(await val('select reviewed_focus_reward_archive($1)',[A]),tied);assert.deepEqual(await wallet(),beforeCancel);
 await db.exec('reset role');
 await db.query("insert into focus_reward_sessions(user_id,id,duration_minutes,starts_at,closed_at,status) select $1,gen_random_uuid(),15,clock_timestamp()-make_interval(days=>i),clock_timestamp()-make_interval(days=>i)+interval '1 minute','cancelled' from generate_series(100,5100) i",[A]);
 await actor(A);await assert.rejects(val('select reviewed_focus_reward_archive($1)',[A]),/focus_archive_too_large/);
 await db.exec('reset role;set role anon');await assert.rejects(focus(A,'view'),/permission denied/);await assert.rejects(val('select reviewed_focus_reward_archive($1)',[A]),/permission denied/);await assert.rejects(val('select reviewed_focus_reward_recovery($1)',[A]),/permission denied/);
 console.log('Focus earning model PASS: 1,000 instant and 25 normal checks, grandfathered entitlements/undo, strict owner/clock/receipt, 5 real claims, expiry/cancel, level/title, earned wardrobe, distinct days, actual gifts/shop and wallet ledger consistency.');
}finally{await db.close();}
