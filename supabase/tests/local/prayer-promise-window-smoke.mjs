import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000131',B='00000000-0000-4000-8000-000000000132',C='00000000-0000-4000-8000-000000000133';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async(uid)=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid'),($3,'c@example.invalid')",[A,B,C]);
 await db.exec("update profiles set timezone='Asia/Karachi';update user_state set level=10;update config set value='true'::jsonb where key='dev_tools_enabled';");
 const today=await val("select ((now() at time zone 'Asia/Karachi')::date)::text");
 const target=Date.parse(today+'T01:00:00+05:00'),offset=Math.round((target-Date.now())/60000);
 await db.query("update config set value=to_jsonb($1::integer) where key='dev_clock_offset_minutes'",[offset]);
 const prev=await val("select (($1::date-1)::date)::text",[today]);
 const now=await val('select public._now()');
 for(const uid of [A,B,C]){
  await db.query("insert into promises(user_id,text,check_type,weight,starts_at) values($1,'fictional prayer promise','prayer_linked',3,$2::timestamptz-interval '2 days')",[uid,now]);
  for(const [index,name] of ['fajr','dhuhr','asr','maghrib','isha'].entries()){
   if(uid===B&&index>0)continue;
   const start=index===4?new Date(Date.parse(now)-2*3600000):new Date(Date.parse(now)-(12-index)*3600000);
   const end=index===4?new Date(Date.parse(now)+2*3600000):new Date(start.getTime()+3600000);
   await db.query("insert into prayer_occurrences(user_id,prayer,occurrence_date,window_start,window_end,status) values($1,$2,$3,$4,$5,$6)",[uid,name,prev,start.toISOString(),end.toISOString(),index===4||uid===B?'pending':'done']);
  }
 }
 await actor(A);
 const evalToday=()=>val('select evaluate_promises($1)',[today]);
 assert.equal((await evalToday()).broken_count,0);assert.equal((await evalToday()).kept_count,0);
 assert.equal(await val("select count(*)::int from promise_results"),0);
 const marked=await val("select mark_prayer('isha',$1,'00000000-0000-4000-8000-000000000134'::uuid)",[prev]);
 assert.equal(marked.ok,true);assert.equal(marked.occurrence_date,prev);assert.equal(marked.within_window,true);
 assert.equal((await evalToday()).kept_count,0);assert.equal(await val('select count(*)::int from promise_results'),0);
 await assert.rejects(val('select evaluate_promises($1)',[prev]),/current profile day/i);
 await db.exec('reset role');await db.query("update config set value=to_jsonb($1::integer) where key='dev_clock_offset_minutes'",[offset+180]);
 await actor(A);assert.equal((await evalToday()).kept_count,1);assert.equal(await val("select result from promise_results where result_date=$1",[prev]),'kept');
 assert.equal((await evalToday()).kept_count,0);
 await actor(B);assert.equal((await evalToday()).broken_count,0);assert.equal(await val('select count(*)::int from promise_results'),0);
 await actor(C);assert.equal((await evalToday()).broken_count,1);assert.equal(await val("select result from promise_results where result_date=$1",[prev]),'broken');
 assert.equal((await evalToday()).broken_count,0);
 // Distinct actual reviewed prayer contracts settle only the selected record.
 const D='00000000-0000-4000-8000-000000000135',E='00000000-0000-4000-8000-000000000136',F='00000000-0000-4000-8000-000000000137',G='00000000-0000-4000-8000-000000000138',H='00000000-0000-4000-8000-000000000139';
 await db.exec('reset role');
 for(const uid of [D,E,F,G,H]){
  await db.query("insert into auth.users(id,email) values($1,$2)",[uid,uid+'@example.invalid']);
  await db.query("update profiles set timezone='Asia/Karachi',prayer_location=jsonb_build_object('enabled',true) where user_id=$1",[uid]);
 }
 const create=async(uid,prayer,timing)=>{await actor(uid);return val("select create_reviewed_promise($1,'Asia/Karachi',$2::date,gen_random_uuid(),'My selected prayer','prayer_linked',jsonb_build_object('prayer_goal','selected','prayer',$3::text,'timing',$4::text))",[uid,today,prayer,timing]);};
 await actor(D);await assert.rejects(create(D,'unknown','marked'),/Invalid selected prayer promise target/);
 const d=await create(D,'isha','in_window'),e=await create(E,'fajr','in_window'),f=await create(F,'fajr','marked'),g=await create(G,'fajr','in_window'),h=await create(H,'fajr','marked');
 assert(d.ok&&e.ok&&f.ok&&g.ok&&h.ok);
 const nextDay=await val("select ($1::date+1)::text",[today]);
 await db.exec('reset role');
 const window=async(uid,name,start,end)=>db.query("insert into prayer_occurrences(user_id,prayer,occurrence_date,window_start,window_end,status) values($1,$2,$3,$4,$5,'pending')",[uid,name,today,start,end]);
 await window(D,'isha',today+'T21:00:00+05:00',nextDay+'T03:00:00+05:00');
 for(const uid of [E,G,H])await window(uid,'fajr',today+'T05:00:00+05:00',today+'T06:00:00+05:00');
 await window(F,'fajr',today+'T03:00:00+05:00',today+'T05:00:00+05:00'); // already open at review
 await db.query("update profiles set prayer_location=jsonb_build_object('enabled',false) where user_id=$1",[G]);
 assert.equal((await create(G,'fajr','marked')).reason,'target_changed');
 await db.exec('reset role');await db.query("update config set value=to_jsonb($1::integer) where key='dev_clock_offset_minutes'",[offset+540]); // 10:00 today
 for(const uid of [E,H]){await actor(uid);const result=await val("select mark_prayer('fajr',$1::date,gen_random_uuid())",[today]);assert(result.ok);assert.equal(result.within_window,false);assert.equal((await evalToday()).kept_count,0);}
 await db.exec('reset role');await db.query("update config set value=to_jsonb($1::integer) where key='dev_clock_offset_minutes'",[offset+1440]); // 01:00 next day, Isha still open
 await actor(D);assert.equal((await val('select evaluate_promises($1::date)',[nextDay])).broken_count,0);
 const mark=await val("select mark_prayer('isha',$1::date,gen_random_uuid())",[today]);assert(mark.ok&&mark.within_window);
 assert.equal((await val('select evaluate_promises($1::date)',[nextDay])).kept_count,0);
 await db.exec('reset role');await db.query("update config set value=to_jsonb($1::integer) where key='dev_clock_offset_minutes'",[offset+1620]);
 for(const [uid,expected] of [[D,'kept'],[E,'broken'],[F,null],[G,null],[H,'kept']]){
  await actor(uid);await val('select evaluate_promises($1::date)',[nextDay]);
  const records=(await db.query('select result from promise_results where result_date=$1::date',[today])).rows;
  assert.deepEqual(records,expected?[{result:expected}]:[]);
  const retry=await val('select evaluate_promises($1::date)',[nextDay]);assert.equal(retry.kept_count,0);assert.equal(retry.broken_count,0);
 }
 // History changes are explicit evidence reviews, not a new Trust source.
 await actor(D);
 const original=(await db.query("select id,result,trust_delta from promise_results where promise_id=$1",[d.promise_id])).rows[0];
 const getReview=(uid,owner=uid)=>val("select review_prayer_promise_evidence($1,'Asia/Karachi',$2::date,$3,$4,$5,$6)",[owner,nextDay,d.promise_id,original.id,original.result,original.trust_delta]);
 assert.equal((await getReview(D)).observed_result,'kept');
 await assert.rejects(getReview(D,E),/account_changed/);
 const undo=await val("select unmark_prayer('isha',$1::date,gen_random_uuid())",[today]);assert(undo.ok);
 const beforeTrust=await val('select trust from user_state');
 const review=await getReview(D);assert.equal(review.observed_result,'broken');assert.equal(review.max_compensation,-original.trust_delta);
 assert.equal(await val('select trust from user_state'),beforeTrust);
 const correctionRequest=await val('select gen_random_uuid()');
 const correct=(request=correctionRequest,observed='broken',owner=D)=>val("select correct_prayer_promise_evidence($1,'Asia/Karachi',$2::date,$3,$4,$5,$6,$7,$8)",[owner,nextDay,d.promise_id,original.id,original.result,original.trust_delta,observed,request]);
 await assert.rejects(correct(correctionRequest,'kept'),/evidence_changed/);
 const corrected=await correct();assert.equal(corrected.result,'broken');assert(corrected.trust_delta<=0&&corrected.trust_delta>=-original.trust_delta);
 assert.equal(await val('select result from promise_results where id=$1',[original.id]),'kept');
 assert.deepEqual(await correct(),corrected);
 await assert.rejects(correct(await val('select gen_random_uuid()')),/already_corrected/);
 await assert.rejects(correct(correctionRequest,'kept'),/review_request_reused/);
 await actor(E);assert.equal(await val('select count(*)::int from prayer_promise_corrections'),0);
 await assert.rejects(getReview(E),/prayer_promise_required/);
 await assert.rejects(correct(correctionRequest,'broken',E),/prayer_promise_required/);
 // A late legacy mark that corrects a previous all-five broken record can
 // only refund actual historical loss, subject to the canonical daily cap.
 await actor(C);
 const old=(await db.query("select id,promise_id,result,trust_delta from promise_results where result_date=$1::date",[prev])).rows[0];
 assert.equal(old.result,'broken');
 await val("select mark_prayer('isha',$1::date,gen_random_uuid())",[prev]);
 const oldReview=await val("select review_prayer_promise_evidence($1,'Asia/Karachi',$2::date,$3,$4,$5,$6)",[C,nextDay,old.promise_id,old.id,old.result,old.trust_delta]);
 assert.equal(oldReview.observed_result,'kept');assert.equal(oldReview.max_compensation,-old.trust_delta);
 const refund=await val("select correct_prayer_promise_evidence($1,'Asia/Karachi',$2::date,$3,$4,$5,$6,'kept',gen_random_uuid())",[C,nextDay,old.promise_id,old.id,old.result,old.trust_delta]);
 assert.equal(refund.result,'kept');assert(refund.trust_delta>=0&&refund.trust_delta<=-old.trust_delta);
 assert.equal(await val('select result from promise_results where id=$1',[old.id]),'broken');
 console.log('Prayer evidence correction PASS: read-only preview, canonical unmark and late mark, exact owner, immutable original, one bounded compensation and idempotent retry.');
 console.log('Selected prayer promise PASS: exact named prayer, late vs in-window, prior open window and disabled tracking skipped; Isha after midnight settles once.');
 console.log('Prayer promise PASS: previous Isha can be marked in-window after midnight; no early penalty or gain, kept/broken exactly once after final window, incomplete schedule not penalized, no arbitrary date or cross-owner result.');
}finally{await db.close();}
