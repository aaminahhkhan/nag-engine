import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000671',B='00000000-0000-4000-8000-000000000672';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled'");
 await db.query("update profiles set timezone='Asia/Karachi' where user_id in ($1,$2)",[A,B]);
 const today=await val("select (now() at time zone 'Asia/Karachi')::date::text"),day=n=>val("select ($1::date+$2::integer)::text",[today,n]);
 const routine=async owner=>(await db.query("insert into tasks(user_id,title,kind,recurrence,routine_start_date) values($1,'Same name','routine','{\"days\":[1,3,5]}'::jsonb,$2) returning id,offline_revision",[owner,await day(-40)])).rows[0];
 const a=await routine(A),same=await routine(A),b=await routine(B);
 const occ=async(owner,id,offset,status)=>val("insert into task_occurrences(user_id,task_id,occurrence_date,status,xp_awarded,coins_awarded) values($1,$2,$3,$4,0,0) returning id",[owner,id,await day(offset),status]);
 const corrected=await occ(A,a.id,-4,'skipped');await occ(A,a.id,-6,'done');await occ(A,a.id,0,'pending');await occ(A,a.id,-25,'done');await occ(A,a.id,2,'pending');await occ(A,same.id,-1,'done');await occ(B,b.id,-2,'done');
 await db.query("insert into task_history_corrections(id,user_id,occurrence_id,task_id,source_day,review_day,review_zone,reviewed_title,original_status,reported_status,revision,created_at) values(gen_random_uuid(),$1,$2,$3,$4,$5,'Asia/Karachi','Same name','skipped','pending',1,now()),(gen_random_uuid(),$1,$2,$3,$4,$5,'Asia/Karachi','Same name','skipped','done',2,now())",[A,corrected,a.id,await day(-4),today]);
 const retired=await routine(A),retiredDay=await day(-12),retiredOccurrence=await occ(A,retired.id,-12,'done');
 await db.query("update tasks set schedule_time='19:00',duration_min=35,archived_at=now() where id=$1",[retired.id]);
 await db.query("update task_occurrences set planned_clock='08:00',scheduled_at=null,clock_override=false where id=$1",[retiredOccurrence]);
 await db.query("insert into task_history_corrections(id,user_id,occurrence_id,task_id,source_day,review_day,review_zone,reviewed_title,original_status,reported_status,revision,created_at) values(gen_random_uuid(),$1,$2,$3,$4,$5,'Asia/Karachi','Same name','done','pending',1,now()),(gen_random_uuid(),$1,$2,$3,$4,$5,'Asia/Karachi','Same name','done','skipped',2,now())",[A,retiredOccurrence,retired.id,retiredDay,today]);
 const state=()=>val("select jsonb_build_object('tasks',(select jsonb_agg(to_jsonb(t) order by id) from tasks t),'occ',(select jsonb_agg(to_jsonb(o) order by id) from task_occurrences o),'wallet',(select jsonb_agg(to_jsonb(u) order by user_id) from user_state u),'corrections',(select count(*) from task_history_corrections),'events',(select count(*) from events),'ledger',(select count(*) from coin_ledger),'closures',(select count(*) from day_closures))");
 const before=await state();
 const read=(owner,zone,date,task,window)=>val('select routine_history_snapshot($1,$2,$3::date,$4,$5,$6)',[owner,zone,date,task.id,task.offline_revision,window]);
 await actor(A);const seven=await read(A,'Asia/Karachi',today,a,7);assert.equal(seven.days.length,7);assert.equal(seven.task_id,a.id);
 assert.equal(seven.days.filter(d=>d.status==='done').length,1);assert.equal(seven.days.filter(d=>d.status===null).length,4);
 assert.equal(seven.days[2].occurrence_id,corrected);assert.equal(seven.days[2].corrected_status,'done');assert.equal(seven.days[2].status,'skipped');
 assert.equal(seven.days.at(-1).status,'pending');assert.equal(seven.days.at(-1).corrected_status,null);
 const month=await read(A,'Asia/Karachi',today,a,30);assert.equal(month.days.length,30);assert.equal(month.days.filter(d=>d.status==='done').length,2);
 assert.equal((await read(A,'Asia/Karachi',today,same,7)).days.filter(d=>d.status==='done').length,1);
 await assert.rejects(read(A,'Asia/Karachi',today,b,7),/routine_changed/);await assert.rejects(read(B,'Asia/Karachi',today,b,7),/account_changed/);
 await assert.rejects(read(A,'UTC',today,a,7),/calendar_changed/);await assert.rejects(read(A,'Asia/Karachi',await day(-1),a,7),/calendar_changed/);
 await assert.rejects(read(A,'Asia/Karachi',today,a,31),/invalid_routine_history/);
 await assert.rejects(read(A,'Asia/Karachi',today,{...a,offline_revision:same.offline_revision},7),/routine_changed/);
 // The exact routine record reads only existing owner/ID rows, selected
 // occurrence clock and latest correction. Current series clock is not used
 // to infer an archived occurrence's lost time or original outcome.
 const exactTask=(owner,id)=>db.query("select id,user_id,title,kind,archived_at,effort,important,duration_min,schedule_time::text from tasks where user_id=$1 and id=any($2::uuid[])",[owner,[id]]).then(v=>v.rows);
 const exactOccurrence=(owner,id)=>db.query("select id,user_id,task_id,occurrence_date::text,status,scheduled_at,planned_clock::text,clock_override from task_occurrences where user_id=$1 and id=any($2::uuid[])",[owner,[id]]).then(v=>v.rows);
 const exactCorrection=(owner,id)=>db.query("select user_id,occurrence_id,task_id,source_day::text,original_status,reported_status,revision from task_history_corrections where user_id=$1 and occurrence_id=$2 order by revision desc limit 1",[owner,id]).then(v=>v.rows);
 assert.deepEqual(await exactCorrection(A,corrected),[{user_id:A,occurrence_id:corrected,task_id:a.id,source_day:await day(-4),original_status:'skipped',reported_status:'done',revision:2}]);
 assert.equal((await exactOccurrence(A,corrected))[0].status,'skipped');assert.equal((await exactOccurrence(A,corrected))[0].task_id,a.id);
 assert.equal((await exactTask(A,same.id))[0].id,same.id);assert.notEqual(same.id,a.id);
 const oldTask=(await exactTask(A,retired.id))[0],oldOccurrence=(await exactOccurrence(A,retiredOccurrence))[0];
 assert(oldTask.archived_at);assert.equal(oldTask.kind,'routine');assert.equal(oldTask.schedule_time,'19:00:00');assert.equal(oldOccurrence.planned_clock,'08:00:00');assert.equal(oldOccurrence.scheduled_at,null);assert.equal(oldOccurrence.occurrence_date,retiredDay);assert.equal(oldOccurrence.status,'done');assert.equal((await exactCorrection(A,retiredOccurrence))[0].reported_status,'skipped');
 const stoppedTasks=owner=>db.query("select id,user_id,archived_at,offline_revision from tasks where user_id=$1 and kind='routine' and archived_at is not null limit 501",[owner]).then(v=>v.rows);
 const stoppedOccurrences=(owner,task)=>db.query("select id,user_id,task_id,occurrence_date::text,status from task_occurrences where user_id=$1 and task_id=$2 and occurrence_date >= ($3::date-13) and occurrence_date <= $3::date order by occurrence_date limit 15",[owner,task,today]).then(v=>v.rows);
 const stoppedCorrections=(owner,task)=>db.query("select user_id,occurrence_id,task_id,source_day::text,original_status,reported_status,revision from task_history_corrections where user_id=$1 and task_id=$2 and source_day >= ($3::date-13) and source_day <= $3::date order by revision desc limit 501",[owner,task,today]).then(v=>v.rows);
 assert.deepEqual((await stoppedTasks(A)).map(r=>r.id),[retired.id]);
 assert.equal((await stoppedOccurrences(A,retired.id))[0].status,'done');
 assert.deepEqual((await stoppedCorrections(A,retired.id)).map(r=>[r.revision,r.reported_status]),[[2,'skipped'],[1,'pending']]);
 await actor(B);assert.deepEqual(await stoppedTasks(A),[]);assert.deepEqual(await stoppedOccurrences(A,retired.id),[]);assert.deepEqual(await stoppedCorrections(A,retired.id),[]);assert.equal((await read(B,'Asia/Karachi',today,b,7)).days.filter(d=>d.status==='done').length,1);
 for(const owner of [A,B]){assert.deepEqual(await exactTask(owner,retired.id),[]);assert.deepEqual(await exactOccurrence(owner,retiredOccurrence),[]);assert.deepEqual(await exactCorrection(owner,corrected),[]);}
 await db.exec('reset role');assert.deepEqual(await state(),before);
 await db.exec('set role anon');await assert.rejects(read(A,'Asia/Karachi',today,a,7),/permission denied/);await assert.rejects(exactTask(A,retired.id),/permission denied/);await assert.rejects(exactOccurrence(A,retiredOccurrence),/permission denied/);await assert.rejects(exactCorrection(A,corrected),/permission denied/);
 await assert.rejects(stoppedTasks(A),/permission denied/);await assert.rejects(stoppedOccurrences(A,retired.id),/permission denied/);await assert.rejects(stoppedCorrections(A,retired.id),/permission denied/);
 console.log('Routine history PASS: stopped archive bounded history, exact direct occurrence/archived clock/latest correction RLS, same-title exact identity, 7/30 complete dates, missing distinct, original correction, future exclusion, owner/zone/revision/anonymous refusal and unchanged state.');
}finally{await db.close();}
