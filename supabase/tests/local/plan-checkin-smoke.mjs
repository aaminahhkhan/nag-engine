import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A=crypto.randomUUID(),B=crypto.randomUUID(),uuid=()=>crypto.randomUUID();
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 const realNow=await val('select clock_timestamp()'),offset=Math.max(-12,Math.min(12,16-realNow.getUTCHours())),offsetMs=offset*3600000,zone=offset===0?'UTC':'Etc/GMT'+(offset>0?'-':'+')+Math.abs(offset);
 const day=new Date(realNow.getTime()+offsetMs).toISOString().slice(0,10),at_ms=Date.parse(day+'T16:00:00Z')-offsetMs,desired=new Date(at_ms+60000).toISOString();
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled'");
 await db.query("update config set value=to_jsonb(round(extract(epoch from ($1::timestamptz-clock_timestamp()))/60)::integer) where key='dev_clock_offset_minutes'",[desired]);
 await db.exec("update config set value='true'::jsonb where key='dev_tools_enabled'");
 await db.query("update profiles set timezone=$1,onboarded_at=now(),nags_enabled=true,morning_review_time=null,evening_review_time=null",[zone]);
 await db.exec("update user_state set streak_current=3,streak_best=3");
 assert.equal(await val("select (public._now() at time zone $1)::date::text",[zone]),day);
 const oldAt=new Date(at_ms-3*86400000).toISOString(),old=await val("insert into tasks(user_id,title,kind,created_at) values($1,'Recorded routine','routine',$2) returning id",[A,oldAt]);
 const prior=[];
 for(let i=1;i<=3;i++){
  const date=new Date(Date.parse(day+'T00:00:00Z')-i*86400000).toISOString().slice(0,10);
  const at=new Date(Date.parse(date+'T09:30:00Z')-offsetMs).toISOString();
  const oid=await val("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values($1,$2,$3,'done',$4) returning id",[A,old,date,at]);
  prior.push({date,at,oid});await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values($1,$2,1,1,true)",[A,date]);
 }
 const seed=async(date,kind,z=zone,outcome='saved')=>{
  const request=uuid(),identity={today:date,zone:z,task:{kind}},result={owner_id:A,request_id:request,outcome,task_id:uuid(),occurrence_id:uuid(),review:identity};
  await db.query("insert into reviewed_task_creation_receipts(user_id,request_id,review,result) values($1,$2,$3::jsonb,$4::jsonb)",[A,request,identity,result]);return request;
 };
 const read=(owner=A,z=zone,d=day)=>val("select rhythm_checkin_snapshot($1,$2,$3::date)",[owner,z,d]);
 const claim=r=>val("select claim_passive_nag($1::jsonb)",[r]);
 const target={kind:'plan',clock:'16:00',at_ms},req={owner_id:A,claim_id:uuid(),day,zone,rule_id:'C5_plan_checkin',reminder_key:'plan-checkin/'+day,target};
 const state=()=>val("select to_jsonb(s) from user_state s where user_id=$1",[A]);
 await seed(prior[0].date,'routine');await seed(prior[1].date,'routine');await actor(A);assert.equal((await read()).plan_target,null);
 await db.exec('reset role');await seed(prior[0].date,'one_off');await seed(prior[0].date,'one_off');
 await seed(prior[1].date,'one_off',zone,'conflict');await seed(prior[1].date,'one_off','Asia/Karachi');
 await actor(A);assert.equal((await read()).plan_target,null);
 await db.exec('reset role');await seed(prior[1].date,'one_off');await actor(A);const before=await state();
 assert.deepEqual(await read(),{owner_id:A,profile_day:day,profile_timezone:zone,target:null,plan_target:target});
 await assert.rejects(read(B),/account_changed/);await assert.rejects(read(A,zone==='UTC'?'Asia/Karachi':'UTC'),/calendar_changed/);
 assert.equal((await claim({...req,target:{...target,at_ms:at_ms+1}})).outcome,'ineligible');
 await db.exec('reset role');await db.query("update day_closures set good_day=false where user_id=$1 and date=$2",[A,prior[2].date]);await actor(A);assert.equal((await read()).plan_target,null);
 await db.exec('reset role');await db.query("update day_closures set good_day=true where user_id=$1 and date=$2",[A,prior[2].date]);await db.query("update profiles set evening_review_time='16:30' where user_id=$1",[A]);await actor(A);assert.equal((await read()).plan_target,null);
 await db.exec('reset role');await db.query("update profiles set evening_review_time=null,morning_review_time='08:00' where user_id=$1",[A]);await actor(A);assert.equal((await read()).plan_target,null);
 await db.exec('reset role');await db.query("update profiles set morning_review_time=null,quiet_hours_start='15:30',quiet_hours_end='17:00' where user_id=$1",[A]);await actor(A);assert.equal((await claim(req)).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set quiet_hours_start=null,quiet_hours_end=null,nags_enabled=false where user_id=$1",[A]);await actor(A);assert.equal((await read()).plan_target,null);
 await db.exec('reset role');await db.query("update profiles set nags_enabled=true where user_id=$1",[A]);const todays=await seed(day,'one_off');await actor(A);assert.equal((await read()).plan_target,null);
 await db.exec('reset role');await db.query("delete from reviewed_task_creation_receipts where user_id=$1 and request_id=$2",[A,todays]);
 const event=uuid();await db.query("insert into events(user_id,client_event_id,type,payload,screen,occurred_at) values($1,$2,'task_completed','{}','tasks',public._now())",[A,event]);await actor(A);assert.equal((await read()).plan_target,null);
 await db.exec('reset role');await db.query("delete from events where user_id=$1 and client_event_id=$2",[A,event]);
 const task=await val("insert into tasks(user_id,title,kind,created_at,duration_min) values($1,'Fixed work','one_off',$2,30) returning id",[A,oldAt]);
 const pending=await val("insert into task_occurrences(user_id,task_id,occurrence_date,status,scheduled_at,planned_clock) values($1,$2,$3,'pending',$4,'16:00') returning id",[A,task,day,new Date(at_ms).toISOString()]);
 await actor(A);assert.equal((await read()).plan_target,null);
 await db.exec('reset role');await db.query("delete from task_occurrences where id=$1",[pending]);await actor(B);
 assert.equal((await read(B)).plan_target,null);await assert.rejects(claim(req),/account_changed/);
 await actor(A);assert.deepEqual((await read()).plan_target,target);
 assert.equal((await claim(req)).outcome,'claimed');assert.equal((await claim({...req,claim_id:uuid()})).outcome,'already_claimed');
 const shown={rule_id:req.rule_id,reminder_key:req.reminder_key,passive_claim_id:req.claim_id,sequence_id:req.claim_id,beat_index:0,line_text:'A little planning nudge'};
 assert.equal((await val("select log_owned_event(auth.uid(),$1,'nag_shown',$2::jsonb,'home',public._now())",[uuid(),shown])).logged,true);
 assert.equal((await val("select log_owned_event(auth.uid(),$1,'nag_shown',$2::jsonb,'home',public._now())",[uuid(),shown])).outcome,'passive_claim_already_logged');
 assert.deepEqual(await state(),before);
 // Another device must not reserve H1 or a chosen morning cue after C5.
 // Make the actual five-day history consistent at 14:00 (H1 due 16:00).
 await db.exec('reset role');await db.query("update user_state set streak_current=5,streak_best=5 where user_id=$1",[A]);
 for(let i=1;i<=5;i++){
   const date=new Date(Date.parse(day+'T00:00:00Z')-i*86400000).toISOString().slice(0,10);
   const mark=new Date(Date.parse(date+'T14:00:00Z')-offsetMs).toISOString();
   if(i<=3)await db.query("update task_occurrences set completed_at=$1 where user_id=$2 and occurrence_date=$3",[mark,A,date]);
   else{
    await db.query("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values($1,$2,$3,'done',$4)",[A,old,date,mark]);
    await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values($1,$2,1,1,true)",[A,date]);
   }
 }
 await db.query("insert into task_occurrences(user_id,task_id,occurrence_date,status) values($1,$2,$3,'pending')",[A,task,day]);
 await actor(A);
 const rhythm={kind:'rhythm',clock:'16:00',at_ms};assert.deepEqual((await read()).target,rhythm);
 assert.equal((await claim({...req,claim_id:uuid(),rule_id:'H1_rhythm_checkin',reminder_key:'rhythm-checkin/'+day,target:rhythm})).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set morning_review_time='16:00' where user_id=$1",[A]);await actor(A);
 assert.equal((await claim({...req,claim_id:uuid(),rule_id:'B6_morning_review',reminder_key:'morning-review/'+day,target:{kind:'morning',clock:'16:00',at_ms}})).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set morning_review_time=null where user_id=$1",[A]);
 await db.query("update config set value=to_jsonb((value #>> '{}')::integer+61) where key='dev_clock_offset_minutes'");await actor(A);
 assert.equal((await read()).plan_target,null);assert.equal((await claim({...req,claim_id:uuid()})).outcome,'ineligible');
 await db.exec('reset role');assert.equal(await val("select count(*)::int from lifequest_private.passive_nag_claims where user_id=$1",[A]),1);
 await db.exec('set role anon');await assert.rejects(read(),/permission denied/);
 console.log('C5 PASS: exact reviewed one-off creation history, consecutive real good days, current empty plan, missed/foreign/quiet and review refusal, active task silence, exact single claim and no rewards or day changes.');
}finally{await db.close();}
