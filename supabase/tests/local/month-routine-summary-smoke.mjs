import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000881',B='00000000-0000-4000-8000-000000000882',C='00000000-0000-4000-8000-000000000883',zone='Asia/Karachi';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid'),($3,'c@example.invalid')",[A,B,C]);
 await db.exec("update config set value='false'::jsonb where key='dev_tools_enabled'");
 await db.query("update profiles set timezone=$4 where user_id in ($1,$2,$3)",[A,B,C,zone]);
 const today=await val("select (now() at time zone 'Asia/Karachi')::date::text"),day=n=>val("select ($1::date+$2::integer)::text",[today,n]);
 const days=[1,2,3,4,5,6,7],weekday=async n=>val('select extract(isodow from $1::date)::int',[await day(n)]);
 const routine=async(owner,start,repeat,title='Same name',archived=false)=>val("insert into tasks(user_id,title,kind,recurrence,routine_start_date,archived_at,duration_min) values($1,$2,'routine',$3::jsonb,$4,case when $5 then now() else null end,25) returning id",[owner,title,JSON.stringify({days:repeat}),start,archived]);
 const a=await routine(A,await day(10),[await weekday(10)]),b=await routine(A,await day(0),days),other=await routine(B,await day(0),days);
 const invalid=await routine(A,await day(0),["1"]),missing=await routine(A,null,days),empty=await routine(A,await day(0),[]),archived=await routine(A,await day(0),days,'Archived',true);
 // Normal inserts capture a start; deliberately construct a historical
 // missing-start record in this disposable test DB only.
 await db.query('update tasks set routine_start_date=null where id=$1',[missing]);
 // More than the detailed RPC's 20-row page, same names and duplicate valid
 // weekday entries. Month counts are based on all IDs, never titles/pages.
 for(let i=0;i<22;i++)await routine(A,await day(12),[await weekday(12),await weekday(12)]);
 const oneOff=await val("insert into tasks(user_id,title,kind,duration_min) values($1,'Not a routine','one_off',20) returning id",[A]);
 const occurrence=async(owner,id,offset,status,override)=>val("insert into task_occurrences(user_id,task_id,occurrence_date,status,xp_awarded,coins_awarded,planned_clock,clock_override) values($1,$2,$3,$4,0,0,'09:00',$5) returning id",[owner,id,await day(offset),status,override]);
 await occurrence(A,a,8,'skipped',true); // saved exception before start
 await occurrence(A,b,10,'pending',false);await occurrence(A,invalid,11,'done',false);
 await occurrence(A,archived,12,'pending',false);await occurrence(A,oneOff,12,'pending',false);
 await occurrence(B,other,10,'pending',false);
 await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values($1,$2,0,0,false),($1,$3,0,0,false),($4,$5,0,0,false)",[A,await day(8),await day(17),B,await day(12)]);
 const state=()=>val("select jsonb_build_object('tasks',(select jsonb_agg(to_jsonb(t) order by id) from tasks t),'occ',(select jsonb_agg(to_jsonb(o) order by id) from task_occurrences o),'wallet',(select jsonb_agg(to_jsonb(u) order by user_id) from user_state u),'events',(select count(*) from events),'ledger',(select count(*) from coin_ledger),'closures',(select count(*) from day_closures))");
 const before=await state(),summary=(owner,z=zone,d=today)=>val('select month_routine_summary($1,$2,$3::date)',[owner,z,d]);
 const verifyDaily=async(owner,month)=>{
  assert.equal(month.owner_id,owner);assert.equal(month.today,today);assert.equal(month.zone,zone);assert.equal(month.start_day,await day(7));assert.equal(month.end_day,await day(29));assert.equal(month.days.length,23);
  for(let i=0;i<23;i++){
   const selected=await day(i+7),expected=month.days[i];assert.equal(expected.day,selected);let after=null,fp=null,rows=[],unresolved;
   do{const detail=await val('select later_routine_day($1,$2,$3::date,$4::date,$5,$6)',[owner,zone,today,selected,after,fp]);rows.push(...detail.rows);unresolved=detail.unresolved;if(!detail.has_more)break;after=detail.rows.at(-1).task_id;fp=detail.fingerprint;}while(after);
   assert.deepEqual(expected,{day:selected,planned:rows.filter(r=>r.kind==='plan').length,saved:rows.filter(r=>r.kind!=='plan').length,exceptions:rows.filter(r=>r.kind==='exception').length,unresolved},selected);
  }
 };
 await actor(A);const month=await summary(A);await verifyDaily(A,month);
 assert.deepEqual(month.days[1],{day:await day(8),planned:0,saved:1,exceptions:1,unresolved:3}); // closed, saved before start
 assert.equal(month.days[3].saved,1);assert.equal(month.days[4].unresolved,2);assert(month.days[5].planned>20);
 assert.equal(month.days[10].planned,0); // closed date
 await assert.rejects(summary(B),/account_changed/);await assert.rejects(summary(A,'UTC'),/calendar_changed/);await assert.rejects(summary(A,zone,await day(-1)),/calendar_changed/);
 await actor(B);const own=await summary(B);await verifyDaily(B,own);assert.equal(own.days[5].planned,0);assert.equal(own.days[3].saved,1);assert.equal(own.days[3].unresolved,0);
 await actor(C);const none=await summary(C);await verifyDaily(C,none);assert(none.days.every(d=>d.planned===0&&d.saved===0&&d.exceptions===0&&d.unresolved===0));
 await db.exec('reset role');assert.equal(await val("select prosecdef from pg_proc where oid='public.month_routine_summary(uuid,text,date)'::regprocedure"),false);assert.deepEqual(await state(),before);
 await db.exec('set role anon');await assert.rejects(summary(A),/permission denied/);
 console.log('Month routine summary PASS: exact all 23 daily page parity for two owners; closed, pre-start, archive, same-name, invalid legacy, actual overriding saved entries, >20 rows, stale/foreign/anon refusal, unchanged state.');
}finally{await db.close();}
