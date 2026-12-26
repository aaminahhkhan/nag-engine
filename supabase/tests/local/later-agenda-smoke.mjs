import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000201',B='00000000-0000-4000-8000-000000000202';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async(uid)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const shift=(day,n)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled';update profiles set onboarded_at=now(),timezone='UTC'");
 await actor(A);
 const today=await val("select (public._now() at time zone 'UTC')::date::text"),start=shift(today,7),end=shift(today,36);
 const create=async(title,day,clock=null,kind='one_off')=>(await db.query("select * from create_task($1,$2,2::smallint,true,$3::time,25,$4::jsonb,$5::date)",[title,kind,clock,kind==='routine'?{days:[1,2,3,4,5,6,7]}:null,kind==='one_off'?day:null])).rows[0];
 for(let n=0;n<23;n++)await create('Later '+n,shift(start,n%3),n===0?'09:30':null);
 await create('This week',shift(today,6));await create('Far date',shift(today,365));
 const archived=await create('Archived',start);await val("select delete_task($1,gen_random_uuid())",[archived.task_id]);
 await create('Routine, not projected',start,'10:00','routine');
 await actor(B);await create('Foreign later',start);
 await actor(A);
 const read=(from=start,to=end,cursor=null,owner=A,day=today,zone='UTC')=>val("select later_agenda_snapshot($1,$2,$3::date,$4::date,$5::date,$6::date,$7)",[owner,zone,day,from,to,cursor?.day??null,cursor?.id??null]);
 const before=await val("select jsonb_build_object('tasks',(select count(*) from tasks where user_id=auth.uid()),'occurrences',(select count(*) from task_occurrences where user_id=auth.uid()),'xp',xp_total,'coins',coins,'trust',trust) from user_state where user_id=auth.uid()");
 const first=await read();assert.equal(first.rows.length,20);assert.equal(first.has_more,true);assert.equal(first.owner_id,A);
 const last=first.rows.at(-1),second=await read(start,end,last);assert.equal(second.rows.length,3);assert.equal(second.has_more,false);
 const joined=[...first.rows,...second.rows];assert.equal(new Set(joined.map(r=>r.id)).size,23);assert(joined.every(r=>r.title.startsWith('Later ')));
 const timed=joined.find(r=>r.title==='Later 0');assert.equal(timed.clock,'09:30');assert.equal(new Date(timed.at).toISOString(),start+'T09:30:00.000Z');assert.equal(timed.minutes,25);assert.equal(timed.important,true);
 const far=await read(shift(today,365),shift(today,365));assert.deepEqual(far.rows.map(r=>r.title),['Far date']);
 assert.equal((await read(shift(today,60),shift(today,89))).rows.length,0);
 await assert.rejects(read(shift(today,6),end),/calendar_changed/);
 await assert.rejects(read(start,shift(today,37)),/calendar_changed/);
 await assert.rejects(read(start,end,null,A,shift(today,1)),/calendar_changed/);
 await assert.rejects(read(start,end,null,A,today,'Asia/Karachi'),/calendar_changed/);
 await assert.rejects(read(start,end,{day:last.day,id:'00000000-0000-4000-8000-000000000999'}),/page_changed/);
 assert.deepEqual(await val("select jsonb_build_object('tasks',(select count(*) from tasks where user_id=auth.uid()),'occurrences',(select count(*) from task_occurrences where user_id=auth.uid()),'xp',xp_total,'coins',coins,'trust',trust) from user_state where user_id=auth.uid()"),before);
 await actor(B);await assert.rejects(read(),/account_changed/);assert.deepEqual((await read(start,end,null,B)).rows.map(r=>r.title),['Foreign later']);
 // Selected-date routine plans are separate read-only data. Seed exact
 // definitions, a moved clock on an actually saved entry, and legacy uncertainty.
 await actor(A);
 const routineIds=[];
 for(let n=0;n<23;n++)routineIds.push((await create('Future routine '+n,start,n===0?'08:00':null,'routine')).task_id);
 const afterStart=(await create('Not begun yet',start,null,'routine')).task_id;
 const wrongWeek=(await create('Different weekday',start,null,'routine')).task_id;
 const legacy=(await create('Unknown start',start,null,'routine')).task_id;
 const stop=(await create('Stopped routine',start,null,'routine')).task_id;
 await db.exec('reset role');
 await db.query("update tasks set routine_start_date=$2::date where id=any($1::uuid[])",[routineIds,start]);
 await db.query("update tasks set routine_start_date=$2::date where id=$1",[afterStart,shift(start,1)]);
 const otherWeek=(new Date(start+'T00:00:00Z').getUTCDay()+1)%7||7;
 await db.query("update tasks set routine_start_date=$2::date,recurrence=$3::jsonb where id=$1",[wrongWeek,start,{days:[otherWeek]}]);
 await db.query("update tasks set routine_start_date=null where id=$1",[legacy]);
 await db.query("update tasks set archived_at=now() where id=$1",[stop]);
 // The routine previously seeded as excluded from one-off readback is legacy
 // by explicit definition policy; make it a valid routine on its start date.
 await db.query("update tasks set routine_start_date=$1::date where title='Routine, not projected' and user_id=$2",[start,A]);
 await db.query("insert into task_occurrences(user_id,task_id,occurrence_date,planned_clock,scheduled_at,clock_override) values($1,$2,$3::date,'11:30',$4::timestamptz,true)",[A,routineIds[0],start,start+'T11:30:00Z']);
 await actor(B);const foreignRoutine=(await create('Foreign routine',start,'08:00','routine')).task_id;
 await db.exec('reset role');await db.query("update tasks set routine_start_date=$2::date where id=$1",[foreignRoutine,start]);await actor(A);
 const routineRead=(date=start,cursor=null,owner=A,profileDay=today,zone='UTC')=>val("select later_routine_day($1,$2,$3::date,$4::date,$5,$6)",[owner,zone,profileDay,date,cursor?.id??null,cursor?.fingerprint??null]);
 const counts=()=>val("select jsonb_build_object('occurrences',(select count(*) from task_occurrences where user_id=auth.uid()),'tasks',(select count(*) from tasks where user_id=auth.uid()),'xp',xp_total,'coins',coins,'trust',trust) from user_state where user_id=auth.uid()");
 const initial=await counts(),rp=await routineRead();
 assert.equal(rp.rows.length,20);assert.equal(rp.has_more,true);assert.equal(rp.unresolved,1);
 const cursor={id:rp.rows.at(-1).task_id,fingerprint:rp.fingerprint};
 const next=await routineRead(start,cursor),all=[...rp.rows,...next.rows];assert.equal(all.length,24);assert.equal(next.has_more,false);assert.equal(new Set(all.map(r=>r.task_id)).size,24);
 assert(!all.some(r=>['Not begun yet','Different weekday','Unknown start','Stopped routine','Foreign routine'].includes(r.title)));
 const exception=all.find(r=>r.task_id===routineIds[0]);assert.equal(exception.kind,'exception');assert.equal(exception.status,'pending');assert.equal(exception.clock,'11:30');assert.equal(new Date(exception.at).toISOString(),start+'T11:30:00.000Z');assert(exception.occurrence_id);
 assert(all.filter(r=>r.task_id!==routineIds[0]).every(r=>r.kind==='plan'&&r.status===null&&r.occurrence_id===null));
 const normal=all.find(r=>r.title==='Routine, not projected');assert.equal(normal.clock,'10:00');assert.equal(new Date(normal.at).toISOString(),start+'T10:00:00.000Z');
 assert.deepEqual(await counts(),initial,'Reading never materializes an occurrence or reward');
 await assert.rejects(routineRead(shift(today,6)),/calendar_changed/);await assert.rejects(routineRead(shift(today,366)),/calendar_changed/);
 await assert.rejects(routineRead(start,null,A,today,'Asia/Karachi'),/calendar_changed/);
 const otherDay=await routineRead(shift(start,2));
 await assert.rejects(routineRead(shift(start,3),{id:otherDay.rows.at(-1).task_id,fingerprint:otherDay.fingerprint}),/page_changed/);
 await db.exec('reset role');await db.query("update tasks set title='Changed before next page' where id=$1",[routineIds[1]]);await actor(A);
 await assert.rejects(routineRead(start,cursor),/page_changed/);
 await actor(B);await assert.rejects(routineRead(),/account_changed/);assert.deepEqual((await routineRead(start,null,B)).rows.map(r=>r.title),['Foreign routine']);await actor(A);
 // Use the next US spring gap or fall repeat within the allowed interval.
 const dst=[];for(let n=7;n<=365;n++){const d=shift(today,n),dt=new Date(d+'T00:00:00Z');if(dt.getUTCDay()===0&&((dt.getUTCMonth()===2&&dt.getUTCDate()>=8&&dt.getUTCDate()<=14)||(dt.getUTCMonth()===10&&dt.getUTCDate()<=7)))dst.push(d);}
 assert(dst.length>0);
 await db.exec('reset role');await db.query("update profiles set timezone='America/New_York' where user_id=$1",[A]);
 const nyToday=await val("select (public._now() at time zone 'America/New_York')::date::text");await actor(A);
 for(const d of dst.filter(d=>d>=shift(nyToday,7)&&d<=shift(nyToday,365))){
  const hour=d.slice(5,7)==='03'?'02:30':'01:30';
  await db.exec('reset role');await db.query("update tasks set schedule_time=$2::time where id=$1",[routineIds[1],hour]);await actor(A);
  const p=await routineRead(d,null,A,nyToday,'America/New_York');let rows=p.rows;if(p.has_more)rows=[...rows,...(await routineRead(d,{id:p.rows.at(-1).task_id,fingerprint:p.fingerprint},A,nyToday,'America/New_York')).rows];
  const r=rows.find(r=>r.task_id===routineIds[1]);assert(r);assert.equal(r.clock,hour);assert.equal(r.at,null,'Ambiguous or missing wall time has no inferred instant');
 }

 // Real previous-date routine windows, including a two-date DST carry.
 await db.exec('reset role');await db.query("update profiles set timezone='UTC' where user_id=$1",[A]);await actor(A);
 const target=shift(today,50),prev=shift(target,-1);
 const priorWeek=new Date(prev+'T00:00:00Z').getUTCDay()||7;
 const addNight=async(title,clock,minutes,days=[priorWeek],startDate=prev)=>{
  const id=(await create(title,startDate,clock,'routine')).task_id;
  await db.exec('reset role');await db.query("update tasks set routine_start_date=$2::date,recurrence=$3::jsonb,duration_min=$4 where id=$1",[id,startDate,{days},minutes]);await actor(A);return id;
 };
 const late=[];for(let n=0;n<21;n++)late.push(await addNight('Night '+n,'23:30',90));
 const moved=await addNight('Moved after midnight','20:00',120);
 const skipped=await addNight('Skipped overnight','23:30',90);
 await addNight('Ends at midnight','23:00',60);
 await addNight('Not started','23:30',90,[priorWeek],target);
 await addNight('Missing length','23:30',null);
 await db.exec('reset role');
 await db.query("insert into task_occurrences(user_id,task_id,occurrence_date,planned_clock,scheduled_at,clock_override,status) values($1,$2,$3::date,'23:00',$4::timestamptz,true,'pending'),($1,$5,$3::date,'23:30',$6::timestamptz,false,'skipped')",[A,moved,prev,prev+'T23:00:00Z',skipped,prev+'T23:30:00Z']);
 await db.query("update tasks set schedule_time='23:30',duration_min=90 where id=$1",[foreignRoutine]);await actor(A);
 const carry=(d=target,cursor=null,owner=A,nowDay=today,z='UTC')=>val("select later_routine_continuations($1,$2,$3::date,$4::date,$5::date,$6,$7)",[owner,z,nowDay,d,cursor?.day??null,cursor?.id??null,cursor?.fingerprint??null]);
 const carryBefore=await counts(),c1=await carry();assert.equal(c1.rows.length,20);assert(c1.has_more);assert(c1.unresolved>0);
 const cLast=c1.rows.at(-1),cCursor={day:cLast.day,id:cLast.task_id,fingerprint:c1.fingerprint};
 const c2=await carry(target,cCursor),both=[...c1.rows,...c2.rows];
 assert.equal(both.length,22);assert.equal(c2.has_more,false);
 assert(both.every(r=>r.day===prev&&new Date(r.end_at).toISOString()===target+'T01:00:00.000Z'));
 assert.equal(both.find(r=>r.task_id===moved).kind,'exception');assert(!both.some(r=>r.task_id===skipped||r.task_id===foreignRoutine));
 assert.deepEqual(await counts(),carryBefore);
 await assert.rejects(carry(target,{...cCursor,day:target}),/invalid_cursor/);
 await assert.rejects(carry(shift(target,1),cCursor),/page_changed/);
 await db.exec('reset role');await db.query("update tasks set duration_min=30 where id=$1",[late[0]]);await actor(A);await assert.rejects(carry(target,cCursor),/page_changed/);
 await actor(B);await assert.rejects(carry(),/account_changed/);assert((await carry(target,null,B)).rows.every(r=>r.task_id===foreignRoutine));await actor(A);
 // Earlier one-offs are actual saved occurrences, never projected routines.
 const oneOff=async(title,clock,minutes)=>{
  const id=(await create(title,prev,clock)).task_id;
  await db.exec('reset role');await db.query("update tasks set duration_min=$2 where id=$1",[id,minutes]);await actor(A);return id;
 };
 const nightTasks=[];for(let i=0;i<21;i++)nightTasks.push(await oneOff('Saved overnight '+i,'23:30',90));
 const ends=await oneOff('Saved midnight end','23:00',60),unknown=await oneOff('Saved unknown length','23:30',null),skip=await oneOff('Saved skip','23:30',90),old=await oneOff('Saved archived','23:30',90);
 await db.exec('reset role');await db.query("update task_occurrences set status='skipped' where task_id=$1",[skip]);await db.query("update tasks set archived_at=now() where id=$1",[old]);await actor(A);
 const carryOne=(d=target,cursor=null,owner=A,nowDay=today,z='UTC')=>val("select later_one_off_continuations($1,$2,$3::date,$4::date,$5::date,$6,$7)",[owner,z,nowDay,d,cursor?.day??null,cursor?.id??null,cursor?.fingerprint??null]);
 const oneBefore=await counts(),op=await carryOne();assert.equal(op.rows.length,20);assert(op.has_more);assert.equal(op.unresolved,1);
 const ol=op.rows.at(-1),oc={day:ol.day,id:ol.task_id,fingerprint:op.fingerprint},op2=await carryOne(target,oc);
 assert.equal(op2.rows.length,1);assert(!op2.has_more);assert.deepEqual(new Set([...op.rows,...op2.rows].map(r=>r.task_id)),new Set(nightTasks));
 assert([...op.rows,...op2.rows].every(r=>r.kind==='saved'&&r.occurrence_id&&new Date(r.end_at).toISOString()===target+'T01:00:00.000Z'));
 assert.deepEqual(await counts(),oneBefore);await assert.rejects(carryOne(target,{...oc,day:target}),/invalid_cursor/);
 await db.exec('reset role');await db.query("update tasks set duration_min=30 where id=$1",[nightTasks[0]]);await actor(A);await assert.rejects(carryOne(target,oc),/page_changed/);
 await actor(B);await assert.rejects(carryOne(),/account_changed/);assert.equal((await carryOne(target,null,B)).rows.length,0);await actor(A);
 console.log('PASS earlier actual one-off windows: 21 rows, exact duration, skip/archive/boundary, unknown length, stale page, owner, no writes');
 const spring=dst.find(d=>d.slice(5,7)==='03'&&shift(d,1)<=shift(nyToday,365));
 if(spring){
  const dayAfter=shift(spring,1),beforeSpring=shift(spring,-1);
  const long=await addNight('Long DST routine','23:45',1440,[1,2,3,4,5,6,7],beforeSpring);
  await db.exec('reset role');await db.query("update profiles set timezone='America/New_York' where user_id=$1",[A]);await actor(A);
  let p=await carry(dayAfter,null,A,nyToday,'America/New_York'),rows=[...p.rows];
  while(p.has_more){const l=p.rows.at(-1);p=await carry(dayAfter,{day:l.day,id:l.task_id,fingerprint:p.fingerprint},A,nyToday,'America/New_York');rows.push(...p.rows);}
  await db.exec('reset role');await db.query("update profiles set timezone='UTC' where user_id=$1",[A]);await actor(A);
  const dstTask=(await create('Saved DST overnight',beforeSpring,'23:45')).task_id;
  await db.exec('reset role');await db.query("update tasks set duration_min=1440 where id=$1",[dstTask]);
  await db.query("update task_occurrences set scheduled_at=(occurrence_date+'23:45'::time) at time zone 'America/New_York' where task_id=$1",[dstTask]);
  await db.query("update profiles set timezone='America/New_York' where user_id=$1",[A]);await actor(A);
  const dstSaved=(await carryOne(dayAfter,null,A,nyToday,'America/New_York')).rows.find(r=>r.task_id===dstTask);
  assert(dstSaved);assert.equal(dstSaved.day,beforeSpring);assert.equal(new Date(dstSaved.end_at).toISOString(),dayAfter+'T04:45:00.000Z');
  const longRows=rows.filter(r=>r.task_id===long);
  assert.deepEqual(longRows.map(r=>r.day),[beforeSpring,spring]);assert.equal(new Date(longRows[0].end_at).toISOString(),dayAfter+'T04:45:00.000Z');
 }
 console.log('PASS earlier routine windows: exact source date and duration, saved override, skip, midnight boundary, two-date DST, cursor, owner and no writes');
 console.log('PASS future routine plans: exact owner/day, start and weekday, saved exception, stale page, DST and no writes');
 console.log('PASS owner/calendar-bound long-range Agenda, 23 rows exact keyset pages, clock and far/empty ranges, no materialization or wallet changes');
}finally{await db.close();}
