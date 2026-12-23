import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',I='00000000-0000-4000-8000-000000000073',J='00000000-0000-4000-8000-000000000074',K='00000000-0000-4000-8000-000000000075';
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
 create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;`);
 const migrations=new URL('../../migrations/',import.meta.url);
 for(const file of (await readdir(migrations)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(file,migrations),'utf8'));
 await db.query('insert into auth.users(id,email) values($1,$2),($3,$4)',[A,'guest-a@invalid.test',B,'guest-b@invalid.test']);
 await db.query("update profiles set timezone='UTC',onboarded_at=now() where user_id in ($1,$2)",[A,B]);
 const today=(await db.query("select (public._now() at time zone 'UTC')::date::text as day")).rows[0].day;
 const tomorrow=(await db.query("select ((public._now() at time zone 'UTC')::date+1)::text as day")).rows[0].day;
 const yesterday=(await db.query("select ((public._now() at time zone 'UTC')::date-1)::text as day")).rows[0].day;
 const identify=async(id,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('test.uid',$1,false)",[id])};
 const run=async(owner=A,id=I,title='Offline exam',reviewDay=today,kind='one_off',recurrence=null,day=tomorrow)=>(await db.query("select public.import_guest_plan_v2($1,'UTC',$2::date,$3,$4,$5,3::smallint,true,'19:30',45,$6::jsonb,$7::date) as result",[owner,reviewDay,id,title,kind,recurrence?JSON.stringify(recurrence):null,day])).rows[0].result;
 const payload={title:'Offline exam',kind:'one_off',effort:3,important:true,schedule_time:'19:30:00',duration_min:45,recurrence:null,occurrence_date:tomorrow};
 const status=async(owner=A,id=I,request=payload)=>(await db.query('select public.check_guest_plan_import_v2($1,$2,$3::jsonb) as result',[owner,id,JSON.stringify(request)])).rows[0].result;
 await identify(A,'anon');await assert.rejects(run,/permission denied/);
 await identify(A);assert.equal((await status()).status,'not_found');
 await assert.rejects(()=>run(B),/account_changed/);await assert.rejects(()=>run(A,I,'Offline exam',yesterday),/calendar changed/);
 const saved=await run();assert.equal(saved.imported,true);assert.equal(saved.owner_id,A);assert.equal(saved.import_id,I);assert.deepEqual(saved.request,payload);
 const retry=await run(A,I,'Offline exam',yesterday);assert.equal(retry.imported,false);assert.equal(retry.task_id,saved.task_id);
 assert.equal((await status()).status,'confirmed');await assert.rejects(()=>run(A,I,'Changed offline exam'),/review_changed/);
 assert.equal((await status(A,I,{...payload,title:'Changed'})).status,'changed');
 // A canonical deletion cannot erase the v2 receipt and accidentally mint a second task.
 await db.exec('reset role');await db.query('delete from tasks where id=$1',[saved.task_id]);
 await identify(A);assert.equal((await run()).task_id,saved.task_id);assert.equal((await status()).status,'confirmed');
 await assert.rejects(()=>db.query("select * from import_reviewed_guest_task('UTC',$1::date,$2,'Offline exam','one_off',3::smallint,true,'19:30',45,null,$3::date)",[today,I,tomorrow]),/exact_receipt_requires_current_client/);
 await assert.rejects(()=>db.query("select * from import_guest_task($1,'Offline exam','one_off',3::smallint,true,'19:30',45,null,$2::date)",[I,tomorrow]),/exact_receipt_requires_current_client/);
 const routine=await run(A,J,'Read',today,'routine',{days:[1,3,5]},tomorrow);
 assert.equal(routine.request.occurrence_date,tomorrow);assert.deepEqual(routine.request.recurrence,{days:[1,3,5]});
 await db.exec('reset role');assert.equal((await db.query('select routine_start_date::text as d from tasks where id=$1',[routine.task_id])).rows[0].d,tomorrow);await identify(A);
 // Old ID-only import: no assumption, and no duplicate.
 await db.query("select * from import_reviewed_guest_task('UTC',$1::date,$2,'Old task','one_off',3::smallint,true,'19:30',45,null,$3::date)",[today,K,tomorrow]);
 await assert.rejects(()=>run(A,K,'Old task'),/legacy_receipt_requires_review/);assert.equal((await status(A,K)).status,'legacy');
 await identify(B);assert.equal((await status(B,I)).status,'not_found');const other=await run(B);assert.notEqual(other.task_id,saved.task_id);assert.equal(other.owner_id,B);
 await assert.rejects(()=>status(A),/account_changed/);
 await db.exec('reset role');
 assert.equal((await db.query('select count(*)::int n from lifequest_private.guest_import_review_receipts')).rows[0].n,3);
 const counts=(await db.query('select (select count(*)::int from tasks) tasks,(select coalesce(sum(xp_awarded),0)::int from task_occurrences) xp,(select coalesce(sum(coins_awarded),0)::int from task_occurrences) coins')).rows[0];
 assert.deepEqual(counts,{tasks:3,xp:0,coins:0});
 console.log('Exact guest import PASS: account/date, immutable exact payload, old receipt fail-closed, canonical deletion retry no duplicate, selected weekdays and zero fabricated rewards.');
}finally{await db.close();}
