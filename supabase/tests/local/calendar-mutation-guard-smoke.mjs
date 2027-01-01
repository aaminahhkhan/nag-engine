import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000161',B='00000000-0000-4000-8000-000000000162';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async(uid)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled'");
 await actor(A);
 await assert.rejects(db.exec("update profiles set timezone='Not/AZone',onboarded_at=now() where user_id=auth.uid()"),/valid timezone/i);
 // Browser Intl is case-insensitive; the actual release calendar trigger
 // requires an exact pg_timezone_names spelling on first setup.
 await assert.rejects(db.exec("update profiles set timezone='asia/karachi',onboarded_at=now() where user_id=auth.uid()"),/valid timezone/i);
 assert.equal(await val("select onboarded_at from profiles where user_id=auth.uid()"),null);
 await db.exec("update profiles set timezone='Asia/Karachi',onboarded_at=now() where user_id=auth.uid()");
 assert.equal(await val("select timezone from profiles where user_id=auth.uid()"),'Asia/Karachi');
 await db.exec("update profiles set display_name='X',onboarded_at=now() where user_id=auth.uid()"); // settings and retry
 await assert.rejects(db.exec("update profiles set timezone='UTC' where user_id=auth.uid()"),/review calendar/i);
 await assert.rejects(db.exec("update profiles set onboarded_at=null where user_id=auth.uid()"),/review calendar/i);
 await assert.rejects(db.exec("delete from profiles where user_id=auth.uid()"),/permission denied/i);
 await assert.rejects(db.exec("insert into profiles(user_id,timezone) values(auth.uid(),'UTC')"),/permission denied/i);
 const day=await val("select (public._now() at time zone 'Asia/Karachi')::date::text");
 // A stale refresh cannot act on the current user's calendar. Verify this
 // for every mutation used by automatic app startup, not only close_day.
 const ownershipState=async()=>val(`select jsonb_build_object(
  'occurrences',(select count(*) from task_occurrences),
  'prayers',(select count(*) from prayer_occurrences),
  'promises',(select count(*) from promise_results),
  'closures',(select count(*) from day_closures),
  'wallet',(select to_jsonb(s) from user_state s where s.user_id=auth.uid()))`);
 const beforeGuard=await ownershipState();
 const yesterday=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 for(const fn of ['ensure_occurrences','prepare_routine_week','ensure_prayer_occurrences','evaluate_promises','close_day']){
  const date=fn==='close_day'?yesterday:day;
  const query='select '+fn+'($1::date,$2::uuid,$3,$4::date)';
  await assert.rejects(val(query,[date,B,'Asia/Karachi',day]),/account_changed/);
  await assert.rejects(val(query,[date,A,'UTC',day]),/calendar_changed/);
  await assert.rejects(val(query,[date,A,'Asia/Karachi',yesterday]),/calendar_changed/);
  await assert.rejects(val(query,[fn==='close_day'?day:yesterday,A,'Asia/Karachi',day]),/calendar_changed/);
 }
 assert.deepEqual(await ownershipState(),beforeGuard);
 await val('select ensure_occurrences($1::date,$2::uuid,$3,$4::date)',[day,A,'Asia/Karachi',day]);
 await val('select prepare_routine_week($1::date,$2::uuid,$3,$4::date)',[day,A,'Asia/Karachi',day]);
 await val('select evaluate_promises($1::date,$2::uuid,$3,$4::date)',[day,A,'Asia/Karachi',day]);
 const close=await val('select close_day($1::date,$2::uuid,$3,$4::date)',[yesterday,A,'Asia/Karachi',day]);
 assert.equal(close.date,yesterday);assert.equal(close.already_closed,false);
 const repeat=await val('select close_day($1::date,$2::uuid,$3,$4::date)',[yesterday,A,'Asia/Karachi',day]);
 assert.equal(repeat.already_closed,true);

 // Date-only batches also carry the exact review calendar. Even a future
 // row which would otherwise still be valid must refuse a stale peer zone.
 const future=new Date(Date.parse(day+'T00:00:00Z')+2*86400000).toISOString().slice(0,10);
 const batchRows=[{title:'Calendar-pinned review',day:future,effort:2,important:false,durationMinutes:25}];
 const batchId=await val('select gen_random_uuid()'),otherBatch=await val('select gen_random_uuid()');
 const batchCall=(owner=A,id=batchId,rows=batchRows,zone='Asia/Karachi',date=day)=>val('select create_chat_task_batch($1,$2,$3::jsonb,$4,$5::date)',[owner,id,JSON.stringify(rows),zone,date]);
 const beforeBatch=await val('select count(*) from tasks');
 await assert.rejects(batchCall(B),/Authentication required/);
 await assert.rejects(batchCall(A,batchId,batchRows,'UTC',day),/saved calendar changed/i);
 await assert.rejects(batchCall(A,batchId,batchRows,'Asia/Karachi',yesterday),/saved calendar changed/i);
 await assert.rejects(batchCall(A,batchId,batchRows,null,null),/no verified calendar/i);
 await assert.rejects(batchCall(A,otherBatch,[batchRows[0],{...batchRows[0],effort:9}]),/invalid details/i);
 assert.equal(await val('select count(*) from tasks'),beforeBatch);
 const firstBatch=await batchCall();
 assert(firstBatch.created);
 const afterBatch=await val('select count(*) from tasks');
 assert.equal(Number(afterBatch),Number(beforeBatch)+1);
 for(const [zone,date] of [['UTC',yesterday],[null,null]]) {
   const retry=await batchCall(A,batchId,batchRows,zone,date);
   assert.equal(retry.created,false);assert.deepEqual(retry.task_ids,firstBatch.task_ids);
 }
 await assert.rejects(batchCall(A,batchId,[{...batchRows[0],title:'Wrong payload'}],null,null),/different review/i);
 await assert.rejects(batchCall(A,otherBatch,batchRows,null,null),/no verified calendar/i);
 assert.equal(await val('select count(*) from tasks'),afterBatch);
 assert.equal(await val("select schedule_time from tasks where id=$1",[firstBatch.task_ids[0]]),null);
 assert.deepEqual(await val("select jsonb_build_object('xp',xp_awarded,'coins',coins_awarded,'status',status) from task_occurrences where task_id=$1",[firstBatch.task_ids[0]]),{xp:0,coins:0,status:'pending'});
 const legacyId=await val('select gen_random_uuid()');
 const legacyRows=[{...batchRows[0],title:'Older app committed batch'}];
 const legacy=await val('select create_chat_task_batch($1,$2,$3::jsonb)',[A,legacyId,JSON.stringify(legacyRows)]);
 assert(legacy.created);
 assert.deepEqual((await batchCall(A,legacyId,legacyRows,null,null)).task_ids,legacy.task_ids);
 await actor(B);await assert.rejects(batchCall(A),/Authentication required/);
 await actor(A);
 const task=(await db.query("select * from create_task('Example','one_off',1::smallint,false,null,10,null,$1::date)",[day])).rows[0];
 assert(task.task_id&&task.occurrence_id);
 await db.query("update tasks set title='Edited',effort=2 where id=$1",[task.task_id]);
 assert.equal(await val("select title from tasks where id=$1",[task.task_id]),'Edited');
 await assert.rejects(db.query("update tasks set schedule_time='09:00' where id=$1",[task.task_id]),/permission denied/i);
 await assert.rejects(db.query("delete from tasks where id=$1",[task.task_id]),/permission denied/i);
 await assert.rejects(db.exec("insert into tasks(user_id,title,kind) values(auth.uid(),'Bypass','one_off')"),/permission denied/i);
 await assert.rejects(db.query("insert into task_occurrences(user_id,task_id,occurrence_date) values(auth.uid(),$1,$2::date+1)",[task.task_id,day]),/permission denied/i);
 await val("select complete_occurrence($1,gen_random_uuid())",[task.occurrence_id]);
 const wallet=await val("select coins from user_state where user_id=auth.uid()");
 await val("select delete_task($1,gen_random_uuid())",[task.task_id]);
 assert.equal(await val("select status from task_occurrences where id=$1",[task.occurrence_id]),'done');
 assert.equal(await val("select coins from user_state where user_id=auth.uid()"),wallet);
 await actor(B);
 assert.equal(await val("select count(*)::integer from tasks"),0);
 // Legacy account with tasks but no onboarding cannot silently change clock.
 await assert.rejects(val('select close_day($1::date,$2::uuid,$3,$4::date)',[yesterday,A,'Asia/Karachi',day]),/account_changed/);
 const dayB=await val("select (public._now() at time zone 'UTC')::date::text");
 await db.query("select * from create_task('Legacy','one_off',1::smallint,false,null,10,null,$1::date)",[dayB]);
 await assert.rejects(db.exec("update profiles set timezone='Europe/London',onboarded_at=now() where user_id=auth.uid()"),/already has calendar/i);
 await db.exec("update profiles set onboarded_at=now() where user_id=auth.uid()");
 assert.equal(await val("select timezone from profiles where user_id=auth.uid()"),'UTC');
 await db.exec("reset role;update config set value='true'::jsonb where key='dev_tools_enabled'");
 await actor(A);
 await db.exec("update profiles set timezone='Pacific/Kiritimati',onboarded_at=null where user_id=auth.uid()");
 assert.equal(await val("select timezone from profiles where user_id=auth.uid()"),'Pacific/Kiritimati');
 await assert.rejects(batchCall(A,otherBatch),/saved calendar changed/i);
 assert.deepEqual((await batchCall()).task_ids,firstBatch.task_ids);
 await db.exec("reset role");await db.query("delete from auth.users where id=$1",[A]);
 assert.equal(await val("select count(*)::integer from profiles where user_id=$1",[A]),0);
 assert.equal(await val("select count(*)::integer from tasks where user_id=$1",[A]),0);
 console.log('Calendar mutation guard PASS: first setup, idempotent retry, owner isolation, direct timezone/reset/CRUD denial, canonical completion/archive with history and rewards preserved, legacy history, isolated developer mode and account cascade.');
}finally{await db.close();}
