import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',hash='a'.repeat(64),other='b'.repeat(64),sealed=Buffer.alloc(50,7).toString('base64');
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema lifequest_private;grant usage on schema lifequest_private to authenticated;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;`);
 await db.query('insert into auth.users values($1),($2)',[A,B]);
 await db.exec(await readFile(new URL('../../migrations/20261228232200_encrypted_folder_handoff.sql',import.meta.url),'utf8'));
 async function identify(who){await db.exec('reset role;set role authenticated');await db.query("select set_config('test.uid',$1,false)",[who]);}
 async function call(who,op,h=null,blob=null,offerId=null){return (await db.query('select public.lifequest_folder_handoff($1,$2,$3,$4,$5) r',[who,op,h,blob,offerId])).rows[0].r;}
 await db.exec('set role anon');await assert.rejects(()=>call(A,'status'),/permission denied/);
 await identify('');await assert.rejects(()=>call(A,'status'),/account_changed/);
 await identify(A);await assert.rejects(()=>call(B,'status'),/account_changed/);
 await assert.rejects(()=>call(A,'create',hash,'plaintext'),/invalid_ciphertext/);
 await assert.rejects(()=>call(A,'create','short',sealed),/invalid_code/);
 await assert.rejects(()=>call(A,'status','bad'),/invalid_operation/);
 const create=await call(A,'create',hash,sealed);
 assert.equal(create.status,'created');assert.equal(create.matches_code,true);assert(!('sealed'in create));
 assert.equal((await call(A,'create',other,sealed)).offer_id,create.offer_id);
 const status=await call(A,'status');assert.equal(status.offer_id,create.offer_id);assert.equal(status.matches_code,false);assert(!('sealed'in status));assert(!('token_hash'in status));assert.equal((await call(A,'status',hash)).matches_code,true);
 await assert.rejects(()=>db.query('select * from lifequest_private.folder_handoff'),/permission denied/);
 await assert.rejects(()=>db.query("select lifequest_private.lifequest_folder_handoff($1,'status')",[B]),/account_changed/);
 await identify(B);assert.equal((await call(B,'claim',hash)).status,'unavailable');
 const own=await call(B,'create',hash,sealed);assert.equal(own.status,'created');
 await identify(A);assert.equal((await call(A,'revoke',null,null,own.offer_id)).status,'unavailable');
 assert.equal((await call(A,'claim',other)).status,'unavailable');
 assert.equal((await call(A,'claim',hash)).sealed,sealed);
 assert.equal((await call(A,'claim',hash)).status,'unavailable');
 assert.equal((await call(A,'create',hash,sealed)).status,'created');
 await db.exec('reset role');await db.query("update lifequest_private.folder_handoff set expires_at=now()-interval '1 sec' where owner_id=$1",[A]);
 await identify(A);assert.equal((await call(A,'claim',hash)).status,'unavailable');
 const replacement=await call(A,'create',hash,sealed);assert.equal(replacement.status,'created');
 assert.equal((await call(A,'revoke',null,null,replacement.offer_id)).status,'revoked');assert.equal((await call(A,'status')).status,'unavailable');
 await identify(B);assert.equal((await call(B,'status')).offer_id,own.offer_id);
 await db.exec('reset role');await db.query('delete from auth.users where id=$1',[B]);
 assert.equal((await db.query('select count(*)::int n from lifequest_private.folder_handoff')).rows[0].n,0);
 console.log('Encrypted handoff SQL PASS: anonymous/foreign denial, one pending, expiry, exact claim/revoke, no direct read, owner deletion.');
}finally{await db.close();}
