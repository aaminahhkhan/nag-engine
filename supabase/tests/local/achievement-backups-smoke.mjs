import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000511',B='00000000-0000-4000-8000-000000000512';
const photo='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX9sAAAAASUVORK5CYII=';
const make=id=>({id,title:'Fictional achievement '+id,note:'Private fictional note',createdAt:'2026-12-23T10:15:00.000Z',photo:{mime:'image/png',base64:photo}});
const val=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const actor=async uid=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[uid]);await db.exec('set role authenticated');};
const list=owner=>val('select lifequest_achievement_backups($1)',[owner]);
const save=(owner,rev,card)=>val('select lifequest_save_achievement_backup($1,$2::bigint,$3::jsonb)',[owner,rev,JSON.stringify(card)]);
const read=(owner,id,token)=>val('select lifequest_read_achievement_backup($1,$2,$3)',[owner,id,token]);
const del=(owner,rev,id,token)=>val('select lifequest_remove_achievement_backup($1,$2::bigint,$3,$4)',[owner,rev,id,token]);
const exp=owner=>val('select lifequest_achievement_backup_archive($1)',[owner]);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@sample.invalid'),($2,'b@sample.invalid')",[A,B]);
 const before=await val("select jsonb_agg(to_jsonb(s) order by user_id) from user_state s");
 await actor(A);assert.deepEqual(await list(A),{owner_id:A,revision:0,used_bytes:0,rows:[]});
 await assert.rejects(list(B),/account_changed/);
 for(const bad of [{...make('bad'),photo:{mime:'image/jpeg',base64:photo}},{...make('bad'),otherPath:'/private'},{...make('bad'),createdAt:'2026-02-30T00:00:00.000Z'},{...make('bad'),title:''}]){
  await assert.rejects(save(A,0,bad),/invalid_achievement/);
 }
 const one=make('one'),receipt=await save(A,0,one);assert.equal(receipt.outcome,'saved');assert.equal(receipt.revision,1);
 assert.equal((await save(A,0,one)).outcome,'already_saved');assert.equal((await save(A,1,{...one,note:'Different'})).outcome,'conflict');
 const l=await list(A);assert.equal(l.rows.length,1);assert.equal(l.rows[0].token,receipt.token);
 assert(!JSON.stringify(l).includes(photo));assert(!JSON.stringify(l).includes(one.note));
 assert.deepEqual((await read(A,'one',receipt.token)).card,one);
 assert.equal((await read(A,'one',crypto.randomUUID())).outcome,'not_found');
 assert.deepEqual((await exp(A)).rows[0].card,one);
 await assert.rejects(db.query('select * from lifequest_private.achievement_backups'),/permission denied/);
 await actor(B);assert.deepEqual((await list(B)).rows,[]);assert.equal((await read(B,'one',receipt.token)).outcome,'not_found');
 await assert.rejects(read(A,'one',receipt.token),/account_changed/);
 const b=await save(B,0,make('other'));assert.equal(b.outcome,'saved');
 await actor(A);assert.equal((await del(A,0,'one',receipt.token)).outcome,'stale');
 assert.equal((await del(A,1,'one',crypto.randomUUID())).outcome,'stale');
 assert.equal((await del(A,1,'one',receipt.token)).outcome,'removed');
 assert.equal((await del(A,1,'one',receipt.token)).outcome,'already_removed');
 assert.equal((await save(A,0,one)).outcome,'stale','late recalled upload after delete must not resurrect');
 assert.equal((await list(A)).rows.length,0);
 const again=await save(A,2,one);assert.equal(again.outcome,'saved');assert.notEqual(again.token,receipt.token);
 assert.equal((await del(A,3,'one',receipt.token)).outcome,'stale');
 let rev=3;
 for(let i=1;i<20;i++){const result=await save(A,rev,make('card-'+i));assert.equal(result.outcome,'saved');rev=result.revision}
 assert.equal((await save(A,rev,make('over-limit'))).outcome,'quota');
 assert.equal((await list(A)).rows.length,20);
 // The separate byte quota is enforced even before reaching 20 cards.
 await actor(B);
 let revB=1;
 const bigPhoto='iVBORw0KGgoA'+'A'.repeat(1199888);
 for(let i=0;i<4;i++){
  const item={...make('large-'+i),photo:{mime:'image/png',base64:bigPhoto}};
  const result=await save(B,revB,item);assert.equal(result.outcome,'saved');revB=result.revision;
 }
 const almost={...make('large-next'),photo:{mime:'image/png',base64:'iVBORw0KGgoA'+'A'.repeat(1199988)}};
 // Four large photos + the original small memory fit; the fifth large record
 // reaches the 6 MB encoded cap once its metadata is included.
 const byteResult=await save(B,revB,almost);assert.equal(byteResult.outcome,'quota');
 assert.equal((await list(B)).rows.length,5);
 await db.exec('reset role');assert.deepEqual(await val("select jsonb_agg(to_jsonb(s) order by user_id) from user_state s"),before);
 await db.exec('set role anon');await assert.rejects(list(A),/permission denied/);await db.exec('reset role');
 await db.query('delete from auth.users where id=$1',[A]);
 assert.equal(await val('select count(*)::int from lifequest_private.achievement_backups where user_id=$1',[A]),0);
 assert.equal(await val('select count(*)::int from lifequest_private.achievement_backup_state where user_id=$1',[A]),0);
 assert.equal(await val('select count(*)::int from lifequest_private.achievement_backups where user_id=$1',[B]),5);
 console.log('Private proof backup PASS: exact owner/revision/immutable upload, no metadata photo disclosure, private read, stale delete/re-upload prevention, quota, reward invariance and account cascade.');
}finally{await db.close()}
