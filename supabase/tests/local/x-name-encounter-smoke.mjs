import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000491',B='00000000-0000-4000-8000-000000000492';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const encounter=async(owner,choice=null)=>await val('select public.x_name_encounter($1,$2)',[choice,owner]);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await actor(A);assert.equal((await encounter(A)).status,'unconfigured');assert.equal((await encounter(A,'fine_without')).status,'unconfigured');
 await assert.rejects(encounter(B),/account_changed/);await assert.rejects(encounter(A,'not-a-choice'),/invalid_choice/);await assert.rejects(db.query('select * from lifequest_private.x_name_content'),/permission denied/);
 await db.exec('reset role');await db.exec("insert into lifequest_private.x_name_content(real_name,minimum_level,minimum_trust) values('Fixture Only',25,75)");
 await db.query('update user_state set level=25,trust=74 where user_id=$1',[A]);await actor(A);const locked=await encounter(A,'please_tell');assert.equal(locked.status,'locked');assert.equal(locked.name,undefined);
 await db.exec('reset role');await db.query('update user_state set level=24,trust=75 where user_id=$1',[A]);await actor(A);assert.equal((await encounter(A)).status,'locked');
 await db.exec('reset role');await db.query('update user_state set level=25,trust=75 where user_id=$1',[A]);await actor(A);const ready=await encounter(A);assert.equal(ready.status,'ready');assert.equal(ready.name,undefined);assert.equal(await val('select revealed_x_name from user_state where user_id=$1',[A]),null);
 const count=await val('select count(*)::int from coin_ledger where user_id=$1',[A]);const trustCount=await val('select count(*)::int from trust_ledger where user_id=$1',[A]);const reveal=await encounter(A,'fine_without');assert.equal(reveal.name,'Fixture Only');assert.equal(reveal.choice,'fine_without');assert.deepEqual(await encounter(A,'please_tell'),reveal);assert.deepEqual(await encounter(A),reveal);
 assert.equal(await val('select count(*)::int from coin_ledger where user_id=$1',[A]),count);assert.equal(await val('select count(*)::int from trust_ledger where user_id=$1',[A]),trustCount);assert.equal(await val('select trust from user_state where user_id=$1',[A]),75);
 await db.exec('reset role');await db.query('update user_state set trust=1,level=1 where user_id=$1',[A]);await actor(A);assert.deepEqual(await encounter(A),reveal);
 await actor(B);assert.equal((await encounter(B)).status,'locked');assert.equal((await db.query('select revealed_x_name from user_state where user_id=$1',[A])).rows.length,0);await assert.rejects(encounter(A,'please_tell'),/account_changed/);
 await db.exec('reset role');await db.query('update user_state set level=25,trust=75 where user_id=$1',[B]);await actor(B);assert.equal((await encounter(B,'please_tell')).choice,'please_tell');
 await db.exec('reset role');await db.exec('delete from lifequest_private.x_name_content');await actor(A);assert.deepEqual(await encounter(A),reveal);await db.exec('reset role;set role anon');await assert.rejects(encounter(A),/permission denied/);
 console.log('X name encounter PASS: unconfigured, dual gate, no premature reveal, both choices, durable retry, owner isolation and no reward changes.');
}finally{await db.close();}
