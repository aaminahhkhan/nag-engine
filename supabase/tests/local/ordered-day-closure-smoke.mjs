import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000801',B='00000000-0000-4000-8000-000000000802',C='00000000-0000-4000-8000-000000000803';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid'),($3,'c@example.invalid')",[A,B,C]);
 await db.exec("update profiles set timezone='UTC';update config set value='false'::jsonb where key='dev_tools_enabled'");
 const today=await val("select (public._now() at time zone 'UTC')::date::text");
 const date=async n=>val("select ($1::date-$2::integer)::text",[today,n]);
 const seed=async (uid,n,status,important=false)=>{
  const t=await val("insert into tasks(user_id,title,kind,important) values($1,'Fixture','one_off',$2) returning id",[uid,important]);
  await db.query("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values($1,$2,$3::date,$4,case when $4='done' then now() else null end)",[uid,t,await date(n),status]);
 };
 // Three real days: good, missed important, good. Newest-first call must
 // settle the middle missed day rather than award a two-day fake streak.
 await seed(A,3,'done');await seed(A,2,'pending',true);await seed(A,1,'done');await seed(A,8,'done');
 await actor(A);
 const state=()=>val("select jsonb_build_object('streak',streak_current,'best',streak_best,'trust',trust,'xp',xp_total,'coins',coins) from user_state where user_id=auth.uid()");
 const old=await state(),yesterday=await date(1),middle=await date(2),oldest=await date(8);
 await assert.rejects(val('select close_day($1::date)',[oldest]),/seven-day recovery/);
 await assert.rejects(val('select close_day($1::date)',[today]),/today or a future/);
 assert.deepEqual(await state(),old);
 const newest=await val("select close_day($1::date)",[yesterday]);
 assert.equal(newest.date,yesterday);assert.equal(newest.streak_current,1);assert.equal(newest.streak_best,1);
 assert.deepEqual(await state(),{...old,streak:1,best:1,trust:old.trust+1});
 assert.equal(await val("select count(*)::int from day_closures"),7);
 assert.equal(await val("select good_day from day_closures where date=$1",[middle]),false);
 const after=await state();
 assert.equal((await val("select close_day($1::date,$2,'UTC',$3::date)",[middle,A,today])).already_closed,true);
 assert.equal((await val("select close_day($1::date)",[yesterday])).already_closed,true);
 assert.deepEqual(await state(),after);
 // Simulate pre-migration hole following an already-closed date. Record
 // factual history without a new reward, penalty, streak or wallet change.
 await db.exec('reset role');
 await seed(B,3,'done');await seed(B,2,'pending',true);
 await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values($1,$2,1,1,true),($1,$3,1,1,true)",[B,yesterday,oldest]);
 await db.query("update user_state set streak_current=4,streak_best=6,last_active_date=$2 where user_id=$1",[B,yesterday]);
 await actor(B);const beforeLegacy=await state();
 for(const n of [2,3]){
  const d=await date(n),result=await val("select close_day($1::date,$2,'UTC',$3::date)",[d,B,today]);
  assert.equal(result.historical_only,true);assert.equal(result.good_day,n===3);
  assert.equal(result.trust_delta,0);assert.equal(result.streak_current,4);
  assert.equal((await val("select close_day($1::date)",[d])).already_closed,true);
 }
 assert.equal((await val("select close_day($1::date)",[oldest])).already_closed,true);
 assert.deepEqual(await state(),beforeLegacy);
 await assert.rejects(val("select close_day($1::date,$2,'UTC',$3::date)",[yesterday,A,today]),/account_changed/);
 await assert.rejects(val("select close_day($1::date,$2,'Asia/Karachi',$3::date)",[yesterday,B,today]),/calendar_changed/);
 await assert.rejects(val("select lifequest_private._calendar_base_close_day($1::date)",[yesterday]),/permission denied/);
 await assert.rejects(val("select dev_seed_history(10,1.0)"),/dev tools|developer tools/i);
 // A legacy/direct promise request must settle real unfinished prior days
 // before testing streak state, even without the app's refresh sequence.
 await db.exec('reset role');await seed(C,1,'pending',true);
 await db.query("update user_state set streak_current=3,streak_best=3 where user_id=$1",[C]);
 const promise=await val("insert into promises(user_id,text,check_type,starts_at) values($1,'Keep a streak','streak',public._now()-interval '2 days') returning id",[C]);
 await actor(C);
 const evaluation=await val("select evaluate_promises($1::date)",[today]);
 assert.equal(evaluation.broken_count,1);assert.equal(evaluation.kept_count,0);
 assert.equal((await state()).streak,0);
 assert.equal(await val("select result from promise_results where promise_id=$1",[promise]),'broken');
 assert.equal((await val("select evaluate_promises($1::date)",[today])).broken_count,0);

 await db.exec('reset role;update config set value=\'true\'::jsonb where key=\'dev_tools_enabled\'');
 await actor(B);await val("select dev_clear_history()");
 const seedResult=await val("select dev_seed_history(10,1.0)");
 assert.equal(seedResult.days_seeded,10);assert.equal(seedResult.last_closure.streak_current,10);
 console.log('Ordered day closure PASS: bounded legacy call, chronological skip recovery, factual historical gaps without progression, immutable retries, owner/calendar isolation and isolated developer seeding.');
}finally{await db.close();}
