import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000921',B='00000000-0000-4000-8000-000000000922',today='2026-12-24',zone='UTC';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const uuid=()=>crypto.randomUUID(),date=n=>new Date(Date.parse(today+'T00:00Z')+n*86400000).toISOString().slice(0,10);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);for(const f of(await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'prayer-a@example.invalid'),($2,'prayer-b@example.invalid')",[A,B]);await db.exec("update profiles set timezone='UTC';update config set value='true'::jsonb where key='dev_tools_enabled'");
 const offset=Math.round((Date.parse(today+'T12:00Z')-Date.now())/60000);await db.query("update config set value=to_jsonb($1::integer) where key='dev_clock_offset_minutes'",[offset]);

 const promise=async(params,owner=A,starts=date(-40)+'T00:00Z')=>val("insert into promises(user_id,text,check_type,params,starts_at,status) values($1,'Prayer promise','prayer_linked',$2::jsonb,$3,'active') returning id",[owner,JSON.stringify(params),starts]);
 const all=await promise({}),selected=await promise({prayer_goal:'selected',prayer:'isha',timing:'marked'}),strict=await promise({prayer_goal:'selected',prayer:'isha',timing:'in_window'}),foreign=await promise({},B);
 const names=['fajr','dhuhr','asr','maghrib','isha'],hours=[5,12,16,18,20];
 const mark=async(n,i,late=false,owner=A)=>{
  const d=date(n),start=d+'T'+String(hours[i]).padStart(2,'0')+':00Z',end=i===4?date(n+1)+'T04:00Z':d+'T'+String(hours[i]+1).padStart(2,'0')+':00Z';
  return val("insert into prayer_occurrences(user_id,prayer,occurrence_date,window_start,window_end,status,marked_at,within_window) values($1,$2,$3,$4,$5,'done',$6,$7) returning id",[owner,names[i],d,start,end,late?date(n+1)+'T06:00Z':start,!late]);
 };
 for(let i=0;i<5;i++)await mark(-4,i,i===4);
 for(let i=0;i<5;i++)await mark(-5,i);
 await mark(-3,4,true);await mark(-2,4);await mark(-1,4);await mark(-6,4,false,B);
 const invalid=await mark(-7,4,true);await db.query('update prayer_occurrences set within_window=true where id=$1',[invalid]);
 const state=await val('select to_jsonb(s) from user_state s where user_id=$1',[A]);
 const read=(p,n,owner=A,z=zone,now=today)=>val('select review_missed_prayer_promise($1,$2,$3,$4,$5)',[owner,z,now,p,date(n)]);
 const list=(p,owner=A,z=zone,now=today)=>val('select list_missed_prayer_promise_dates($1,$2,$3,$4)',[owner,z,now,p]);
 const save=(p,id,evidence,owner=A,z=zone,now=today)=>val('select confirm_missed_prayer_promise($1,$2,$3,$4,$5,$6::jsonb)',[owner,z,now,p,id,JSON.stringify(evidence)]);
 await actor(A);
 assert.deepEqual((await list(all)).dates.map(d=>d.source_day),[date(-4),date(-5)]);
 const full=(await read(all,-4)).candidate;assert.equal(full.marks.length,5);assert.equal(full.marks[4].within_window,false);
 assert.equal((await read(strict,-4)).candidate,null);assert.equal((await read(selected,-3)).candidate.marks.length,1);
 assert.equal((await read(all,-3)).candidate,null);assert.equal((await read(selected,-7)).candidate,null);
 assert.equal((await read(selected,-1)).candidate,null);
 await assert.rejects(read(foreign,-6));await assert.rejects(read(all,-4,B));
 const rid=uuid(),saved=await save(all,rid,full);assert.equal(saved.outcome,'saved');assert.equal(saved.result.trust_delta,0);
 assert.deepEqual(await save(all,rid,full),saved);assert.equal((await read(selected,-4)).candidate,null);
 assert.equal((await save(all,uuid(),full)).outcome,'changed');
 const stale=(await read(selected,-3)).candidate;
 await db.exec('reset role');await db.query("update prayer_occurrences set marked_at=marked_at+interval '1 minute' where user_id=$1 and occurrence_date=$2",[A,date(-3)]);await actor(A);
 assert.equal((await save(selected,uuid(),stale)).outcome,'changed');
 await db.exec('reset role');assert.deepEqual(await val('select to_jsonb(s) from user_state s where user_id=$1',[A]),state);
 assert.equal(await val("select status from promises where id=$1",[all]),'active');
 await db.query("update profiles set prayer_location='{\"enabled\":false}'::jsonb where user_id=$1",[A]);await actor(A);
 assert.equal((await list(selected)).dates.length,0);
 console.log('PASS older prayer marks: full and selected, late vs in-window, prior Isha, missing/conflicting evidence, owner, exact retry, stale refusal, disabled tracking, no rewards');
}finally{await db.close();}
