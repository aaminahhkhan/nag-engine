import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000781',B='00000000-0000-4000-8000-000000000782';
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const uuid=()=>val('select gen_random_uuid()');
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);
 await db.exec("update profiles set timezone='UTC',onboarded_at=now()");
 await actor(A);
 const day=await val("select (public._now() at time zone 'UTC')::date::text");
 const create=(uid,request,text)=>val("select create_reviewed_promise($1,'UTC',$2::date,$3,$4,'proof','{\"proof_goal\":\"photo_note\"}'::jsonb)",[uid,day,request,text]);
 const req=await uuid();const p=await create(A,req,'Document my demo');assert(p.ok);assert.equal((await create(A,req,'Document my demo')).replayed,true);
 assert.equal((await create(A,await uuid(),'Document my demo')).reason,'duplicate_check');
 const second=await create(A,await uuid(),'Show my next milestone');assert(second.ok);
 await assert.rejects(create(B,await uuid(),'Not my proof'),/account_changed/);
 const originalState=(await db.query('select xp_total,coins,trust from user_state')).rows[0];
 const start=(await db.query('select starts_at from promises where id=$1',[p.promise_id])).rows[0].starts_at;
 const secondStart=(await db.query('select starts_at from promises where id=$1',[second.promise_id])).rows[0].starts_at;
 // The same evidence must be eligible for both promise windows before we
 // specifically test the duplicate-evidence guard (slow CI can separate starts).
 const created=new Date(Math.max(Date.parse(start),Date.parse(secondStart))+1000).toISOString();
 const badDate=new Date(Date.parse(start)-1000).toISOString();
 const link=(owner,promise,request,source,id,date,token=null)=>val("select complete_proof_promise($1,'UTC',$2::date,$3,$4,$5,$6,$7::timestamptz,$8)",[owner,day,promise,request,source,id,date,token]);
 const linkReq=await uuid();await assert.rejects(link(B,p.promise_id,linkReq,'device','local-proof',created),/account_changed/);
 await assert.rejects(link(A,p.promise_id,linkReq,'device','local-proof',badDate),/proof_memory_date_changed/);
 await assert.rejects(val("select record_promise_result($1,'kept',$2::date)",[p.promise_id,day]),/Checkable promises require saved evidence/);
 const linkReceipt=await link(A,p.promise_id,linkReq,'device','local-proof',created);assert.equal(linkReceipt.source,'device');
 assert.equal(linkReceipt.card_id,'local-proof');assert.equal(linkReceipt.replayed,false);
 assert.equal((await link(A,p.promise_id,linkReq,'device','local-proof',created)).replayed,true);
 await assert.rejects(link(A,p.promise_id,linkReq,'device','different-proof',created),/review_request_reused/);
 await assert.rejects(link(A,second.promise_id,await uuid(),'device','local-proof',created),/proof_already_linked/);
 assert.equal(await val('select status from promises where id=$1',[p.promise_id]),'kept');
 assert.equal(await val('select trust_delta from promise_results where promise_id=$1',[p.promise_id]),0);
 const privateCard={id:'account-proof',title:'Private memory title',note:'Private photo note',createdAt:new Date(Date.parse(secondStart)+1000).toISOString(),photo:{mime:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg=='}};
 let revision=0;
 for(let i=1;i<=17;i++){
  const similar={...privateCard,id:'account-proof-'+String(i).padStart(2,'0'),note:'Exact distinct private note '+i};
  const stored=await val('select lifequest_save_achievement_backup($1,$2,$3::jsonb)',[A,revision,JSON.stringify(similar)]);assert.equal(stored.outcome,'saved');revision=stored.revision;
 }
 const backup=await val('select lifequest_save_achievement_backup($1,$2,$3::jsonb)',[A,revision,JSON.stringify(privateCard)]);assert.equal(backup.outcome,'saved');
 const library=await val('select lifequest_achievement_backups($1)',[A]);assert.equal(library.rows.length,18);assert.equal(library.rows.filter(r=>r.title===privateCard.title).length,18);
 assert(library.rows.every(r=>!('note' in r)&&!('photo' in r)));
 const selected=await val('select lifequest_read_achievement_backup($1,$2,$3)',[A,privateCard.id,backup.token]);assert.deepEqual(selected.card,privateCard);
 const unrelated=library.rows.find(r=>r.id!=='account-proof');
 await assert.rejects(link(A,second.promise_id,await uuid(),'backup',privateCard.id,privateCard.createdAt,unrelated.token),/proof_backup_changed/);

 await assert.rejects(link(A,second.promise_id,await uuid(),'backup',privateCard.id,privateCard.createdAt,await uuid()),/proof_backup_changed/);
 const backupLink=await link(A,second.promise_id,await uuid(),'backup',privateCard.id,privateCard.createdAt,backup.token);
 assert.equal(backupLink.source,'backup');assert.equal(backupLink.card_id,privateCard.id);
 assert(!JSON.stringify(backupLink).includes('Private memory')&&!JSON.stringify(backupLink).includes(privateCard.photo.base64));
 assert.deepEqual((await db.query('select xp_total,coins,trust from user_state')).rows[0],originalState);
 const removed=await val('select lifequest_remove_achievement_backup($1,$2,$3,$4)',[A,backup.revision,privateCard.id,backup.token]);assert.equal(removed.outcome,'removed');
 assert.equal(await val('select count(*)::int from proof_promise_links'),2);
 await assert.rejects(db.query("update proof_promise_links set card_id='forged' where id=$1",[linkReq]),/permission denied/);
 await actor(B);assert.equal(await val('select count(*)::int from proof_promise_links'),0);
 const other=await create(B,await uuid(),'My proof');await assert.rejects(link(B,other.promise_id,await uuid(),'backup',privateCard.id,privateCard.createdAt,backup.token),/proof_backup_changed|proof_memory_date_changed/);
 assert.equal(await val('select count(*)::int from proof_promise_links'),0);
 console.log('Proof promises PASS: explicit device attestation and selected private backup, exact owner/date/idempotence, no reuse, no photo or reward, original reference retained after copy deletion.');
}finally{await db.close();}
