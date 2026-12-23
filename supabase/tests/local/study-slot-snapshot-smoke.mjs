import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000491',B='00000000-0000-4000-8000-000000000492',zone='Asia/Karachi';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const read=(owner,timezone,day)=>val('select study_slot_snapshot($1,$2,$3::date)',[owner,timezone,day]);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@sample.invalid'),($2,'b@sample.invalid')",[A,B]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled'");
 await db.query("update profiles set timezone=$1,onboarded_at=now() where user_id in ($2,$3)",[zone,A,B]);
 const today=await val("select (now() at time zone 'Asia/Karachi')::date::text"),previous=await val("select ($1::date-1)::text",[today]);
 const seed=async(owner,day,clock,minutes,status='pending',unresolved=false)=>{
  const t=await val("insert into tasks(user_id,title,kind,effort,important,duration_min) values($1,'Private title','one_off',2,true,$2) returning id",[owner,minutes]);
  return val("insert into task_occurrences(user_id,task_id,occurrence_date,status,planned_clock,scheduled_at) values($1,$2,$3::date,$4,$5::time,case when $6 then null else ($3::date+$5::time) at time zone 'Asia/Karachi' end) returning id",[owner,t,day,status,clock,unresolved]);
 };
 const one=await seed(A,today,'14:30',25), old=await seed(A,previous,'23:45',45), missing=await seed(A,today,'18:30',null,'pending',true);
 const untimed=await seed(A,today,null,25),done=await seed(A,today,'15:20',20,'done'),other=await seed(B,today,'18:15',20);
 const before=await val("select jsonb_agg(to_jsonb(o) order by id) from task_occurrences o");
 await actor(A);
 const x=await read(A,zone,today);assert.equal(x.owner_id,A);assert.equal(x.day,today);assert.equal(x.zone,zone);
 assert.deepEqual(x.tasks.map(r=>r.id).sort(),[one,old,missing].sort());
 assert.equal(x.tasks.find(r=>r.id===one).clock,'14:30');assert.equal(x.tasks.find(r=>r.id===missing).minutes,null);
 assert.equal(x.tasks.find(r=>r.id===missing).at,null);
 assert(!JSON.stringify(x).includes('Private title'));
 await assert.rejects(read(B,zone,today),/account_changed/);await assert.rejects(read(A,'UTC',today),/calendar_changed/);await assert.rejects(read(A,zone,previous),/calendar_changed/);
 await actor(B);assert.deepEqual((await read(B,zone,today)).tasks.map(r=>r.id),[other]);
 await db.exec('reset role');assert.deepEqual(await val("select jsonb_agg(to_jsonb(o) order by id) from task_occurrences o"),before);
 await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values($1,$2,1,0,false)",[A,today]);await actor(A);await assert.rejects(read(A,zone,today),/day_closed/);
 await db.exec('reset role;set role anon');await assert.rejects(read(A,zone,today),/permission denied/);
 console.log('Study slot snapshot PASS: exact owner/calendar, pending timed rows across midnight, unresolved durations and clock retained, no titles or writes, closed-day refusal.');
}finally{await db.close()}
