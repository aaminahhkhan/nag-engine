import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000921',B='00000000-0000-4000-8000-000000000922',today='2026-12-24',zone='UTC';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const uuid=()=>crypto.randomUUID(),date=n=>new Date(Date.parse(today+'T00:00Z')+n*86400000).toISOString().slice(0,10);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);for(const f of(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'repeat-a@example.invalid'),($2,'repeat-b@example.invalid')",[A,B]);await db.exec("update profiles set timezone='UTC';update config set value='true'::jsonb where key='dev_tools_enabled'");
 const offset=Math.round((Date.parse(today+'T12:00Z')-Date.now())/60000);await db.query("update config set value=to_jsonb($1::integer) where key='dev_clock_offset_minutes'",[offset]);
 const task=async(title,kind='one_off',days=[1,2,3,4,5,6,7],owner=A)=>({id:await val("insert into tasks(user_id,title,kind,effort,important,created_at,recurrence,routine_start_date) values($1,$2,$3,1,false,$4,$5::jsonb,$6) returning id",[owner,title,kind,date(-40)+'T00:00Z',kind==='routine'?JSON.stringify({days}):null,kind==='routine'?date(-40):null]),title,kind,owner});
 const occ=async(t,n,status='done',when=date(n)+'T09:00Z')=>val("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values($1,$2,$3,$4,$5) returning id",[t.owner,t.id,date(n),status,when]);
 const closure=async(n,total,done,owner=A)=>db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day,created_at) values($1,$2,$3,$4,$5,$6)",[owner,date(n),total,done,done===total&&total>0,date(n+1)+'T12:00Z']);
 const promise=async(params,starts=date(-40)+'T00:00Z',owner=A,ends=null)=>val("insert into promises(user_id,text,check_type,params,starts_at,status,ends_at) values($1,'Repeat promise','task_linked',$2::jsonb,$3,'active',$4) returning id",[owner,JSON.stringify(params),starts,ends]);
 const all=await promise({task_goal:'all'}),count=await promise({task_goal:'count',min_tasks:2});
 const repeat=await task('Daily reading','routine');
 const bound={task_id:repeat.id,task_title:repeat.title,task_kind:'routine'};
 const selected=await promise({task_goal:'selected',...bound});
 const deadline=await promise({task_goal:'deadline',...bound,deadline_clock:'10:00',deadline_zone:'UTC'});
 const weeklyTask=await task('Weekly study','routine',[1,3,5]);
 const weekly=await promise({task_goal:'weekly',task_id:weeklyTask.id,task_title:weeklyTask.title,task_kind:'routine',week_days:[1,3,5],min_tasks:2,start_day:date(-17),week_zone:'UTC'});
 const pBefore=await promise({task_goal:'all'},date(-10)+'T12:00Z'),pEnd=await promise({task_goal:'all'},date(-40)+'T00:00Z',A,date(-2)+'T10:00Z');
 const one=await task('Do once'),oneOffPromise=await promise({task_goal:'selected',task_id:one.id,task_title:one.title,task_kind:'one_off'});
 const one2=await task('Another completed'),pending=await task('Pending separate'),one3=await task('Extra done'),before=await task('Before creation'),unknown=await task('Unverified time');
 await occ(one,-2);await occ(one2,-2);await closure(-2,2,2);
 await occ(one3,-3);await occ(repeat,-3);await occ(pending,-3,'pending',null);await closure(-3,3,2);
 const oldSelected=await occ(repeat,-4);await closure(-4,1,1);
 await occ(repeat,-5);await closure(-5,1,1);
 await occ(repeat,-6,'done',date(-6)+'T12:00Z');await closure(-6,1,1);
 const corrected=await occ(repeat,-7);await closure(-7,1,1);
 await db.query("insert into task_history_corrections(id,user_id,occurrence_id,task_id,source_day,review_day,review_zone,reviewed_title,original_status,reported_status,revision,created_at) values($1,$2,$3,$4,$5,$6,'UTC',$7,'done','pending',1,public._now())",[uuid(),A,corrected,repeat.id,date(-7),today,repeat.title]);
 await occ(repeat,-8); // no closed proof
 await occ(repeat,-9);await closure(-9,2,1); // closure mismatch
 await occ(before,-10);await closure(-10,1,1);
 await occ(unknown,-12,'done',null);await closure(-12,1,1);
 // Mon 7, Wed 9, Fri 11: two positive, third pending; Sunday 13 closed.
 await occ(weeklyTask,-17);await closure(-17,1,1);
 await occ(weeklyTask,-15);await closure(-15,1,1);
 await occ(weeklyTask,-13,'pending',null);await closure(-13,1,0);
 await closure(-11,0,0);
 // Recent latest Sunday stays on ordinary weekly evaluation.
 const foreign=await task('Foreign','one_off',[],B);await occ(foreign,-2);await closure(-2,1,1,B);
 const foreignP=await promise({task_goal:'all'},date(-40)+'T00:00Z',B);
 const read=(p,n,owner=A,z=zone,now=today)=>val('select review_missed_repeating_promise($1,$2,$3,$4,$5)',[owner,z,now,p,date(n)]);
 const list=(p,owner=A,z=zone,now=today)=>val('select list_missed_repeating_promise_dates($1,$2,$3,$4)',[owner,z,now,p]);
 const save=(p,id,evidence,owner=A,z=zone,now=today)=>val('select confirm_missed_repeating_promise($1,$2,$3,$4,$5,$6::jsonb)',[owner,z,now,p,id,JSON.stringify(evidence)]);
 const state=await val('select to_jsonb(s) from user_state s where user_id=$1',[A]);
 const ledger=await val('select count(*)::int from trust_ledger where user_id=$1',[A]);
 const tasks=await val('select count(*)::int from task_occurrences where user_id=$1',[A]);
 await actor(A);
 const both=(await read(all,-2)).candidate;
 assert.equal(both.rule,'all');assert.equal(both.target,2);assert.equal(both.completed,2);assert.equal(both.closures[0].total,2);
 assert.equal((await read(all,-3)).candidate,null);assert.equal((await read(count,-3)).candidate.completed,2);
 assert.equal((await read(selected,-4)).candidate.completions[0].occurrence_id,oldSelected);
 assert.equal((await read(deadline,-5)).candidate.rule,'deadline');
 for(const n of [-6,-7,-8,-9,-1,-31])assert.equal((await read(deadline,n)).candidate,null,n+' should be refused');
 assert.equal((await read(pBefore,-10)).candidate,null);assert.equal((await read(pEnd,-2)).candidate,null);
 assert.equal((await read(all,-12)).candidate,null);assert.equal((await read(oneOffPromise,-2)).candidate,null);
 const w=(await read(weekly,-11)).candidate;assert.equal(w.rule,'weekly');assert.equal(w.source_start,date(-17));assert.deepEqual(w.closures.map(c=>c.day),[-17,-15,-13].map(date));assert.equal(w.completed,2);assert.equal((await read(weekly,-4)).candidate,null);
 assert.ok((await list(all)).dates.some(x=>x.source_day===date(-2)));assert.ok((await list(weekly)).dates.some(x=>x.source_day===date(-11)));
 await assert.rejects(read(foreignP,-2),/promise_not_found/);await assert.rejects(list(all,B),/account_changed/);
 const wrong=await save(all,uuid(),{...both,target:3});assert.equal(wrong.outcome,'changed');
 assert.equal(await val('select count(*)::int from promise_results'),0);
 const id=uuid(),receipt=await save(all,id,both);assert.equal(receipt.outcome,'saved');assert.equal(receipt.result.result,'kept');assert.equal(receipt.result.trust_delta,0);assert.deepEqual(receipt.result.recovery_evidence,both);
 assert.deepEqual(await save(all,id,both),receipt);assert.equal(await val('select status from promises where id=$1',[all]),'active');
 assert.equal((await read(count,-2)).candidate,null,'same task-lane/date is occupied');
 assert.equal((await save(all,uuid(),both)).outcome,'changed');
 await assert.rejects(save(all,id,{...both,target:3}),/request_identity_changed/);
 const ce=(await read(count,-3)).candidate;assert.equal((await save(count,uuid(),ce)).outcome,'saved');assert.equal(await val('select status from promises where id=$1',[count]),'active');
 const we=(await read(weekly,-11)).candidate;assert.equal((await save(weekly,uuid(),we)).outcome,'saved');assert.equal(await val('select status from promises where id=$1',[weekly]),'active');
 // An exact prior selected routine candidate becomes stale when the series
 // weekday changes while keeping the same task and occurrence IDs.
 const old=(await read(selected,-4)).candidate;
 await db.exec('reset role');await db.query("update tasks set recurrence='{\"days\":[1,2,3,4,5]}'::jsonb where id=$1",[repeat.id]);await actor(A);
 assert.equal((await save(selected,uuid(),old)).outcome,'changed');
 await db.exec('reset role');await db.query("update profiles set timezone='Asia/Karachi' where user_id=$1",[A]);await actor(A);
 assert.deepEqual(await save(all,id,both),receipt,'exact reply survives changed profile calendar');
 await actor(B);assert.equal(await val('select count(*)::int from promise_results'),0);assert.equal((await save(all,uuid(),both,B)).outcome,'changed');
 await db.exec('reset role');assert.deepEqual(await val('select to_jsonb(s) from user_state s where user_id=$1',[A]),state);
 assert.equal(await val('select count(*)::int from trust_ledger where user_id=$1',[A]),ledger);
 assert.equal(await val('select count(*)::int from task_occurrences where user_id=$1',[A]),tasks);
 assert.equal(await val('select count(*)::int from promise_results where user_id=$1',[A]),3);
 await db.exec('set role anon');await assert.rejects(list(all),/permission denied/);
 console.log('Historical repeating promise PASS: exact daily all/count/selected/deadline and old week, closure reconciliation, no late/corrected/foreign or latest-week result, repeating contract remains active, exact retry/zero rewards.');
}finally{await db.close();}
