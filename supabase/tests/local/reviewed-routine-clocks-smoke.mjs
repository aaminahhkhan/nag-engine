import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000201',B='00000000-0000-4000-8000-000000000202';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async(uid)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const shift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const days=[1,2,3,4,5,6,7];
const create=async(title,clock,kind='routine',day=null)=>(await db.query("select * from create_task($1,$2,1::smallint,false,$3::time,20,$4::jsonb,$5::date)",[title,kind,clock,kind==='routine'?{days}:null,day])).rows[0];
const occurrence=async(task,day)=>(await db.query("select id,scheduled_at,planned_clock::text,clock_override,status,xp_awarded,coins_awarded from task_occurrences where task_id=$1 and occurrence_date=$2",[task,day])).rows[0];
const expected=(title,clock)=>({title,effort:1,important:false,duration_min:20,days,clock});
const edit=async(id,old,day,clock,newDays=days,zone='UTC')=>val("select edit_reviewed_routine_clock($1,$2::jsonb,$3,$4::date,$5,1::smallint,false,20,$6::jsonb,$7::time)",[id,old,zone,day,old.title,newDays,clock]);
const repair=async(row,day,clock,blocks=[],expectedClock=row.planned_clock,zone='UTC')=>val("select repair_routine_occurrence_clock($1,$2::time,20,$3::date,$4,$5::time,$6::jsonb)",[row.id,expectedClock,day,zone,clock,blocks]);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled';update profiles set onboarded_at=now()");
 await actor(A);
 const today=await val("select (public._now() at time zone 'UTC')::date::text");
 const tomorrow=shift(today,1),next=shift(today,2),later=shift(today,3);
 const routine=(await create('Daily reading','09:00')).task_id;
 for(const day of [today,tomorrow,next,later])await val("select ensure_occurrences($1)",[day]);
 const t0=await occurrence(routine,today),t1=await occurrence(routine,tomorrow),t2=await occurrence(routine,next);
 assert.equal(t0.planned_clock,'09:00:00');
 // Simulate a previously identified missing-clock instance without pretending
 // the device's actual current date is a DST transition.
 await db.exec('reset role');await db.query("update task_occurrences set scheduled_at=null where id=$1",[t1.id]);await actor(A);
 const unresolved=await occurrence(routine,tomorrow);
 assert.equal(unresolved.scheduled_at,null);
 assert.equal((await repair(unresolved,tomorrow,'12:30',[],'10:00')).outcome,'stale');
 assert.equal((await repair(unresolved,tomorrow,'12:30',[],unresolved.planned_clock,'Asia/Karachi')).outcome,'stale');
 // A second fixed appointment and a device-local block both prevent repair.
 const conflict=await create('Fixed meeting','12:30','one_off',tomorrow);
 assert.equal((await repair(unresolved,tomorrow,'12:30')).outcome,'conflict');
 await val("select delete_task($1,gen_random_uuid())",[conflict.task_id]);
 assert.equal((await repair(unresolved,tomorrow,'12:30',[{starts_at:tomorrow+'T12:35:00Z',ends_at:tomorrow+'T13:00:00Z'}])).outcome,'study_conflict');
 assert.equal((await repair(unresolved,tomorrow,'12:30')).outcome,'moved');
 const repaired=await occurrence(routine,tomorrow);
 assert.equal(repaired.id,t1.id);assert.equal(repaired.planned_clock,'12:30:00');assert.equal(repaired.clock_override,true);
 assert.equal(await val("select schedule_time::text from tasks where id=$1",[routine]),'09:00:00');
 assert.equal((await repair(repaired,tomorrow,'13:00')).outcome,'stale');
 // Actual earned completion stays exactly as recorded.
 await val("select complete_occurrence($1,gen_random_uuid())",[t0.id]);
 const settled=await occurrence(routine,today);
 const wallet=await val("select jsonb_build_object('xp',xp_total,'coins',coins) from user_state where user_id=auth.uid()");
 assert.equal(await edit(routine,expected('Daily reading','09:00'),today,'14:00'), 'saved');
 assert.equal(await val("select schedule_time::text from tasks where id=$1",[routine]),'14:00:00');
 assert.deepEqual(await occurrence(routine,today),settled);
 assert.deepEqual(await occurrence(routine,tomorrow),repaired);
 const t2new=await occurrence(routine,next);assert.equal(t2new.id,t2.id);assert.equal(t2new.planned_clock,'14:00:00');assert.equal(t2new.scheduled_at.toISOString(),next+'T14:00:00.000Z');
 assert.deepEqual(await val("select jsonb_build_object('xp',xp_total,'coins',coins) from user_state where user_id=auth.uid()"),wallet);
 assert.equal(await edit(routine,expected('Daily reading','09:00'),today,'15:00'),'stale');
 assert.equal(await edit(routine,expected('Daily reading','14:00'),tomorrow,'15:00'),'stale');
 assert.equal(await edit(routine,expected('Daily reading','14:00'),today,'15:00',days,'Asia/Karachi'),'stale');
 // An originally untimed day's entry remains untimed after a future clock edit.
 const untimed=(await create('Untimed habit',null)).task_id;
 assert.equal(await edit(untimed,expected('Untimed habit',null),today,'16:00'),'saved');
 let todayUntimed=await occurrence(untimed,today);
 assert.equal(todayUntimed.planned_clock,null);assert.equal(todayUntimed.scheduled_at,null);
 await val("select ensure_occurrences($1)",[tomorrow]);
 assert.equal((await occurrence(untimed,tomorrow)).planned_clock,'16:00:00');
 // Timezone preview identifies the saved repaired row as an individual fixed
 // entry rather than silently projecting the new series clock on that date.
 const preview=await val("select review_profile_timezone('Asia/Karachi')");
 const row=preview.pending.find(o=>o.id===repaired.id);
 assert.equal(row.routineOverride,true);assert.equal(row.plannedClock,'12:30:00');
 await actor(B);assert.equal(await edit(routine,expected('Daily reading','14:00'),today,'15:00'),'stale');
 assert.equal((await repair(unresolved,tomorrow,'15:00')).outcome,'unavailable');
 await actor(A);
 const source=async id=>val("select jsonb_build_object('id',id,'revision',offline_revision,'start',routine_start_date,'title',title,'effort',effort,'important',important,'duration',duration_min,'clock',schedule_time::text,'days',recurrence->'days') from tasks where id=$1",[id]);
 const src=await source(routine);
 const plan={series:src,title:'Daily reading revised',kind:'routine',effort:2,important:true,duration:20,clock:'17:10',days};
 const req=await val('select gen_random_uuid()');
 const save=(request,review)=>val("select save_reviewed_task_creation($1,'UTC',$2::date,$3,$4::jsonb)",[A,today,request,review]);
 const cancel=(request,review)=>val("select cancel_reviewed_task_creation($1,'UTC',$2::date,$3,$4::jsonb)",[A,today,request,review]);
 const receipt=await save(req,plan);assert.equal(receipt.outcome,'saved');assert.equal(receipt.task_id,routine);
 assert.deepEqual(await save(req,plan),receipt);assert.deepEqual(await cancel(req,plan),receipt);
 assert.deepEqual(await val("select reviewed_task_creation_status($1,$2)",[A,req]),receipt);
 assert.equal(await val("select count(*)::int from events where client_event_id=$1 and type='task_edited'",[req]),1);
 assert.deepEqual(await occurrence(routine,today),settled);
 assert.deepEqual(await occurrence(routine,tomorrow),repaired);
 assert.equal((await source(routine)).clock,'17:10:00');
 assert.equal((await save(await val('select gen_random_uuid()'),plan)).outcome,'series_changed');
 const current=await source(routine),newPlan={...plan,series:current,clock:'18:15'};
 const closed=await val('select gen_random_uuid()');assert.equal((await cancel(closed,newPlan)).outcome,'cancelled');
 assert.equal((await save(closed,newPlan)).outcome,'cancelled');assert.deepEqual(await source(routine),current);
 // ABA metadata: a change and return to the same title invalidates old revision.
 await db.exec('reset role');await db.query("update tasks set title='temporary' where id=$1",[routine]);await db.query("update tasks set title=$2 where id=$1",[routine,current.title]);await actor(A);
 assert.equal((await save(await val('select gen_random_uuid()'),newPlan)).outcome,'series_changed');
 await actor(B);await assert.rejects(save(req,plan),/account_changed/);await actor(A);
 // One-year changed series projections: do not fabricate a conflict against
 // the routine itself, unchanged individual override, or settled occurrence.
 const year=(await create('Year routine','06:30')).task_id;
 const day30=shift(today,30),day40=shift(today,40),day70=shift(today,70),boundary=shift(today,365);
 const prior=await source(year);
 const editPlan={series:prior,title:prior.title,kind:'routine',effort:prior.effort,important:prior.important,duration:20,clock:'08:20',days};
 const projection=async review=>val("select review_routine_edit_projection($1,'UTC',$2::date,$3::jsonb)",[A,today,review]);
 await val("select ensure_occurrences($1)",[day30]);
 const override=await occurrence(year,day30);
 await db.exec('reset role');await db.query("update task_occurrences set clock_override=true,planned_clock='05:00',scheduled_at=$2::timestamptz where id=$1",[override.id,day30+'T05:00:00Z']);await actor(A);
 const projected=await projection(editPlan);
 assert.equal(projected.outcome,'review');assert.match(projected.token,/^[0-9a-f]{32}$/);
 assert.equal(projected.rows.length,364);assert.ok(!projected.rows.some(x=>x.day===day30));assert.ok(projected.rows.some(x=>x.day===boundary));
 const same=await projection({...editPlan,clock:'06:30',title:'Metadata only'});assert.deepEqual(same.rows,[]);
 const changedLength=await projection({...editPlan,clock:'06:30',duration:35});assert.ok(changedLength.rows.some(x=>x.day===day30&&x.clock==='05:00:00'));assert.ok(changedLength.rows.some(x=>x.day===today&&x.clock==='06:30:00'));
 const onlyOverride=(await create('Overlap only old override date','08:20','one_off',day30)).task_id;
 const fixed=(await create('Saved appointment later','08:25','one_off',day40)).task_id;
 const check={...editPlan,projection_token:projected.token,conflict_policy:'check'};
 let key=await val('select gen_random_uuid()');
 const yearConflict=await save(key,check);assert.equal(yearConflict.outcome,'conflict');assert.equal(yearConflict.conflict_day,day40);
 assert.deepEqual(await save(key,check),yearConflict);assert.equal((await source(year)).clock,'06:30:00');
 await val('select delete_task($1,gen_random_uuid())',[fixed]);
 const futureRoutine=(await create('Future virtual appointment','08:25')).task_id;
 await db.exec('reset role');await db.query("update tasks set routine_start_date=$2 where id=$1",[futureRoutine,day70]);await actor(A);
 const conflictVirtual=await save(await val('select gen_random_uuid()'),check);assert.equal(conflictVirtual.outcome,'conflict');assert.equal(conflictVirtual.conflict_day,day70);
 await val('select delete_task($1,gen_random_uuid())',[futureRoutine]);
 // A changed individual occurrence invalidates the exact projection before
 // save; the future series itself has unchanged revision.
 await db.exec('reset role');await db.query("update task_occurrences set clock_override=false where id=$1",[override.id]);await actor(A);
 assert.equal((await save(await val('select gen_random_uuid()'),check)).outcome,'series_changed');
 const renewed=await projection(editPlan);
 assert.notEqual(renewed.token,projected.token);
 const confirm={...editPlan,projection_token:renewed.token,conflict_policy:'allow'};
 assert.equal((await save(await val('select gen_random_uuid()'),confirm)).outcome,'saved');
 assert.equal((await source(year)).clock,'08:20:00');
 assert.equal((await occurrence(year,day30)).planned_clock,'08:20:00');
 // Independent future-start timing and metadata-only edit never materialize today.
 const future=(await create('Far start','07:00')).task_id;
 await db.exec('reset role');await db.query("update tasks set routine_start_date=$2 where id=$1",[future,day70]);await actor(A);
 const fsource=await source(future),fplan={series:fsource,title:fsource.title,kind:'routine',effort:1,important:false,duration:20,clock:'09:20',days};
 const fp=await projection(fplan);assert.equal(fp.rows[0].day,day70);
 assert.equal((await save(await val('select gen_random_uuid()'),{...fplan,projection_token:fp.token,conflict_policy:'allow'})).outcome,'saved');
 assert.equal(await occurrence(future,today),undefined);
 await actor(B);await assert.rejects(projection(editPlan),/account_changed/);await actor(A);

 assert.deepEqual(await val("select jsonb_build_object('xp',xp_total,'coins',coins) from user_state where user_id=auth.uid()"),wallet);
 console.log('Reviewed routine clock PASS: actual full SQL, exact one-day repair and conflicts, preserved ids/settled rewards/today and repaired clock, future clocks updated, stale/zone/day/owner checks and impact review.');
}finally{await db.close();}
