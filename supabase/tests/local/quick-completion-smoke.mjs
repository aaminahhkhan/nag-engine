import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href), db=new PGlite();
const A=crypto.randomUUID(),B=crypto.randomUUID(),C=crypto.randomUUID(),uid=()=>crypto.randomUUID(),zone='Asia/Karachi';
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const actor=async id=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[id]);await db.exec('set role authenticated')};
const clock=async instant=>{await db.exec('reset role');await db.query("update config set value=to_jsonb(round(extract(epoch from ($1::timestamptz-clock_timestamp()))/60)::integer) where key='dev_clock_offset_minutes'",[instant]);await db.exec("update config set value='true'::jsonb where key='dev_tools_enabled'")};
const pause=()=>new Promise(r=>setTimeout(r,1100));
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid'),($3,'c@example.invalid')",[A,B,C]);
 const day=await val("select (clock_timestamp() at time zone $1)::date::text",[zone]),at=h=>day+'T'+h+':00+05:00',past=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString();
 await clock(at('10:05'));await db.query("update profiles set timezone=$1,onboarded_at=$2,nags_enabled=true,quiet_hours_start=null,quiet_hours_end=null",[zone,past]);
 const create=async(owner,title,scheduled=null)=>{await actor(owner);const r=await val("select save_reviewed_task_creation($1,$2,$3::date,$4,$5::jsonb)",[owner,zone,day,uid(),{title,kind:'one_off',effort:2,important:false,duration:null,clock:scheduled,days:null,conflict_policy:'check'}]);assert.equal(r.outcome,'saved');return {task:r.task_id,o:r.occurrence_id}};
 const mark=async(owner,row)=>{await actor(owner);const event=uid();await val("select complete_occurrence($1,$2)",[row.o,event]);return event};
 const read=(owner=A,d=day,z=zone)=>val("select timed_completion_snapshot($1,$2,$3::date)",[owner,z,d]);
 const claim=req=>val("select claim_timed_completion_nag($1::jsonb)",[req]);
 const request=(owner,target)=>({owner_id:owner,claim_id:uid(),day,zone,rule_id:'D5_quick_checkmarks',reminder_key:'timed-completion/'+day,target});
 const first=await create(A,'One note');await mark(A,first);assert.equal((await read()).target,null,'A single quick check is quiet');
 await pause();const second=await create(A,'Two notes');const secondEvent=await mark(A,second);const t=(await read()).target;
 assert(t);assert.equal(t.mode,'instant');assert.equal(t.task_id,second.task);assert.equal(t.occurrence_id,second.o);assert.equal(t.event_id,secondEvent);assert.equal(t.prior_task_id,first.task);assert(t.at_ms-t.created_ms<=10000);assert(t.prior_at_ms-t.prior_created_ms<=10000);
 const req=request(A,t);
 await assert.rejects(read(B),/account_changed/);await assert.rejects(read(A,day,'UTC'),/calendar_changed/);
 assert.equal((await claim({...req,target:{...t,created_ms:t.created_ms-1}})).outcome,'ineligible');
 assert.equal((await claim({...req,target:{...t,prior_event_id:uid()}})).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set quiet_hours_start='09:00',quiet_hours_end='11:00' where user_id=$1",[A]);await actor(A);assert.equal((await read()).target,null);assert.equal((await claim(req)).outcome,'ineligible');
 await db.exec('reset role');await db.query("update profiles set quiet_hours_start=null,quiet_hours_end=null where user_id=$1",[A]);await actor(A);
 const receipt=await val("select to_jsonb(s) from user_state s where user_id=auth.uid()");
 assert.equal((await claim(req)).outcome,'claimed');assert.equal((await claim({...req,claim_id:uid()})).outcome,'already_claimed');
 assert.deepEqual(await val("select to_jsonb(s) from user_state s where user_id=auth.uid()"),receipt);
 // Undo either mark invalidates the factual pattern; a recheck of the same
 // occurrence is not a new created check.
 await val("select uncomplete_occurrence($1,$2)",[first.o,uid()]);assert.equal((await read()).target,null);
 await mark(A,first);assert.equal((await read()).target,null);
 // No cross-device extra claim even under another completion mode.
 const timed=await create(A,'Timed notes','11:30');await db.exec('reset role');await db.query("update tasks set duration_min=25 where id=$1",[timed.task]);await mark(A,timed);
 const timedTarget=(await read()).target;assert.equal(timedTarget.mode,'early');
 assert.equal((await claim({...request(A,timedTarget),rule_id:'B4_task_marked_early'})).outcome,'already_claimed');
 // Independent owner: first and second real creations, then a post-mark
 // metadata edit invalidates the prior original snapshot.
 const b1=await create(B,'First B');await mark(B,b1);await pause();const b2=await create(B,'Second B');await mark(B,b2);const bt=(await read(B)).target;assert(bt);
 await db.exec('reset role');await db.query("update tasks set duration_min=20 where id=$1",[b1.task]);await actor(B);assert.equal((await read(B)).target,null);assert.equal((await claim(request(B,bt))).outcome,'ineligible');await assert.rejects(claim(req),/account_changed/);
 // A real atomic multi-task creation cannot be mistaken for distinct
 // deliberate creations, even when the two marks are a second apart.
 await actor(C);const batch=await val("select create_chat_task_batch($1,$2,$3::jsonb)",[C,uid(),['First C','Second C'].map(title=>({title,day,effort:2,important:false,durationMinutes:null}))]);
 assert.equal(batch.task_ids.length,2);const c1={o:await val("select id from task_occurrences where task_id=$1",[batch.task_ids[0]])},c2={o:await val("select id from task_occurrences where task_id=$1",[batch.task_ids[1]])};await mark(C,c1);await pause();await mark(C,c2);assert.equal((await read(C)).target,null);
 await clock(at('10:14'));await actor(C);assert.equal((await read(C)).target,null);
 await clock(at('23:20'));const late=await create(C,'At night');await mark(C,late);assert.equal((await read(C)).target,null);
 await db.exec('reset role');assert.equal(await val("select has_function_privilege('authenticated','lifequest_private.quick_completion_target(uuid,date,text,timestamptz)','execute')"),false);
 console.log('D5 quick checkmarks PASS: real reviewed creations, distinct first marks, current owner/day, quiet, stale/undo/recheck, same daily reservation as timed, independent owner, no reward change.');
}finally{await db.close()}
