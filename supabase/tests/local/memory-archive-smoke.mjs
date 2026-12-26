// Full chain, disposable database only. The read-only archive must not mutate
// note storage, expiry state, revisions or any account wallet.
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000431',B='00000000-0000-4000-8000-000000000432';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const note={id:'a-note',text:'A saved preference',scope:'study',kind:'preference',updatedAt:'2026-12-10T00:00:00Z',expiresOn:null,useInChat:false};
const snapshot=owner=>val('select lifequest_memory_archive_read($1)',[owner]);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.query("update profiles set timezone='Asia/Karachi' where user_id=$1",[A]);
 await actor(A);
 assert.equal((await snapshot(A)).enabled,false);
 assert.equal((await snapshot(A)).owner_id,A);
 await assert.rejects(snapshot(B),/account_changed/);
 await assert.rejects(db.query("select * from lifequest_private.memory_sync"),/permission denied/);
 await db.exec('reset role');
 assert.equal(await val('select count(*)::int from lifequest_private.memory_sync'),0,'archive must not create state');
 const today=await val("select (now() at time zone 'Asia/Karachi')::date::text");
 const expired={...note,id:'expired',kind:'temporary',expiresOn:'2000-01-01'},todayNote={...note,id:'today',kind:'temporary',expiresOn:today};
 const stored=[note,expired,todayNote];
 await db.query('insert into lifequest_private.memory_sync(owner_id,enabled,revision,notes) values($1,true,8,$2::jsonb),($3,false,4,$4::jsonb)',[A,JSON.stringify(stored),B,JSON.stringify([{...note,id:'b-note',text:'B private'}])]);
 const before=await val('select row_to_json(m) from lifequest_private.memory_sync m where owner_id=$1',[A]);
 await actor(A);
 const expected={owner_id:A,profile_day:today,enabled:true,revision:8,notes:[note,todayNote]};
 assert.deepEqual(await snapshot(A),expected);
 assert.deepEqual(await snapshot(A),expected);
 await actor(B);
 const off=await snapshot(B);assert.equal(off.enabled,false);assert.deepEqual(off.notes,[]);assert.equal(off.owner_id,B);
 await assert.rejects(snapshot(A),/account_changed/);
 await db.exec('reset role');
 assert.deepEqual(await val('select row_to_json(m) from lifequest_private.memory_sync m where owner_id=$1',[A]),before);
 assert.equal(await val('select revision from lifequest_private.memory_sync where owner_id=$1',[B]),4);
 await db.exec('set role anon');await assert.rejects(snapshot(A),/permission denied/);
 await actor('');await assert.rejects(snapshot(A),/authentication_required/);
 console.log('Memory archive PASS: opt-in only, correct owner/day, current shared notes, expired/revoked excluded, no lazy purge or revision mutation, no anonymous/cross-owner access.');
}finally{await db.close();}
