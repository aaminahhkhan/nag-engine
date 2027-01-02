import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A=crypto.randomUUID(),B=crypto.randomUUID(),C=crypto.randomUUID(),uid=()=>crypto.randomUUID(),zone='Asia/Karachi';
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const actor=async id=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[id]);await db.exec('set role authenticated')};
const clock=async instant=>{await db.exec('reset role');await db.query("update config set value=to_jsonb(round(extract(epoch from ($1::timestamptz-clock_timestamp()))/60)::integer) where key='dev_clock_offset_minutes'",[instant]);await db.exec("update config set value='true'::jsonb where key='dev_tools_enabled'")};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid'),($3,'c@example.invalid')",[A,B,C]);
 const day=await val("select (clock_timestamp() at time zone $1)::date::text",[zone]);
 const dateAt=(d,h)=>d+'T'+h+':00+05:00',past=i=>new Date(Date.parse(day+'T00:00:00Z')-i*86400000).toISOString().slice(0,10);
 await clock(dateAt(day,'10:05'));
 await db.query("update profiles set timezone=$1,onboarded_at=$2,nags_enabled=true,quiet_hours_start=null,quiet_hours_end=null",[zone,dateAt(past(10),'10:00')]);
 const occurrence=async(owner,d,start,rare=true)=>{
  await db.exec('reset role');const t=await val("insert into tasks(user_id,title,kind,created_at,schedule_time,duration_min) values($1,'Timed note','one_off',$2,$3,30) returning id",[owner,dateAt(past(10),'10:00'),start]);
  const id=(rare?'0':'f')+uid().slice(1);const o=await val("insert into task_occurrences(id,user_id,task_id,occurrence_date,status,scheduled_at,planned_clock) values($1,$2,$3,$4,'pending',$5,$6) returning id",[id,owner,t,d,start?dateAt(d,start):null,start]);return {task:t,o};
 };
 const read=(owner=A,d=day,z=zone)=>val("select timed_completion_snapshot($1,$2,$3::date)",[owner,z,d]);
 const claim=req=>val("select claim_timed_completion_nag($1::jsonb)",[req]);
 const make=(owner,target,d=day)=>({owner_id:owner,claim_id:uid(),day:d,zone,rule_id:target.mode==='early'?'B4_task_marked_early':'B6_task_marked_on_time',reminder_key:'timed-completion/'+d,target});
 const mark=async(owner,row)=>{await actor(owner);const event=uid();await val("select complete_occurrence($1,$2)",[row.o,event]);return event};
 const first=await occurrence(A,day,'11:00');await actor(A);assert.equal((await read()).target,null);
 const event=await mark(A,first),t=(await read()).target;assert.equal(t.mode,'early');assert.equal(t.task_id,first.task);assert.equal(t.occurrence_id,first.o);assert.equal(t.event_id,event);
 const req=make(A,t);
 await assert.rejects(read(B),/account_changed/);await assert.rejects(read(A,day,'UTC'),/calendar_changed/);
 assert.equal((await claim({...req,target:{...t,start_ms:t.start_ms+1}})).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set quiet_hours_start='09:00',quiet_hours_end='11:00' where user_id=$1",[A]);await actor(A);assert.equal((await read()).target,null);assert.equal((await claim(req)).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set quiet_hours_start=null,quiet_hours_end=null where user_id=$1",[A]);await actor(A);
 // Editing the task after the mark invalidates original timing, even if only duration changes.
 await db.exec('reset role');await db.query("update tasks set duration_min=45 where id=$1",[first.task]);await actor(A);assert.equal((await read()).target,null);assert.equal((await claim(req)).outcome,'ineligible');
 await val("select uncomplete_occurrence($1,$2)",[first.o,uid()]);assert.equal((await read()).target,null);
 const event2=await mark(A,first),current=(await read()).target;assert.equal(current.event_id,event2);assert.equal(current.duration,45);
 const r=make(A,current),before=await val("select to_jsonb(s) from user_state s where user_id=auth.uid()");
 assert.equal((await claim(r)).outcome,'claimed');assert.equal((await claim({...r,claim_id:uid()})).outcome,'already_claimed');
 const shown={rule_id:r.rule_id,reminder_key:r.reminder_key,passive_claim_id:r.claim_id,sequence_id:r.claim_id,beat_index:0,line_text:'Checked early.'};
 assert.equal((await val("select log_owned_event(auth.uid(),$1,'nag_shown',$2::jsonb,'home',public._now())",[uid(),shown])).logged,true);
 assert.deepEqual(await val("select to_jsonb(s) from user_state s where user_id=auth.uid()"),before);
 // Both timed rules share a daily reservation across devices.
 const onA=await occurrence(A,day,'10:00');await mark(A,onA);
 await db.exec('reset role');await db.query("update user_state set trust=75 where user_id=$1",[A]);await actor(A);
 const secondMode=(await read()).target;assert.equal(secondMode.mode,'on_time');
 assert.equal((await claim(make(A,secondMode))).outcome,'already_claimed');
 const on=await occurrence(B,day,'10:00');await mark(B,on);assert.equal((await read(B)).target,null);
 await db.exec('reset role');await db.query("update user_state set trust=75 where user_id=$1",[B]);await actor(B);
 const onTarget=(await read(B)).target;assert.equal(onTarget.mode,'on_time');const onReq=make(B,onTarget);
 await assert.rejects(claim(r),/account_changed/);assert.equal((await claim(onReq)).outcome,'claimed');
 const ordinary=await occurrence(C,day,'10:00',false);await mark(C,ordinary);await db.exec('reset role');await db.query("update user_state set trust=75 where user_id=$1",[C]);await actor(C);assert.equal((await read(C)).target,null,'ordinary on-time mark silent');
 // Untimed, out-of-window, late night, historical or changed-day cannot claim.
 const untimed=await occurrence(C,day,null);await mark(C,untimed);assert.equal((await read(C)).target,null);
 await clock(dateAt(day,'10:10'));await actor(B);assert.equal((await read(B)).target,null);
 await clock(dateAt(day,'23:10'));const late=await occurrence(C,day,'23:55');await mark(C,late);assert.equal((await read(C)).target,null);
 await db.exec('reset role');assert.equal(await val("select has_function_privilege('anon','public.claim_timed_completion_nag(jsonb)','execute')"),false);
 assert.equal(await val("select has_function_privilege('authenticated','lifequest_private.timed_completion_target(uuid,date,text,timestamptz)','execute')"),false);
 console.log('B4/B6 timed mark PASS: exact receipt/revisions, owner, quiet, undo/replacement, rare high trust, no extra reward, nighttime exclusion, expiry and grants.');
}finally{await db.close()}
