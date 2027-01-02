import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000201',B='00000000-0000-4000-8000-000000000202';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async(uid)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const draft={title:'Read notes',kind:'one_off',effort:2,important:true,duration:30,clock:null,days:null};
try {
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled';update profiles set onboarded_at=now(),timezone='UTC'");
 await actor(A);
 const today=await val("select (public._now() at time zone 'UTC')::date::text");
 const tomorrow=new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
 const weekday=await val("select extract(isodow from $1::date)::int",[tomorrow]);
 const save=(request,review=draft,owner=A,day=today,zone='UTC')=>val("select save_reviewed_task_creation($1,$2,$3::date,$4,$5::jsonb)",[owner,zone,day,request,review]);
 const wallet=await val("select jsonb_build_object('xp',xp_total,'coins',coins,'trust',trust) from user_state where user_id=auth.uid()");
 const first=await save(id(1));
 assert.equal(first.outcome,'saved');assert.ok(first.task_id&&first.occurrence_id);
 assert.deepEqual(await save(id(1)),first);
 await assert.rejects(save(id(1),{...draft,title:'Different'}),/request_identity_changed/);
 assert.equal((await save(id(2),draft,A,tomorrow)).outcome,'calendar_changed');
 assert.equal((await save(id(2),draft,A,today,'Asia/Karachi')).outcome,'calendar_changed');
 assert.equal((await save(id(3),{...draft,clock:'00:00'})).outcome,'clock_unavailable');
 for(const invalid of [{clock:'24:00'},{effort:0},{duration:1441},{kind:'routine',days:[1,1]},{kind:'routine',days:['1']},{days:[1]}])
   await assert.rejects(save(id(4),{...draft,...invalid}),/invalid_/);
 const routine={...draft,title:'Read every selected weekday',kind:'routine',clock:'10:15',days:[weekday]};
 const savedRoutine=await save(id(5),routine);
 assert.equal(savedRoutine.outcome,'saved');assert.equal(savedRoutine.occurrence_id,null);
 assert.deepEqual(await save(id(5),routine),savedRoutine);
 assert.equal(await val("select recurrence from tasks where id=$1",[savedRoutine.task_id]).then(r=>r.days[0]),weekday);
 await val("select ensure_occurrences($1::date)",[tomorrow]);
 const actual=(await db.query("select planned_clock::text,scheduled_at from task_occurrences where task_id=$1 and occurrence_date=$2::date",[savedRoutine.task_id,tomorrow])).rows[0];
 assert.equal(actual.planned_clock,'10:15:00');
 assert.equal(actual.scheduled_at.toISOString(),tomorrow+'T10:15:00.000Z');
 assert.deepEqual(await val("select jsonb_build_object('xp',xp_total,'coins',coins,'trust',trust) from user_state where user_id=auth.uid()"),wallet);
 assert.equal(await val("select count(*)::int from tasks where user_id=auth.uid()"),2);
 const time=await val("select case when ((public._now()+interval '10 minutes') at time zone 'UTC')::date=(public._now() at time zone 'UTC')::date then to_char((public._now()+interval '10 minutes') at time zone 'UTC','HH24:MI') end");
 if(time){
  const timed=await save(id(6),{...draft,title:'Timed one-off',clock:time});
  assert.equal(timed.outcome,'saved');
  const actual=(await db.query("select scheduled_at,planned_clock::text from task_occurrences where id=$1",[timed.occurrence_id])).rows[0];
  assert.equal(actual.planned_clock,time+':00');assert.equal(actual.scheduled_at.toISOString(),today+'T'+time+':00.000Z');
  assert.deepEqual(await save(id(6),{...draft,title:'Timed one-off',clock:time}),timed);
 }
 await assert.rejects(val("select count(*) from reviewed_task_creation_receipts"),/permission denied/);
 await actor(B);
 await assert.rejects(save(id(1)),/account_changed/);
 const other=await save(id(1),draft,B);
 assert.notEqual(other.task_id,first.task_id);
 await db.exec("reset role");await db.query("update profiles set timezone='Asia/Karachi' where user_id=$1",[A]);await actor(A);
 assert.deepEqual(await save(id(1)),first);
 assert.equal((await save(id(7))).outcome,'calendar_changed');
 await db.exec('reset role');await db.query("update profiles set timezone='UTC' where user_id=$1",[A]);await actor(A);
 const future={...draft,title:'Tomorrow at 09:30',clock:'09:30',target_day:tomorrow};
 const futureResult=await save(id(8),future);
 assert.equal(futureResult.outcome,'saved');assert.deepEqual(await save(id(8),future),futureResult);
 const futureRow=(await db.query("select occurrence_date::text,scheduled_at,planned_clock::text from task_occurrences where id=$1",[futureResult.occurrence_id])).rows[0];
 assert.equal(futureRow.occurrence_date,tomorrow);assert.equal(futureRow.scheduled_at.toISOString(),tomorrow+'T09:30:00.000Z');assert.equal(futureRow.planned_clock,'09:30:00');
 await assert.rejects(save(id(8),{...future,target_day:today}),/request_identity_changed/);
 assert.equal((await save(id(9),{...future,target_day:'2099-01-01'})).outcome,'date_unavailable');
 const futureRoutine={...future,title:'Tomorrow routine',kind:'routine',days:[1,2,3,4,5,6,7]};
 const futureRoutineResult=await save(id(9),futureRoutine);
 assert.equal(futureRoutineResult.outcome,'saved');assert.deepEqual(await save(id(9),futureRoutine),futureRoutineResult);
 assert.equal(await val("select routine_start_date::text from tasks where id=$1",[futureRoutineResult.task_id]),tomorrow);
 await val("select ensure_occurrences($1::date)",[today]);
 assert.equal(await val("select count(*)::int from task_occurrences where task_id=$1 and occurrence_date=$2::date",[futureRoutineResult.task_id,today]),0);
 await val("select ensure_occurrences($1::date)",[tomorrow]);
 assert.equal(await val("select scheduled_at from task_occurrences where task_id=$1 and occurrence_date=$2::date",[futureRoutineResult.task_id,tomorrow]).then(v=>v.toISOString()),tomorrow+'T09:30:00.000Z');
 // Natural practice uses the existing ordinary untimed routine authority.
 const practice={title:'Practice Kotlin',kind:'routine',effort:2,important:false,duration:20,clock:null,days:[weekday],target_day:tomorrow};
 const practiceSaved=await save(id(81),practice);
 assert.equal(practiceSaved.outcome,'saved');assert.equal(practiceSaved.occurrence_id,null);assert.deepEqual(await save(id(81),practice),practiceSaved);
 await assert.rejects(save(id(81),{...practice,duration:25}),/request_identity_changed/);
 assert.deepEqual((await db.query("select routine_start_date::text,recurrence,duration_min,schedule_time from tasks where id=$1",[practiceSaved.task_id])).rows[0],{routine_start_date:tomorrow,recurrence:{days:[weekday]},duration_min:20,schedule_time:null});
 assert.equal(await val("select count(*)::int from task_occurrences where task_id=$1",[practiceSaved.task_id]),0);
 await val("select ensure_occurrences($1::date)",[today]);
 assert.equal(await val("select count(*)::int from task_occurrences where task_id=$1",[practiceSaved.task_id]),0);
 await val("select ensure_occurrences($1::date)",[tomorrow]);
 assert.deepEqual((await db.query("select occurrence_date::text,status,scheduled_at,planned_clock,xp_awarded,coins_awarded from task_occurrences where task_id=$1",[practiceSaved.task_id])).rows,[{occurrence_date:tomorrow,status:'pending',scheduled_at:null,planned_clock:null,xp_awarded:0,coins_awarded:0}]);
 await actor(B);await assert.rejects(save(id(81),practice),/account_changed/);assert.equal(await val("select count(*)::int from tasks where id=$1",[practiceSaved.task_id]),0);await actor(A);
 assert.deepEqual(await val("select jsonb_build_object('xp',xp_total,'coins',coins,'trust',trust) from user_state where user_id=auth.uid()"),wallet);
 console.log('PASS explicit future untimed practice, exact receipt, pending selected weekday and owner isolation');
 assert.deepEqual(await save(id(1)),first);
 // Explicit timed manual creation: the first attempt records a non-mutating
 // conflict receipt; a new acknowledged request may keep that exact time.
 const same={...draft,title:'Overlap review',clock:'09:45',duration:15,target_day:tomorrow,conflict_policy:'check'};
 const refused=await save(id(14),same);assert.equal(refused.outcome,'conflict');assert.deepEqual(await save(id(14),same),refused);
 const status=await val("select reviewed_task_creation_status($1,$2)",[A,id(14)]);assert.deepEqual(status,refused);
 const allowed=await save(id(15),{...same,conflict_policy:'allow'});assert.equal(allowed.outcome,'saved');
 assert.deepEqual(await save(id(15),{...same,conflict_policy:'allow'}),allowed);
 const cancel=await val("select cancel_reviewed_task_creation($1,'UTC',$2::date,$3,$4::jsonb)",[A,today,id(16),same]);
 assert.equal(cancel.outcome,'cancelled');assert.deepEqual(await save(id(16),same),cancel);
 const startDay=new Date(Date.parse(today+'T00:00Z')+4*86400000).toISOString().slice(0,10),nextDay=new Date(Date.parse(startDay+'T00:00Z')+86400000).toISOString().slice(0,10);
 const d1=await val("select extract(isodow from $1::date)::int",[startDay]),d2=await val("select extract(isodow from $1::date)::int",[nextDay]);
 await val("select task_id from create_task('Fixed second day','one_off',2::smallint,false,'12:05'::time,30,null,$1::date)",[nextDay]);
 const repeat={...draft,title:'First-week review',kind:'routine',days:[d1,d2],clock:'12:00',duration:30,target_day:startDay,conflict_policy:'check'};
 assert.equal((await save(id(17),repeat)).outcome,'conflict');
 await val("select task_id from create_task('Next midnight fixed','one_off',2::smallint,false,'00:05'::time,20,null,$1::date)",[nextDay]);
 const overnight={...draft,title:'Manual late task',clock:'23:50',duration:30,target_day:startDay,conflict_policy:'check'};
 assert.equal((await save(id(18),overnight)).outcome,'conflict');

 // Later fixed and virtual routine conflicts outside the first active
 // week must enter the same explicit exact override review.
 const shift=(date,n)=>new Date(Date.parse(date+'T00:00Z')+n*86400000).toISOString().slice(0,10);
 const late=shift(startDay,28),laterStart=shift(startDay,70);
 await val("select task_id from create_task('Fixed four weeks later','one_off',2::smallint,false,'16:10'::time,25,null,$1::date)",[late]);
 const year={...repeat,title:'Later fixed conflict',days:[d1],clock:'16:00',duration:30};
 const originalCount=await val("select count(*)::int from tasks");
 const yearConflict=await save(id(20),year);assert.equal(yearConflict.outcome,'conflict');
 assert.deepEqual(await save(id(20),year),yearConflict);assert.equal(await val("select count(*)::int from tasks"),originalCount);
 const yearOverride=await save(id(21),{...year,conflict_policy:'allow'});assert.equal(yearOverride.outcome,'saved');
 const virtual=await save(id(22),{...repeat,title:'Starts ten weeks later',days:[d1],clock:'17:00',duration:30,target_day:laterStart,conflict_policy:'allow'});
 assert.equal(virtual.outcome,'saved');
 assert.equal(await val("select count(*)::int from task_occurrences where task_id=$1",[virtual.task_id]),0);
 const againstVirtual={...repeat,title:'Later virtual conflict',days:[d1],clock:'16:55',duration:20};
 assert.equal((await save(id(23),againstVirtual)).outcome,'conflict');
 const edge=shift(tomorrow,364);
 await val("select task_id from create_task('One year boundary','one_off',2::smallint,false,'21:05'::time,15,null,$1::date)",[edge]);
 const edgeReview={...repeat,title:'Boundary routine',days:[weekday],clock:'21:00',duration:20,target_day:tomorrow};
 assert.equal((await save(id(25),edgeReview)).outcome,'conflict');
 const started=performance.now();
 const noOverlap=await save(id(24),{...repeat,title:'No collision year review',days:[1,2,3,4,5,6,7],clock:'20:15',duration:20});
 assert.equal(noOverlap.outcome,'saved');console.log('365-day no-conflict review elapsed ms:',Math.round(performance.now()-started));
 // Isolated dev clock only: exercise the actual canonical missing and
 // repeated IANA wall-clock paths, not a guessed local-client equivalent.
 await db.exec('reset role');await db.query("update profiles set timezone='America/New_York' where user_id=$1",[B]);
 for(const [target,date,unavailable] of [['2027-03-14T05:30:00Z','2027-03-14','02:15'],['2027-11-07T04:30:00Z','2027-11-07','01:15']]){
  await db.exec('reset role');
  await db.query("update config set value=to_jsonb(round(extract(epoch from ($1::timestamptz-clock_timestamp()))/60)::integer) where key='dev_clock_offset_minutes'",[target]);
  await db.exec("update config set value='true'::jsonb where key='dev_tools_enabled'");
  await actor(B);
  assert.equal((await save(id(10),{...draft,clock:unavailable},B,date,'America/New_York')).outcome,'clock_unavailable');
  assert.equal((await save(id(11),{...draft,kind:'routine',clock:unavailable,days:[7]},B,date,'America/New_York')).outcome,'clock_unavailable');
  const timed=await save(id(date==='2027-03-14'?12:13),{...draft,clock:'03:30'},B,date,'America/New_York');
  assert.equal(timed.outcome,'saved');
  const actual=await val("select scheduled_at from task_occurrences where id=$1",[timed.occurrence_id]);
  assert.equal(actual.toISOString(),date+'T08:30:00.000Z'.replace('08:30',date==='2027-03-14'?'07:30':'08:30'));
 }
 // The efficient internal exact wall-clock calculation must agree with
 // the canonical clock helper on gaps, repeated hours, fractional shifts.
 await db.exec('reset role');
 for(const [day,clock,zone] of [['2027-03-14','02:15','America/New_York'],['2027-11-07','01:15','America/New_York'],['2027-04-04','01:45','Australia/Lord_Howe'],['2027-03-14','02:15','Asia/Karachi']]){
  const pair=(await db.query("select lifequest_private.task_wall_instant($1::date,$2::time,$3) as a,lifequest_private.creation_wall_instant_known_zone($1::date,$2::time,$3) as b",[day,clock,zone])).rows[0];
  assert.deepEqual(pair.a,pair.b);
 }
 await db.query("update config set value=to_jsonb(round(extract(epoch from ('2027-02-28T05:30:00Z'::timestamptz-clock_timestamp()))/60)::integer) where key='dev_clock_offset_minutes'");
 await actor(B);
 const laterGap={...draft,title:'Future DST gap is reviewed later',kind:'routine',days:[7],clock:'02:15',duration:20,conflict_policy:'check'};
 assert.equal((await save(id(26),laterGap,B,'2027-02-28','America/New_York')).outcome,'saved');
 console.log('PASS server exact task creation, routine clocks, owner/calendar, lost response, DST, no duplicate or reward');
} finally {await db.close();}
