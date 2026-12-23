import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw new Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2);
let now='2026-12-23T10:00:00Z';
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function public._now() returns timestamptz language sql stable as $$select current_setting('test.now')::timestamptz$$;
 create table auth.users(id uuid primary key);insert into auth.users values('${A}'),('${B}');
 create table public.profiles(user_id uuid primary key,nags_enabled boolean,timezone text);
 insert into profiles values('${A}',true,'Asia/Karachi'),('${B}',false,'UTC');
 create table public.user_state(user_id uuid primary key,cooldown_until timestamptz,shutdowns_today int,last_shutdown_date date,xp_total int,coins int,level int);
 insert into user_state values('${A}',null,0,null,0,0,1),('${B}',null,0,null,0,0,1);
 create table public.config(key text primary key,value jsonb);
 insert into config values('edit_window_days','7'),('xp_per_effort','10'),('important_multiplier','2'),('coins_divisor','5'),('level_xp_base','100'),('trivial_full_xp_per_day','5'),
 ('cooldown_escalation_seconds_1','30'),('cooldown_escalation_seconds_2','120'),('cooldown_escalation_seconds_3','600'),('cooldown_escalation_seconds_4','1800'),('dev_tools_enabled','false');
 create table public.tasks(id uuid primary key default gen_random_uuid(),user_id uuid,title text,kind text,effort smallint,important boolean,schedule_time time,duration_min int,recurrence jsonb,archived_at timestamptz);
 create table public.task_occurrences(id uuid primary key default gen_random_uuid(),user_id uuid,task_id uuid,occurrence_date date,scheduled_at timestamptz,status text default 'pending',completed_at timestamptz,xp_awarded int default 0,coins_awarded int default 0);
 create table public.xp_ledger(user_id uuid,delta int,reason text,ref_type text,ref_id uuid);
 create table public.coin_ledger(user_id uuid,delta int,reason text,ref_type text,ref_id uuid);
 create table public.task_locks(user_id uuid,task_id uuid,locked_until timestamptz,reason text,primary key(user_id,task_id));
 create table public.occurrence_action_results(user_id uuid,client_event_id uuid,action text,occurrence_id uuid,result jsonb,primary key(user_id,client_event_id));
 create table public.events(id uuid primary key default gen_random_uuid(),user_id uuid,client_event_id uuid,type text,payload jsonb,screen text,occurred_at timestamptz,received_at timestamptz default now(),unique(user_id,client_event_id));
 `);
 const old=await readFile(new URL('../../migrations/20261128000100_teasing_cooldown_m8b.sql',import.meta.url),'utf8');
 const receiptTable=old.match(/create table if not exists public.cooldown_action_results[\s\S]*?\);/)[0];
 await db.exec(receiptTable);
 const source=await readFile(new URL('../../migrations/20261129000000_dev_clock_t1.sql',import.meta.url),'utf8');
 for(const name of ['create_task','delete_task','apply_task_lock']){
   const def=(name==='create_task'?old:source).match(new RegExp('create or replace function public\\.'+name+'\\([\\s\\S]*?\\$function\\$;'))?.[0];assert(def);await db.exec(def);
 }
 await db.exec(await readFile(new URL('../../migrations/20261223100000_safe_x_cooldown.sql',import.meta.url),'utf8'));
 await db.exec(await readFile(new URL('../../migrations/20261223094000_atomic_toggle_lock.sql',import.meta.url),'utf8'));
 const identify=async(owner,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('test.uid',$1,false)",[owner]);};
 const setTime=async time=>{now=time;await db.query("select set_config('test.now',$1,false)",[time])};
 const call=async(n,owner=A,at=now,reason='poke_spam')=>(await db.query('select public.apply_owned_shutdown_cooldown($1,$2,$3,$4) as result',[owner,id(n),reason,at])).rows[0].result;
 await setTime(now);
 await identify(B);await assert.rejects(call(10),/does not own/);
 assert.equal((await call(11,B)).outcome,'disabled');
 await identify(A,'anon');await assert.rejects(call(10),/permission denied/);
 await identify(A);const first=await call(10);
 assert.equal(first.duration_seconds,30);assert.equal(first.outcome,'started');assert.equal(first.shutdowns_today,1);
 assert.deepEqual(await call(10),first);
 await assert.rejects(call(10,A,now,'other'),/another reason/);
 const concurrent=await call(12);assert.equal(concurrent.outcome,'active');assert.equal(concurrent.shutdowns_today,1);assert.equal(concurrent.cooldown_until,first.cooldown_until);
 const legacy=(await db.query("select public.apply_shutdown_cooldown(300,'teasing') r")).rows[0].r;
 assert.equal(legacy.outcome,'active');assert.equal(legacy.cooldown_until,first.cooldown_until);
 // Real canonical planner remains accessible during a global cooldown.
 const task=(await db.query("select * from public.create_task('Take notes','one_off',2::smallint,false,null,null,null,'2026-12-23')")).rows[0];
 const done=(await db.query('select public.complete_occurrence($1,$2) r',[task.occurrence_id,id(20)])).rows[0].r;
 assert.equal(done.xp_awarded,20);assert.equal(done.coins_awarded,4);
 const undone=(await db.query('select public.uncomplete_occurrence($1,$2) r',[task.occurrence_id,id(21)])).rows[0].r;
 assert.equal(undone.xp_total,0);assert.equal(undone.coins,0);
 assert.equal((await db.query('select public.delete_task($1,$2) r',[task.task_id,id(22)])).rows[0].r.pending_occurrences_deleted,1);
 // The real atomic anti-farming reversal still works during X's break.
 const flip=(await db.query("select * from public.create_task('Flip test','one_off',2::smallint,false,null,null,null,'2026-12-23')")).rows[0];
 for(let i=0;i<7;i++){
  await setTime('2026-12-23T10:00:0'+i+'Z');
  await db.query('select public.'+(i%2?'uncomplete':'complete')+'_occurrence($1,$2)',[flip.occurrence_id,id(100+i)]);
 }
 const reversal=(await db.query('select public.apply_owned_toggle_lock($1,$2,$3,$4) r',[A,id(106),flip.occurrence_id,id(107)])).rows[0].r;
 assert.equal(reversal.reverted,true);
 const duringBreak=(await db.query('select public.apply_owned_shutdown_cooldown($1,$2,$3,$4) r',[A,id(108),'repeat_flip_lock',now])).rows[0].r;
 assert.equal(duringBreak.outcome,'active');assert.equal(duringBreak.shutdowns_today,1);
 // A per-task flip lock, unlike the entertainment cooldown, still protects rewards.
 const locked=(await db.query("select * from public.create_task('Repeated flips','one_off',2::smallint,false,null,null,null,'2026-12-23')")).rows[0];
 await db.query('select public.apply_task_lock($1,120,$2)',[locked.task_id,'toggle_loop']);
 await assert.rejects(db.query('select public.complete_occurrence($1,$2)',[locked.occurrence_id,id(23)]),/Task is locked/);
 await identify(B);await assert.rejects(db.query('select public.complete_occurrence($1,$2)',[locked.occurrence_id,id(24)]),/not owned/);
 // Old receipt never extends another device's new cooldown, even after expiry.
 await identify(A);await setTime('2026-12-23T10:00:31Z');
 let next=await call(13);assert.equal(next.duration_seconds,120);assert.equal(next.shutdowns_today,2);
 assert.deepEqual(await call(10),first);
 await setTime('2026-12-23T10:02:32Z');next=await call(14);assert.equal(next.duration_seconds,600);
 await setTime('2026-12-23T10:12:33Z');next=await call(15);assert.equal(next.duration_seconds,1800);
 await setTime('2026-12-23T10:42:34Z');next=await call(16);assert.equal(next.duration_seconds,1800);
 await setTime('2026-12-23T19:00:01Z');next=await call(17);assert.equal(next.duration_seconds,30);assert.equal(next.shutdowns_today,1);
 await setTime('2026-12-23T19:01:00Z');
 assert.equal((await call(18,A,'2026-12-23T10:00:00Z')).outcome,'expired');
 await db.exec('reset role');
 assert.equal((await db.query("select count(*)::int n from events where type='shutdown_started' and user_id=$1",[A])).rows[0].n,6);
 assert.equal((await db.query("select count(*)::int n from events where type='shutdown_started' and user_id=$1",[B])).rows[0].n,0);
 console.log('Safe X cooldown: owner gate, disabled, expiry, idempotent and concurrent receipt, catalog ladder and Karachi midnight, real planner and ledger, individual task lock PASS');
}finally{await db.close();}
