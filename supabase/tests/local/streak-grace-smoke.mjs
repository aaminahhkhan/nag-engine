import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000791',B='00000000-0000-4000-8000-000000000792';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const uuid=()=>val('select gen_random_uuid()');
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update profiles set timezone='UTC',onboarded_at=now();update config set value='true'::jsonb where key='dev_tools_enabled'");
 await actor(A);const giftDay=await val("select (public._now() at time zone 'UTC')::date::text");
 const prior=await val("select ($1::date-1)::text",[giftDay]),tomorrow=await val("select ($1::date+1)::text",[giftDay]);
 const gift=()=>val("select x_rewards_action('gift',null,$1)",[A]);
 const get=(uid,day)=>val("select get_streak_grace($1,'UTC',$2::date)",[uid,day]);
 assert.equal((await get(A,giftDay)).token_id,null);assert.equal((await gift()).gift_day,1);
 for(const step of [2,3]){
  await db.exec('reset role');await db.query("update x_rewards set last_gift_date=$2::date-1 where user_id=$1",[A,giftDay]);await actor(A);
  assert.equal((await gift()).gift_day,step);
 }
 const third=await get(A,giftDay);assert(third.token_id&&third.token_source==='gift');assert.equal(third.coins,30);
 assert.equal((await gift()).outcome,'already_claimed');assert.equal(await val('select count(*)::int from streak_grace_tokens'),1);
 await actor(B);assert.equal((await get(B,giftDay)).token_id,null);await assert.rejects(get(A,giftDay),/account_changed/);
 // Real close-day evaluation: one actual good day then one missed day.
 await db.exec('reset role');
 const t1=await val("insert into tasks(user_id,title,kind,important) values($1,'Good day','one_off',false) returning id",[A]);
 const t2=await val("insert into tasks(user_id,title,kind,important) values($1,'Missed day','one_off',false) returning id",[A]);
 await db.query("insert into task_occurrences(user_id,task_id,occurrence_date,status,completed_at) values($1,$2,$3::date,'done',now()),($1,$4,$5::date,'pending',null)",[A,t1,prior,t2,giftDay]);
 await db.exec("update config set value='1440'::jsonb where key='dev_clock_offset_minutes'");await actor(A);
 await val('select close_day($1::date)',[prior]);await val('select close_day($1::date)',[giftDay]);
 const offer=await get(A,tomorrow);assert.equal(offer.factual_streak,0);assert.deepEqual(offer.candidate,{day:giftDay,good_days:1,protected_days:1});
 const before=(await db.query('select xp_total,coins,trust,streak_current,streak_best from user_state')).rows[0];
 const req=await uuid();const use=(request=req,count=1,owner=A)=>val("select use_streak_grace($1,'UTC',$2::date,$3,$4::date,$5,1,$6)",[owner,tomorrow,offer.token_id,giftDay,count,request]);
 assert.equal((await use(req,2)).outcome,'review_changed');await assert.rejects(use(req,1,B),/account_changed/);
 const used=await use();assert.equal(used.outcome,'used');assert.equal(used.replayed,false);assert.equal((await use()).replayed,true);
 assert.deepEqual((await db.query('select xp_total,coins,trust,streak_current,streak_best from user_state')).rows[0],before);
 assert.equal(await val('select good_day from day_closures where date=$1::date',[giftDay]),false);
 const protectedRun=await get(A,tomorrow);assert.equal(protectedRun.run.good_days,1);assert.equal(protectedRun.run.protected_days,1);assert.equal(protectedRun.factual_streak,0);assert.equal(protectedRun.token_id,null);
 // Virtual purchase never writes XP/Trust or changes factual day history.
 await db.exec('reset role');await db.query("update user_state set level=5 where user_id=$1",[A]);await actor(A);
 const buyReq=await uuid();const buy=(request=buyReq,coins=before.coins,price=25)=>val("select buy_streak_grace($1,'UTC',$2::date,$3,$4,$5)",[A,tomorrow,request,coins,price]);
 assert.equal((await buy(buyReq,before.coins+1)).outcome,'wallet_changed');assert.equal((await buy(buyReq,before.coins,24)).outcome,'price_changed');
 const bought=await buy();assert.equal(bought.outcome,'purchased');assert.equal(bought.coins_after,before.coins-25);assert.equal((await buy()).replayed,true);
 assert.equal((await buy(await uuid(),before.coins-25)).outcome,'already_owned');
 assert.equal(await val("select count(*)::int from coin_ledger where reason='streak_grace_purchase'"),1);
 const fresh=await get(A,tomorrow);assert.equal(fresh.token_source,'shop');assert.equal(fresh.candidate,null,'A newly bought pass cannot repair yesterday');
 assert.equal(fresh.factual_streak,0);assert.equal(fresh.run.good_days,1);
 await assert.rejects(db.query('update streak_grace_tokens set used_day=null where id=$1',[offer.token_id]),/permission denied/);
 await actor(B);assert.equal(await val('select count(*)::int from streak_grace_tokens'),0);
 console.log('Streak grace PASS: actual third gift once, exact good/missed closure, optional protected continuity without reward changes, wrong account, stale/once-only use and virtual purchase.');
}finally{await db.close();}
