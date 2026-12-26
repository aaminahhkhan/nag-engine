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
 console.log('PASS future routine plans: exact owner/day, start and weekday, saved exception, stale page, DST and no writes');
 console.log('PASS owner/calendar-bound long-range Agenda, 23 rows exact keyset pages, clock and far/empty ranges, no materialization or wallet changes');
}finally{await db.close();}
