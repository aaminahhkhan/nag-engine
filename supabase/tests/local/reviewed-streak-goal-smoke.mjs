import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000811',B='00000000-0000-4000-8000-000000000812';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const uuid=()=>val('select gen_random_uuid()');
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update profiles set timezone='UTC';update config set value='true'::jsonb where key='dev_tools_enabled';update user_state set level=10,streak_current=10,streak_best=10");
 const real=await val("select (now() at time zone 'UTC')::date::text");
 const offset=Math.round((Date.parse(real+'T12:00:00Z')-Date.now())/60000);
 const move=async n=>{await db.exec('reset role');await db.query("update config set value=to_jsonb($1::integer) where key='dev_clock_offset_minutes'",[offset+n*1440]);await actor(A);return val("select (public._now() at time zone 'UTC')::date::text");};
 const add=(day,n)=>val("select ($1::date+$2::integer)::text",[day,n]);
 const today=await move(0),start=await add(today,1);
 // Existing earned history cannot satisfy a newly reviewed goal.
 await db.exec('reset role');
 await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) select $1,g::date,1,1,true from generate_series($2::date-5,$2::date-1,interval '1 day') g",[A,today]);
 await actor(A);
 const req=await uuid(),params={streak_goal:'consecutive_good_days',target_days:3,start_day:start,streak_zone:'UTC'};
 const make=(owner,day,id,p)=>val("select create_reviewed_promise($1,'UTC',$2::date,$3,'Build my good-day streak','streak',$4::jsonb)",[owner,day,id,JSON.stringify(p)]);
 await assert.rejects(make(B,today,req,params),/account_changed/);
 await assert.rejects(make(A,today,await uuid(),{...params,start_day:today}),/Invalid streak goal/);
 await assert.rejects(make(A,today,await uuid(),{...params,target_days:2}),/Invalid streak goal/);
 const r=await make(A,today,req,params);assert(r.ok);assert.deepEqual(r.params,params);
 assert.equal((await make(A,today,req,params)).replayed,true);
 assert.equal((await make(A,today,await uuid(),params)).reason,'duplicate_check');
 const progress=day=>val("select get_streak_promise_progress($1,'UTC',$2::date,$3)",[A,day,r.promise_id]);
 assert.equal((await progress(today)).status,'scheduled');assert.equal((await progress(today)).best_run,0);
 assert.equal((await val('select evaluate_promises($1::date)',[today])).kept_count,0);
 // A gap with no saved tasks must not become a good day; the later
 // consecutive run counts, not the old streak or grace pass.
 const seed=async (day,status)=>{
  await db.exec('reset role');
  const t=await val("insert into tasks(user_id,title,kind,important) values($1,'Actual task','one_off',false) returning id",[A]);
  await db.query("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values($1,$2,$3::date,$4,case when $4='done' then public._now() else null end)",[A,t,day,status]);await actor(A);
 };
 let day=await move(1);await seed(day,'done');assert.equal((await progress(day)).current_run,0);
 day=await move(2);assert.equal((await val('select evaluate_promises($1::date)',[day])).kept_count,0);assert.equal((await progress(day)).current_run,1);
 day=await move(3);assert.equal((await val('select evaluate_promises($1::date)',[day])).kept_count,0);assert.equal((await progress(day)).current_run,0);assert.equal((await progress(day)).best_run,1);
 await seed(day,'done');
 for(const n of [4,5]){day=await move(n);const evaluation=await val('select evaluate_promises($1::date)',[day]);assert.equal(evaluation.broken_count,0);assert.equal(evaluation.kept_count,0);assert.equal((await progress(day)).current_run,n-3);await seed(day,'done');}
 day=await move(6);const earned=await val('select evaluate_promises($1::date)',[day]);assert.equal(earned.kept_count,1);assert.equal(earned.broken_count,0);
 assert.equal((await progress(day)).best_run,3);
 assert.equal(await val("select status from promises where id=$1",[r.promise_id]),'kept');
 const receipt=(await db.query("select result_date::text,result,trust_delta from promise_results where promise_id=$1",[r.promise_id])).rows;
 assert.equal(receipt.length,1);assert.equal(receipt[0].result_date,await add(day,-1));assert.equal(receipt[0].result,'kept');assert.equal(receipt[0].trust_delta,2);
 assert.equal((await val('select evaluate_promises($1::date)',[day])).kept_count,0);
 assert.equal((await make(A,today,req,params)).replayed,true);
 await actor(B);await assert.rejects(progress(day),/account_changed/);
 await assert.rejects(val("select get_streak_promise_progress($1,'UTC',$2::date,$3)",[B,day,r.promise_id]),/streak_goal_required/);
 assert.equal(await val("select count(*)::int from promise_results"),0);
 // Legacy no-target streak contracts no longer harvest a daily reward from
 // a stale high counter when nothing has actually been saved.
 await val("select create_promise('Old streak contract','streak','{}'::jsonb,null)");
 assert.equal((await val("select evaluate_promises($1::date)",[day])).kept_count,0);
 assert.equal(await val("select count(*)::int from promise_results"),0);
 console.log('Reviewed streak goal PASS: new dates and exact target, existing streak excluded, gaps and unknown days not credited, one kept result at actual goal, owner isolation and legacy empty-day no reward.');
}finally{await db.close();}
