import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000241', B='00000000-0000-4000-8000-000000000242';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 // Pick a real profile zone whose present wall time leaves ample same-day space.
 const zone=await val("select tz from unnest(array['UTC','Pacific/Honolulu','Asia/Tokyo','Asia/Karachi']) tz where extract(hour from clock_timestamp() at time zone tz) between 4 and 17 limit 1");
 assert.ok(zone);
 await db.query('update profiles set timezone=$2 where user_id=$1',[A,zone]);
 await actor(A);
 const day=await val("select (clock_timestamp() at time zone $1)::date::text",[zone]);
 const next=await val("select ($1::date+1)::text",[day]);
 const task=(await db.query("select * from create_task('Prepare notes','one_off',1::smallint,false,null,10,null,$1::date)",[day])).rows[0];
 const rows=()=>db.query("select payload from events where type='task_move_confirmed' order by occurred_at");
 const count=async()=> (await rows()).rows.map(r=>r.payload.later_count);
 const rpc=async(expectedAt,expectedDay,targetDay,time)=>val("select move_reviewed_one_off_task($1,$2::date,$3,$4::timestamptz,10,$5::date,$6::date,$7::time,'[]')",[zone,day,task.occurrence_id,expectedAt,expectedDay,targetDay,time]);
 const fake=await val("select log_owned_event($1,gen_random_uuid(),'task_move_confirmed',$2,'agenda',public._now())",[A,{occurrence_id:task.occurrence_id,later:true,later_count:99}]);
 assert.equal(fake.logged,false);
 assert.equal((await val("select log_event(gen_random_uuid(),'task_move_confirmed','{}','agenda',public._now())")).logged,false);
 assert.equal((await rows()).rows.length,0);
 let m=await rpc(null,day,next,'09:00');assert.equal(m.outcome,'moved');assert.deepEqual(await count(),[0]); // first assignment
 for(const time of ['10:00','11:00','12:00']){
  const old=m.scheduled_at;m=await rpc(old,next,next,time);assert.equal(m.outcome,'moved');
  assert.equal((await rpc(old,next,next,time)).outcome,'unchanged'); // exact retry
 }
 assert.deepEqual(await count(),[0,1,2,3]);
 assert.equal((await rpc('2020-01-01T00:00:00Z',next,next,'13:00')).outcome,'stale');
 assert.equal((await rows()).rows.length,4);
 m=await rpc(m.scheduled_at,next,next,'11:00');assert.equal(m.outcome,'moved');assert.deepEqual(await count(),[0,1,2,3,3]);
 m=await rpc(m.scheduled_at,next,day,'20:00');assert.equal(m.outcome,'moved');assert.deepEqual(await count(),[0,1,2,3,3,3]);
 // Real canonical completion resets the counter, even if the user undoes it.
 await val("select complete_occurrence($1,gen_random_uuid())",[task.occurrence_id]);
 await val("select uncomplete_occurrence($1,gen_random_uuid())",[task.occurrence_id]);
 m=await rpc(m.scheduled_at,day,next,'13:00');assert.equal(m.outcome,'moved');assert.deepEqual(await count(),[0,1,2,3,3,3,1]);
 await actor(B);assert.equal((await rows()).rows.length,0);
 assert.equal((await val("select move_one_off_task($1,$2::timestamptz,10,$3::date,$3::date,'14:00','[]')",[task.occurrence_id,m.scheduled_at,next])).outcome,'unavailable');
 await assert.rejects(val("select lifequest_private._calendar_base_move_one_off_task($1,null,10,$2::date,$2::date,'12:00','[]')",[task.occurrence_id,day]),/permission denied/i);
 console.log('Confirmed moves PASS: first assignment, later count, earlier move, unchanged/stale retry, completion reset, forged event denial, private wrapper and owner isolation.');
}finally{await db.close();}
