import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000191',B='00000000-0000-4000-8000-000000000192';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async(uid)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await actor(A);
 const id=crypto.randomUUID(),day=await val("select (public._now() at time zone 'UTC')::date::text");
 const task=(await db.query("select * from create_task('Real task','one_off',1::smallint,false,null,10,null,$1::date)",[day])).rows[0];
 for(const type of ['task_completed','task_uncompleted','prayer_marked','prayer_unmarked','promise_broken','achievement_claimed','shutdown_started','day_closed','task_locked']){
  const r=await val("select log_owned_event($1,$2,$3,$4,'home',public._now())",[A,id,type,{occurrence_id:task.occurrence_id}]);
  assert.deepEqual(r,{client_event_id:id,logged:false,outcome:'server_owned_event'});
 }
 assert.equal(await val("select count(*)::int from events where client_event_id=$1",[id]),0);
 assert.equal(await val("select log_event(gen_random_uuid(),'task_completed','{}','home',public._now())").then(x=>x.logged),false);
 await assert.rejects(db.exec("insert into events(user_id,client_event_id,type,payload,screen,occurred_at) values(auth.uid(),gen_random_uuid(),'x_poked','{}','home',now())"),/permission denied/i);
 const telemetry=await val("select log_owned_event($1,gen_random_uuid(),'x_poked','{}','room',public._now())",[A]);
 assert.equal(telemetry.logged,true);
 await val("select complete_occurrence($1,$2)",[task.occurrence_id,id]);
 assert.equal(await val("select type from events where client_event_id=$1",[id]),'task_completed');
 assert.equal(await val("select status from task_occurrences where id=$1",[task.occurrence_id]),'done');
 await actor(B);await assert.rejects(val("select log_owned_event($1,$2,'task_completed','{}','home',public._now())",[A,id]),/account/i);
 assert.equal(await val("select count(*)::int from events where client_event_id=$1",[id]),0);
 console.log('Server-owned events PASS: fake canonical action denied through both RPCs, raw insert refused, legacy ignored receipt, real completion with same ID succeeds, telemetry and owner isolation preserved.');
}finally{await db.close();}
