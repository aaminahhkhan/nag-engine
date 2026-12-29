import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
const S=randomUUID(),R=randomUUID(),scope=randomUUID(),pair=randomUUID(),senderProof='a'.repeat(64),receiverProof='b'.repeat(64),joinProof='c'.repeat(64);
const digest=s=>createHash('sha256').update(s).digest('hex'),sealed=Buffer.alloc(50,7).toString('base64');
const invite=(id=pair,generation=0)=>({generation,pair_id:id,scope_id:scope,device_id:S,proof:senderProof,invite_hash:digest(joinProof)});
const sender=(id=pair)=>({pair_id:id,device_id:S,proof:senderProof});
const receiver=(id=pair)=>({pair_id:id,device_id:R,proof:receiverProof});
const join=(id=pair)=>({...receiver(id),join_proof:joinProof});
const publish=(sequence,message_id,blob=sealed,id=pair)=>({...sender(id),scope_id:scope,sequence,message_id,sealed:blob});
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema lifequest_private;grant usage on schema lifequest_private to authenticated;
 create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;`);
 await db.query('insert into auth.users values($1),($2)',[A,B]);
 await db.exec(await readFile(new URL('../../migrations/20261229055241_lifequest_folder_peer_connection.sql',import.meta.url),'utf8'));
 const security=(await db.query(`select
  (select relrowsecurity from pg_class where oid='lifequest_private.folder_peer_connection'::regclass) as rls,
  has_table_privilege('authenticated','lifequest_private.folder_peer_connection','SELECT') as direct_read,
  has_table_privilege('authenticated','lifequest_private.folder_peer_connection','UPDATE') as direct_update,
  has_table_privilege('service_role','lifequest_private.folder_peer_connection','SELECT') as service_read,
  has_function_privilege('anon','public.lifequest_folder_peer(uuid,text,jsonb)','EXECUTE') as anon_call,
  has_function_privilege('authenticated','public.lifequest_folder_peer(uuid,text,jsonb)','EXECUTE') as owner_call,
  (select prosecdef from pg_proc where oid='public.lifequest_folder_peer(uuid,text,jsonb)'::regprocedure) as wrapper_definer,
  (select prosecdef from pg_proc where oid='lifequest_private.lifequest_folder_peer(uuid,text,jsonb)'::regprocedure) as private_definer`)).rows[0];
 assert.deepEqual(security,{rls:true,direct_read:false,direct_update:false,service_read:false,anon_call:false,owner_call:true,wrapper_definer:false,private_definer:true});

 async function identify(who){await db.exec('reset role;set role authenticated');await db.query("select set_config('test.uid',$1,false)",[who]);}
 async function call(who,op,req={}){return (await db.query('select public.lifequest_folder_peer($1,$2,$3) r',[who,op,req])).rows[0].r;}
 const clean=r=>{for(const secret of [senderProof,receiverProof,joinProof,digest(joinProof),sealed])assert(!JSON.stringify(r).includes(secret),'status leaked private proof or ciphertext');return r;};
 await db.exec('set role anon');await assert.rejects(()=>call(A,'list'),/permission denied/);
 await identify('');await assert.rejects(()=>call(A,'list'),/account_changed/);
 await identify(A);await assert.rejects(()=>call(B,'list'),/account_changed/);
 await assert.rejects(()=>call(A,'invite',{...invite(),folder_name:'private'}),/invalid_operation/);
 await assert.rejects(()=>call(A,'invite',{...invite(),generation:'0'}),/invalid_invitation/);
 await assert.rejects(()=>call(A,'invite',{...invite(),proof:null}),/invalid_operation/);
 assert.equal((await call(A,'list')).generation,0);
 assert.equal(clean(await call(A,'invite',invite())).status,'invited');
 assert.equal((await call(A,'invite',invite(randomUUID()))).status,'changed');
 assert.equal(clean(await call(A,'status',sender())).role,'sender');
 await assert.rejects(()=>db.query('select * from lifequest_private.folder_peer_connection'),/permission denied/);
 await assert.rejects(()=>db.query("select lifequest_private.lifequest_folder_peer($1,'list','{}')",[B]),/account_changed/);
 await identify(B);assert.equal((await call(B,'join',join())).status,'unavailable');
 const bPair=randomUUID();assert.equal((await call(B,'invite',invite(bPair))).status,'invited');
 await identify(A);
 assert.equal((await call(A,'join',{...join(),join_proof:'f'.repeat(64)})).status,'unavailable');
 assert.equal((await call(A,'join',{...join(),device_id:S})).status,'unavailable');
 assert.equal((await call(A,'approve',{...sender(),receiver_id:R})).status,'unavailable');
 const message=randomUUID();assert.equal((await call(A,'publish',publish(1,message))).status,'unavailable');
 assert.equal(clean(await call(A,'join',join())).status,'requested');
 assert.equal(clean(await call(A,'join',join())).role,'receiver');
 assert.equal((await call(A,'join',{...join(),device_id:randomUUID()})).status,'unavailable');
 assert.equal((await call(A,'approve',{...receiver(),receiver_id:R})).status,'unavailable');
 assert.equal((await call(A,'publish',publish(1,message))).status,'unavailable');
 assert.equal((await call(A,'approve',{...sender(),receiver_id:randomUUID()})).status,'unavailable');
 const approved=clean(await call(A,'approve',{...sender(),receiver_id:R}));assert.equal(approved.phase,'active');assert.equal(clean(await call(A,'status',receiver())).phase,'active');
 assert.equal((await call(A,'publish',{...publish(1,message),scope_id:randomUUID()})).status,'unavailable');
 assert.equal((await call(A,'publish',{...publish(1,message),device_id:R,proof:receiverProof})).status,'unavailable');
 await assert.rejects(()=>call(A,'publish',publish(1,message,'plaintext')),/invalid_ciphertext/);
 assert.equal((await call(A,'publish',publish(2,message))).status,'changed');
 const ready=clean(await call(A,'publish',publish(1,message)));assert.equal(ready.status,'published');assert.equal(ready.message_outcome,'pending');
 assert.equal(clean(await call(A,'publish',publish(1,message))).status,'known_message');
 assert.equal((await call(A,'publish',publish(1,message,Buffer.alloc(50,5).toString('base64')))).status,'changed');
 assert.equal((await call(A,'publish',publish(2,randomUUID()))).status,'changed');
 const recvReq={...receiver(),message_id:message,sequence:1};
 assert.equal((await call(A,'receive',{...sender(),message_id:message,sequence:1})).status,'unavailable');
 assert.equal((await call(A,'receive',{...recvReq,message_id:randomUUID()})).status,'unavailable');
 assert.equal((await call(A,'receive',{...recvReq,sequence:2})).status,'unavailable');
 const consumed=await call(A,'receive',recvReq);assert.equal(consumed.status,'received');assert.equal(consumed.sealed,sealed);assert.equal(consumed.scope_id,scope);
 assert.equal((await call(A,'receive',recvReq)).status,'unavailable');
 const retry=clean(await call(A,'publish',publish(1,message)));assert.equal(retry.status,'known_message');assert.equal(retry.message_outcome,'received');
 assert.equal((await call(A,'publish',publish(2,message))).status,'changed');
 const second=randomUUID();assert.equal((await call(A,'publish',publish(2,second))).status,'published');
 await db.exec('reset role');await db.query("update lifequest_private.folder_peer_connection set pending_expires_at=now()-interval '1 second' where owner_id=$1",[A]);
 await identify(A);assert.equal((await call(A,'receive',{...receiver(),message_id:second,sequence:2})).status,'unavailable');assert.equal(clean(await call(A,'status',sender())).message_outcome,'expired');
 const third=randomUUID();assert.equal((await call(A,'publish',publish(3,third))).status,'published');
 assert.equal((await call(A,'discard',{...receiver(),message_id:third,sequence:3})).status,'unavailable');
 assert.equal(clean(await call(A,'discard',{...sender(),message_id:third,sequence:3})).message_outcome,'discarded');
 const fourth=randomUUID();assert.equal((await call(A,'publish',publish(4,fourth))).status,'published');
 assert.equal((await call(A,'revoke',{pair_id:bPair})).status,'unavailable');
 assert.equal((await call(A,'revoke',{pair_id:pair})).status,'revoked');assert.equal((await call(A,'receive',{...receiver(),message_id:fourth,sequence:4})).status,'unavailable');
 const revoked=clean(await call(A,'list'));assert.equal(revoked.status,'none');assert.equal(revoked.generation,2);
 assert.equal((await call(A,'invite',invite())).status,'changed');
 const replacement=randomUUID();assert.equal((await call(A,'invite',invite(replacement,revoked.generation))).status,'invited');
 assert.equal((await call(A,'revoke',{pair_id:pair})).status,'unavailable');assert.equal((await call(A,'status',sender())).status,'unavailable');
 await db.exec('reset role');await db.query("update lifequest_private.folder_peer_connection set expires_at=now()-interval '1 second' where owner_id=$1",[A]);
 await identify(A);assert.equal((await call(A,'join',join(replacement))).status,'unavailable');assert.equal((await call(A,'list')).status,'none');
 await identify(B);assert.equal((await call(B,'status',sender(bPair))).status,'invited');
 await db.exec('reset role');await db.query('delete from auth.users where id=$1',[A]);
 assert.equal((await db.query('select count(*)::int n from lifequest_private.folder_peer_connection where owner_id=$1',[A])).rows[0].n,0);
 await identify(A);await assert.rejects(()=>call(A,'invite',invite()),/account_changed/);
 await identify(B);assert.equal((await call(B,'list')).pair_id,bPair);
 console.log('Paired-folder SQL PASS: owner/device capability, two approvals, bounded encrypted snapshot, exact retries/sequence, expires/discard/revoke, generation CAS, account deletion and isolation.');
}finally{await db.close();}
