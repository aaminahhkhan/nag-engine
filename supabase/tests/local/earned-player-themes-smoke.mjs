import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000601',B='00000000-0000-4000-8000-000000000602';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const equip=async(id,expected=null,owner=A)=>await val('select equip_lifequest_theme($1,$2,$3)',[id,expected,owner]);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await actor(A);assert.equal((await equip('plum_glow')).outcome,'locked');await assert.rejects(equip('indigo_moon',null,B),/account_changed/);await assert.rejects(db.query('update user_state set equipped_theme=$1 where user_id=$2',['plum_glow',A]),/permission denied/);
 await db.exec('reset role');await db.query('update user_state set level=3 where user_id=$1',[A]);await actor(A);
 const before=(await db.query('select xp_total,coins,trust,equipped_character,equipped_title,equipped_companion from user_state where user_id=$1',[A])).rows[0];
 assert.equal((await equip('plum_glow')).equipped_theme,'plum_glow');assert.equal((await equip('plum_glow')).outcome,'equipped');assert.equal((await equip('indigo_moon','plum_glow')).outcome,'locked');
 await db.exec('reset role');await db.query('update user_state set level=15 where user_id=$1',[A]);await actor(A);
 assert.equal((await equip('indigo_moon')).outcome,'changed');assert.equal((await equip('indigo_moon','plum_glow')).equipped_theme,'indigo_moon');
 await db.exec('reset role');await db.query('update user_state set level=2 where user_id=$1',[A]);await actor(A);assert.equal(await val('select equipped_theme from user_state where user_id=$1',[A]),'indigo_moon');assert.equal((await equip(null,'indigo_moon')).equipped_theme,null);assert.equal((await equip('plum_glow')).equipped_theme,'plum_glow');assert.deepEqual((await db.query('select xp_total,coins,trust,equipped_character,equipped_title,equipped_companion from user_state where user_id=$1',[A])).rows[0],before);
 await actor(B);assert.equal((await equip('plum_glow',null,B)).outcome,'locked');await assert.rejects(equip(null,'plum_glow',A),/account_changed/);assert.equal((await db.query('select equipped_theme from user_state where user_id=$1',[A])).rows.length,0);await db.exec('reset role;set role anon');await assert.rejects(equip('plum_glow'),/permission denied/);
 console.log('Earned themes PASS: level gates, exact retry, conflict, persistence after XP drop, no rewards, owner isolation.');
}finally{await db.close();}
