import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),A=id(101),B=id(102);
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async(uid)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled';update profiles set onboarded_at=now(),timezone='UTC',nags_enabled=true");
 // Pick a synthetic mid-day clock using the existing isolated dev-clock fixture.
 const desired='2026-12-24T12:01:00Z';
 await db.query("update config set value=to_jsonb(round(extract(epoch from ($1::timestamptz-clock_timestamp()))/60)::integer) where key='dev_clock_offset_minutes'",[desired]);
 await db.exec("update config set value='true'::jsonb where key='dev_tools_enabled';update profiles set morning_review_time='12:00',evening_review_time='12:00'");
 const now=await val('select public._now()');const starts=new Date(Math.floor(now.getTime()/60000)*60000),day=starts.toISOString().slice(0,10),clock=starts.toISOString().slice(11,16);
 await db.query("insert into tasks(id,user_id,title,kind,schedule_time,duration_min) values($1,$2,'Test','one_off',$3::time,10),($4,$2,'Other','one_off',null,null),($5,$2,'Another','one_off',null,null)",[id(201),A,clock,id(202),id(203)]);
 await db.query("insert into task_occurrences(id,user_id,task_id,occurrence_date,scheduled_at,planned_clock) values($1,$2,$3,$4::date,$5,$6::time),($7,$2,$8,$4::date,null,null),($9,$2,$10,$4::date,null,null)",[id(301),A,id(201),day,starts.toISOString(),clock,id(302),id(202),id(303),id(203)]);
 await actor(A);
 const claim=r=>val("select public.claim_passive_nag($1::jsonb)",[r]);
 const r={owner_id:A,claim_id:id(401),day,zone:'UTC',rule_id:'B1_task_due_at_time',reminder_key:JSON.stringify([id(201),id(301),starts.getTime()]),target:{kind:'task',task_id:id(201),occurrence_id:id(301),start_ms:starts.getTime(),deferred:false}};
 assert.equal((await claim(r)).outcome,'claimed');
 assert.equal((await claim(r)).outcome,'already_claimed');
 assert.equal((await claim({...r,claim_id:id(402)})).outcome,'already_claimed');
 assert.equal((await claim({...r,claim_id:id(403),rule_id:'B1_task_due_unmarked'})).outcome,'ineligible');
 const due=Date.parse(day+'T12:00:00Z'),review={owner_id:A,claim_id:id(410),day,zone:'UTC',rule_id:'B6_morning_review',reminder_key:'morning-review/'+day,target:{kind:'morning',clock:'12:00',at_ms:due}};
 assert.equal((await claim(review)).outcome,'claimed');
 assert.equal((await claim({...review,claim_id:id(411)})).outcome,'already_claimed');
 const evening={...review,claim_id:id(412),rule_id:'B3_evening_review',reminder_key:'evening-review/'+day,target:{kind:'evening',clock:'12:00',at_ms:due,total:2,pending:2}};
 assert.equal((await claim({...evening,target:{...evening.target,total:3,pending:3}})).outcome,'ineligible');
 assert.equal((await claim(evening)).outcome,'claimed');
 await db.exec('reset role');
 await db.query("update profiles set nags_enabled=false where user_id=$1",[A]);await actor(A);
 assert.equal((await claim({...review,claim_id:id(420)})).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set nags_enabled=true,quiet_hours_start='11:00',quiet_hours_end='13:00' where user_id=$1",[A]);await actor(A);
 assert.equal((await claim({...review,claim_id:id(421)})).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set quiet_hours_start=null,quiet_hours_end=null where user_id=$1",[A]);
 // Account-wide daily cap includes distinct prior reservations across devices.
 for(let i=0;i<4;i++){
  const t=id(210+i),o=id(310+i);
  await db.query("insert into tasks(id,user_id,title,kind,schedule_time,duration_min) values($1,$2,'Another','one_off',$3::time,10)",[t,A,clock]);
  await db.query("insert into task_occurrences(id,user_id,task_id,occurrence_date,scheduled_at,planned_clock) values($1,$2,$3,$4::date,$5,$6::time)",[o,A,t,day,starts.toISOString(),clock]);
  await actor(A);
  const res=await claim({...r,claim_id:id(430+i),reminder_key:JSON.stringify([t,o,starts.getTime()]),target:{...r.target,task_id:t,occurrence_id:o}});
  assert.equal(res.outcome,i===3?'daily_cap':'claimed');await db.exec('reset role');
 }
 await actor(B);await assert.rejects(claim(r),/account_changed/);
 assert.equal((await claim({...r,owner_id:B,claim_id:id(413)})).outcome,'ineligible');
 assert.equal(await val("select count(*)::int from events where type='nag_shown'"),0);
 const payload={rule_id:r.rule_id,reminder_key:r.reminder_key,passive_claim_id:r.claim_id,sequence_id:r.claim_id,beat_index:0,line_text:'Test shown line'};
 const log=(event,body)=>val("select log_owned_event(auth.uid(),$1,'nag_shown',$2::jsonb,'home',public._now())",[event,body]);
 assert.equal((await log(id(450),payload)).outcome,'invalid_passive_claim','other owner cannot log the first account claim');
 await actor(A);
 assert.equal((await log(id(451),{...payload,reminder_key:'wrong'})).outcome,'invalid_passive_claim');
 assert.equal((await log(id(452),{...payload,beat_index:1})).outcome,'invalid_passive_claim');
 assert.equal((await log(id(453),payload)).logged,true);
 assert.equal((await log(id(453),payload)).outcome,'passive_claim_already_logged');
 assert.equal((await log(id(454),payload)).outcome,'passive_claim_already_logged');
 assert.equal((await log(id(455),{rule_id:'A1_poke_warm',line_text:'Legacy UI receipt'})).logged,true);
 assert.equal((await log(id(456),{rule_id:'B1_task_due_at_time',reminder_key:'legacy-queued-key'})).logged,true);
 assert.equal(await val("select count(*)::int from events where type='nag_shown'"),3);
 await db.exec('reset role');assert.equal(await val("select count(*)::int from lifequest_private.passive_nag_claims"),6);
 assert.equal(await val("select sum(coins)::int from public.user_state"),0);
 // Legacy queued exact reminder is respected by new builds; moved source and
 // a stale claim cannot consume a different occurrence. Private table is not API-readable.
 const bTask=id(220),bOcc=id(320);
 await db.query("insert into tasks(id,user_id,title,kind,schedule_time,duration_min) values($1,$2,'Legacy task','one_off',$3::time,20)",[bTask,B,clock]);
 await db.query("insert into task_occurrences(id,user_id,task_id,occurrence_date,scheduled_at,planned_clock) values($1,$2,$3,$4::date,$5,$6::time)",[bOcc,B,bTask,day,starts.toISOString(),clock]);
 const old={...r,owner_id:B,claim_id:id(460),reminder_key:JSON.stringify([bTask,bOcc,starts.getTime()]),target:{...r.target,task_id:bTask,occurrence_id:bOcc}};
 await actor(B);await assert.rejects(val("select count(*) from lifequest_private.passive_nag_claims"),/permission denied/);
 assert.equal((await log(id(461),{rule_id:old.rule_id,reminder_key:old.reminder_key})).logged,true);
 assert.equal((await claim(old)).outcome,'already_claimed');
 await db.exec('reset role');await db.query("update task_occurrences set status='done' where id=$1",[bOcc]);await actor(B);
 assert.equal((await claim({...old,claim_id:id(462)})).outcome,'ineligible');

 // The later distinct phase has its own reservation and ordinary start never
 // reappears. Use the existing isolated logical clock; no real time is changed.
 await db.exec('reset role');
 await db.exec("update config set value=to_jsonb((value #>> '{}')::integer+15) where key='dev_clock_offset_minutes'");
 await actor(A);
 assert.equal((await claim({...r,claim_id:id(463)})).outcome,'ineligible');
 const checkin={...r,claim_id:id(464),rule_id:'B1_task_due_unmarked'};
 assert.equal((await claim(checkin)).outcome,'claimed');
 assert.equal((await claim({...checkin,claim_id:id(465)})).outcome,'already_claimed');

 // A legitimately held start may still be eligible within its bounded
 // interval, but not after cooldown or day closure.
 await db.exec('reset role');
 const heldTask=id(221),heldOcc=id(321);
 await db.query("insert into tasks(id,user_id,title,kind,schedule_time,duration_min) values($1,$2,'Held work','one_off',$3::time,20)",[heldTask,B,clock]);
 await db.query("insert into task_occurrences(id,user_id,task_id,occurrence_date,scheduled_at,planned_clock) values($1,$2,$3,$4::date,$5,$6::time)",[heldOcc,B,heldTask,day,starts.toISOString(),clock]);
 const held={...old,claim_id:id(466),reminder_key:JSON.stringify([heldTask,heldOcc,starts.getTime()]),target:{...old.target,task_id:heldTask,occurrence_id:heldOcc,deferred:true}};
 await db.query("update user_state set cooldown_until=public._now()+interval '2 minutes' where user_id=$1",[B]);await actor(B);
 assert.equal((await claim(held)).outcome,'ineligible');
 await db.exec('reset role');await db.query("update user_state set cooldown_until=null where user_id=$1",[B]);await actor(B);
 assert.equal((await claim({...held,claim_id:id(467),target:{...held.target,deferred:false}})).outcome,'ineligible');
 assert.equal((await claim(held)).outcome,'claimed');
 await db.exec('reset role');await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values($1,$2::date,1,0,false)",[B,day]);await actor(B);
 assert.equal((await claim({...held,claim_id:id(468)})).outcome,'ineligible');
 console.log('PASS exact passive claim, duplicate and phase gates, review counts, owner isolation, no fake events or rewards');
}finally{await db.close();}
