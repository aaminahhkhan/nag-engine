import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000391',B='00000000-0000-4000-8000-000000000392';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await actor(A);
 assert.equal(await val('select morning_review_time::text from profiles where user_id=$1',[A]),null);
 await db.query("update profiles set morning_review_time='08:30' where user_id=$1",[A]);
 assert.equal(await val('select morning_review_time::text from profiles where user_id=$1',[A]),'08:30:00');
 for(const value of ['24:00','08:30:01'])await assert.rejects(db.query('update profiles set morning_review_time=$2::time where user_id=$1',[A,value]),/morning_review_clock_minute/i);
 assert.equal(await val('select morning_review_time::text from profiles where user_id=$1',[A]),'08:30:00');
 await actor(B);
 assert.equal(await val('select morning_review_time::text from profiles where user_id=$1',[B]),null);
 assert.equal((await db.query("update profiles set morning_review_time='07:00' where user_id=$1 returning user_id",[A])).rows.length,0);
 await db.exec('reset role;set role anon');
 await assert.rejects(db.query("update profiles set morning_review_time='09:00' where user_id=$1",[A]),/permission denied/i);
 await actor(A);await db.query('update profiles set morning_review_time=null where user_id=$1',[A]);
 assert.equal(await val('select morning_review_time::text from profiles where user_id=$1',[A]),null);
 assert.equal(await val("select count(*)::int from events where type='day_closed'"),0);
 console.log('Morning check-in preference PASS: off by default, valid chosen wall minute, invalid/anon denied, isolated owner, clear without day closure.');
}finally{await db.close();}
