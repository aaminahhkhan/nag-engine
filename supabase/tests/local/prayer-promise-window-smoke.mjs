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
 console.log('Prayer promise PASS: previous Isha can be marked in-window after midnight; no early penalty or gain, kept/broken exactly once after final window, incomplete schedule not penalized, no arbitrary date or cross-owner result.');
}finally{await db.close();}
