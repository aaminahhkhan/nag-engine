import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A=crypto.randomUUID(),B=crypto.randomUUID(),uid=()=>crypto.randomUUID(),zone='Asia/Karachi';
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const actor=async id=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[id]);await db.exec('set role authenticated')};
const clock=async instant=>{await db.exec('reset role');await db.query("update config set value=to_jsonb(round(extract(epoch from ($1::timestamptz-clock_timestamp()))/60)::integer) where key='dev_clock_offset_minutes'",[instant]);await db.exec("update config set value='true'::jsonb where key='dev_tools_enabled'")};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 const day=await val("select (clock_timestamp() at time zone $1)::date::text",[zone]);
 const dateAt=day=>day+'T23:15:00+05:00',past=i=>new Date(Date.parse(day+'T00:00:00Z')-i*86400000).toISOString().slice(0,10);
 await clock(dateAt(day));
 await db.query("update profiles set timezone=$1,onboarded_at=$2,nags_enabled=true,quiet_hours_start=null,quiet_hours_end=null",[zone,dateAt(past(10))]);
 const occurrence=async(owner,d)=>{await db.exec('reset role');const t=await val("insert into tasks(user_id,title,kind,created_at) values($1,'Test note','one_off',$2) returning id",[owner,dateAt(past(10))]);const o=await val("insert into task_occurrences(user_id,task_id,occurrence_date,status) values($1,$2,$3,'pending') returning id",[owner,t,d]);return {task:t,o}};
 const read=(owner=A,d=day,z=zone)=>val("select late_completion_snapshot($1,$2,$3::date)",[owner,z,d]);
 const claim=req=>val("select claim_late_completion_nag($1::jsonb)",[req]);
 const make=(owner,target,d=day)=>({owner_id:owner,claim_id:uid(),day:d,zone,rule_id:target.pattern?'D6_late_pattern':'D6_late_completion',reminder_key:'late-completion/'+d,target});
 const mark=async(owner,row)=>{await actor(owner);const event=uid();await val("select complete_occurrence($1,$2)",[row.o,event]);return event};
 const first=await occurrence(A,day);await actor(A);assert.equal((await read()).target,null);
 const event=await mark(A,first);const snap=await read(),t=snap.target;
 assert.equal(t.task_id,first.task);assert.equal(t.occurrence_id,first.o);assert.equal(t.event_id,event);assert.equal(t.pattern,false);assert.match(t.clock,/^23:1[45]$/);
 const req=make(A,t);
 await assert.rejects(read(B),/account_changed/);await assert.rejects(read(A,day,'UTC'),/calendar_changed/);
 assert.equal((await claim({...req,target:{...t,at_ms:t.at_ms+1}})).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set quiet_hours_start='22:00',quiet_hours_end='07:00' where user_id=$1",[A]);await actor(A);assert.equal((await read()).target,null);assert.equal((await claim(req)).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set quiet_hours_start=null,quiet_hours_end=null where user_id=$1",[A]);await actor(A);
 // Real undo invalidates exact pending receipt; re-completing is a new receipt.
 await val("select uncomplete_occurrence($1,$2)",[first.o,uid()]);assert.equal((await read()).target,null);assert.equal((await claim(req)).outcome,'ineligible');
 const event2=await mark(A,first),current=(await read()).target;assert.equal(current.event_id,event2);assert.notEqual(current.event_id,event);
 const r=make(A,current),before=await val("select to_jsonb(s) from user_state s where user_id=auth.uid()");
 assert.equal((await claim(r)).outcome,'claimed');assert.equal((await claim({...r,claim_id:uid()})).outcome,'already_claimed');
 const shown={rule_id:r.rule_id,reminder_key:r.reminder_key,passive_claim_id:r.claim_id,sequence_id:r.claim_id,beat_index:0,line_text:'It is late.'};
 assert.equal((await val("select log_owned_event(auth.uid(),$1,'nag_shown',$2::jsonb,'home',public._now())",[uid(),shown])).logged,true);
 assert.deepEqual(await val("select to_jsonb(s) from user_state s where user_id=auth.uid()"),before);
 // Prior marks: two distinct closed days, but unsupported rows alone prove no pattern.
 await db.exec('reset role');await db.query("update user_state set streak_current=2,streak_best=2 where user_id=$1",[B]);
 const historical=[];
 for(let i=1;i<=2;i++){
  const d=past(i),row=await occurrence(B,d),time=dateAt(d);
  await db.query("update task_occurrences set status='done',completed_at=$1 where id=$2",[time,row.o]);
  await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day,created_at) values($1,$2,1,1,true,$3)",[B,d,d+'T23:59:59+05:00']);
  historical.push({row,time});
 }
 const second=await occurrence(B,day);await mark(B,second);assert.equal((await read(B)).target.pattern,false);
 await db.exec('reset role');
 for(const {row,time} of historical){const e=uid(),payload={occurrence_id:row.o};
  await db.query("insert into occurrence_action_results(user_id,client_event_id,action,occurrence_id,result,created_at) values($1,$2,'complete',$3,$4::jsonb,$5)",[B,e,row.o,payload,time]);
  await db.query("insert into events(user_id,client_event_id,type,payload,screen,occurred_at) values($1,$2,'task_completed',$3::jsonb,'tasks',$4)",[B,e,payload,time]);
 }
 await actor(B);
 assert.equal((await read(B)).target.pattern,true);await assert.rejects(claim(r),/account_changed/);
 const p=make(B,(await read(B)).target);
 assert.equal((await claim(p)).outcome,'claimed');assert.equal((await claim({...p,claim_id:uid()})).outcome,'already_claimed');
 const next=new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 await clock(dateAt(next));const third=await occurrence(B,next);await mark(B,third);const after=(await read(B,next)).target;assert.equal(after.pattern,false);
 await clock(next+'T23:19:00+05:00');await actor(B);assert.equal((await read(B,next)).target,null);assert.equal((await claim(make(B,after,next))).outcome,'ineligible');
 await db.exec('reset role');assert.equal(await val("select has_function_privilege('anon','public.claim_late_completion_nag(jsonb)','execute')"),false);
 assert.equal(await val("select has_function_privilege('authenticated','lifequest_private.late_completion_target(uuid,date,text,timestamptz)','execute')"),false);
 console.log('D6 late mark PASS: actual receipt, profile date/quiet, undo/replacement, fabricated source/owner, single cross-device claim, once-ever evidence-based pattern, expiry, no reward changes and exact grants.');
}finally{await db.close()}
