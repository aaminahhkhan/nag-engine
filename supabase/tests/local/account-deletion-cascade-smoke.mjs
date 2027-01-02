import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072';
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
 create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;`);
 const migrations=new URL('../../migrations/',import.meta.url);
 for(const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort())
  await db.exec(await readFile(new URL(file,migrations),'utf8'));
 await db.query('insert into auth.users(id,email) values($1,$2),($3,$4)',[A,'example-a@invalid.test',B,'example-b@invalid.test']);
 const unlock=(await db.query("insert into unlock_registry(kind,name) values('feature','fictional deletion check') returning id")).rows[0].id;
 for(const owner of [A,B]){
  const task=(await db.query("insert into tasks(user_id,title,kind) values($1,'fictional','one_off') returning id",[owner])).rows[0].id;
  const occ=(await db.query("insert into task_occurrences(user_id,task_id,occurrence_date) values($1,$2,'2026-12-23') returning id",[owner,task])).rows[0].id;
  const prayer=(await db.query("insert into prayer_occurrences(user_id,prayer,occurrence_date,window_start,window_end) values($1,'fajr','2026-12-23','2026-12-23 01:00Z','2026-12-23 02:00Z') returning id",[owner])).rows[0].id;
  const promise=(await db.query("insert into promises(user_id,text,check_type) values($1,'fictional promise','vow') returning id",[owner])).rows[0].id;
  const result=(await db.query("insert into promise_results(user_id,promise_id,result_date,result) values($1,$2,'2026-12-23','kept') returning id",[owner,promise])).rows[0].id;
  await db.query("insert into vow_result_corrections(id,user_id,promise_id,result_id,result_date,review_zone,original_result,original_trust_delta,result,trust_delta,created_at) values(gen_random_uuid(),$1,$2,$3,'2026-12-23','UTC','kept',0,'broken',0,now())",[owner,promise,result]);
  const prayerPromise=(await db.query("insert into promises(user_id,text,check_type) values($1,'fictional prayer promise','prayer_linked') returning id",[owner])).rows[0].id;
  const prayerResult=(await db.query("insert into promise_results(user_id,promise_id,result_date,result) values($1,$2,'2026-12-23','kept') returning id",[owner,prayerPromise])).rows[0].id;
  await db.query("insert into prayer_promise_corrections(id,user_id,promise_id,result_id,result_date,review_day,review_zone,original_result,original_trust_delta,result,trust_delta,created_at) values(gen_random_uuid(),$1,$2,$3,'2026-12-23','2026-12-24','UTC','kept',0,'broken',0,now())",[owner,prayerPromise,prayerResult]);
  const proofPromise=(await db.query("insert into promises(user_id,text,check_type) values($1,'fictional proof promise','proof') returning id",[owner])).rows[0].id;
  const proofResult=(await db.query("insert into promise_results(user_id,promise_id,result_date,result) values($1,$2,'2026-12-23','kept') returning id",[owner,proofPromise])).rows[0].id;
  await db.query("insert into proof_promise_links(id,user_id,promise_id,result_id,review_day,review_zone,source,card_id,card_created_at,created_at) values(gen_random_uuid(),$1,$2,$3,'2026-12-23','UTC','device','fixture-proof',now(),now())",[owner,proofPromise,proofResult]);
  await db.query("insert into streak_grace_tokens(user_id,source,earned_day,earned_week,paid_cost) values($1,'gift','2026-12-23','2026-12-21',0)",[owner]);
  for(const table of ['xp_ledger','coin_ledger','trust_ledger'])await db.query(`insert into ${table}(user_id,delta,reason) values($1,1,'fictional')`,[owner]);
  await db.query("insert into events(user_id,client_event_id,type,screen,occurred_at) values($1,gen_random_uuid(),'task_created','home',now())",[owner]);
  await db.query("insert into nag_log(user_id,rule_id,line_text) values($1,'fictional','fictional')",[owner]);
  await db.query("insert into user_unlocks(user_id,unlock_id) values($1,$2)",[owner,unlock]);
  await db.query("insert into x_rewards(user_id) values($1)",[owner]);
  await db.query("insert into day_closures(user_id,date,tasks_total,tasks_done,good_day) values($1,'2026-12-22',1,0,false)",[owner]);
  await db.query("insert into task_locks(user_id,task_id,locked_until,reason) values($1,$2,now(),'fictional')",[owner,task]);
  await db.query("insert into occurrence_action_results(user_id,client_event_id,action,occurrence_id,result) values($1,gen_random_uuid(),'complete',$2,'{}')",[owner,occ]);
  await db.query("insert into prayer_action_results(user_id,client_event_id,action,prayer_occurrence_id,result) values($1,gen_random_uuid(),'mark',$2,'{}')",[owner,prayer]);
  await db.query("insert into prayer_daily_locks(user_id,occurrence_date) values($1,'2026-12-23')",[owner]);
  await db.query("insert into focus_reward_sessions(user_id,id,duration_minutes,starts_at) values($1,gen_random_uuid(),15,now())",[owner]);
  await db.query("insert into guest_task_import_receipts(user_id,import_id,task_id,occurrence_id) values($1,gen_random_uuid(),$2,$3)",[owner,task,occ]);
  await db.query("insert into lifequest_private.guest_import_review_receipts(user_id,import_id,task_id,occurrence_id,request_payload) values($1,gen_random_uuid(),$2,$3,'{}')",[owner,task,occ]);
  await db.query("insert into lifequest_private.reviewed_promise_creation(user_id,request_id,payload,result) values($1,gen_random_uuid(),'{}','{}')",[owner]);
  await db.query("insert into reviewed_task_creation_receipts(user_id,request_id,review,result) values($1,gen_random_uuid(),'{}','{}')",[owner]);
  await db.query("insert into one_off_edit_receipts(user_id,request_id,review,result) values($1,gen_random_uuid(),'{}','{}')",[owner]);
  await db.query("insert into lifequest_private.routine_stop_receipts(user_id,request_id,review,result) values($1,gen_random_uuid(),'{}','{}')",[owner]);
  await db.query("insert into agenda_schedule_receipts(user_id,request_id,review,result) values($1,gen_random_uuid(),'{}','{}')",[owner]);
  await db.query("insert into chat_task_batch_receipts(user_id,request_id,request_fingerprint,result_ids) values($1,gen_random_uuid(),decode('abcd','hex'),array[$2::uuid])",[owner,task]);
  await db.query("insert into toggle_lock_receipts(user_id,trigger_event_id,occurrence_id,revert_event_id,result) values($1,gen_random_uuid(),$2,gen_random_uuid(),'{}')",[owner,occ]);
  await db.query("insert into cooldown_action_results(user_id,client_event_id,reason,cooldown_until,result) values($1,gen_random_uuid(),'fictional',now(),'{}')",[owner]);
  await db.query("insert into lifequest_private.offline_status_receipts(user_id,request_id,request,result) values($1,gen_random_uuid(),'{}','{}')",[owner]);
  await db.query("insert into lifequest_private.passive_nag_claims(user_id,claim_id,rule_id,reminder_key,profile_day,claimed_at) values($1,gen_random_uuid(),'B6_morning_review','morning-review/2026-12-23','2026-12-23',now())",[owner]);
  await db.query("insert into lifequest_private.memory_sync(owner_id,enabled) values($1,true)",[owner]);
  await db.query("insert into lifequest_private.folder_handoff(owner_id,token_hash,sealed,expires_at) values($1,repeat('a',64),repeat('A',40),now()+interval '10 minutes')",[owner]);
  await db.query("insert into lifequest_private.folder_peer_connection(owner_id,generation,phase,pair_id,scope_id,sender_device,sender_hash,receiver_device,receiver_hash,expires_at,last_sequence,last_message,last_digest,last_outcome,sealed,pending_expires_at) values($1,1,'active',gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),repeat('a',64),gen_random_uuid(),repeat('b',64),now()+interval '90 days',1,gen_random_uuid(),repeat('c',64),'pending',repeat('A',40),now()+interval '10 minutes')",[owner]);
  await db.query("insert into lifequest_private.achievement_backup_state(user_id,revision) values($1,1)",[owner]);
  await db.query("insert into lifequest_private.achievement_backups(user_id,id,card) values($1,'fictional-proof',jsonb_build_object('id','fictional-proof','title','fictional'))",[owner]);
  await db.query("insert into task_carry_forward_receipts(user_id,source_task_id,source_occurrence_id,successor_task_id,successor_occurrence_id,source_day,target_day,review_zone,reviewed_title,reviewed_effort,reviewed_important) values($1,$2,$3,gen_random_uuid(),gen_random_uuid(),'2026-12-22','2026-12-23','UTC','fictional original',2,false)",[owner,task,occ]);
  await db.query("insert into task_history_corrections(id,user_id,occurrence_id,task_id,source_day,review_day,review_zone,reviewed_title,original_status,reported_status,revision,created_at) values(gen_random_uuid(),$1,$2,$3,'2026-12-23','2026-12-24','UTC','fictional','pending','done',1,now())",[owner,occ,task]);
  await db.query("insert into lifequest_private.profile_timezone_changes(user_id,request_id,reviewed_revision,old_zone,new_zone,applied_at,result) values($1,gen_random_uuid(),repeat('a',32),'UTC','Asia/Karachi',now(),'{}')",[owner]);
 }
 const fks=(await db.query(`select ns.nspname as schema,cl.relname as table,att.attname as owner_column,c.confdeltype as delete_action
 from pg_constraint c join pg_class cl on cl.oid=c.conrelid join pg_namespace ns on ns.oid=cl.relnamespace
 join pg_attribute att on att.attrelid=cl.oid and att.attnum=c.conkey[1]
 where c.contype='f' and c.confrelid='auth.users'::regclass order by ns.nspname,cl.relname`)).rows;
 const count=async(spec,owner)=>{
  for(const name of [spec.schema,spec.table,spec.owner_column])assert.match(name,/^[a-z_]+$/);
  return (await db.query(`select count(*)::int n from "${spec.schema}"."${spec.table}" where "${spec.owner_column}"=$1`,[owner])).rows[0].n;
 };
 assert(fks.length>=25,'All currently owned tables must be included');
 const bCounts=[];
 for(const spec of fks){
  assert.equal(spec.delete_action,'c',spec.table+' must cascade from auth.users');
  assert(await count(spec,A)>0,spec.table+' was not seeded');
  const countB=await count(spec,B);assert(countB>0);bCounts.push(countB);
 }
 await db.query('delete from auth.users where id=$1',[A]);
 for(const [i,spec] of fks.entries()){
  assert.equal(await count(spec,A),0,spec.table+' leaked a deleted account record');
  assert.equal(await count(spec,B),bCounts[i],spec.table+' changed another account');
 }
 assert.equal((await db.query("select count(*)::int n from unlock_registry where id=$1",[unlock])).rows[0].n,1);
 assert.equal((await db.query('select count(*)::int n from auth.users where id=$1',[B])).rows[0].n,1);
 console.log('Full migration chain deletion cascade PASS: seeded and checked '+fks.length+' owner tables including private memory, receipt/ledger, rewards and both accounts; global registry untouched.');
}finally{await db.close();}
