import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const A=crypto.randomUUID(),B=crypto.randomUUID(),uid=()=>crypto.randomUUID(),zone='UTC';
const val=async(sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const actor=async owner=>{await db.exec('reset role');await db.query("select set_config('test.uid',$1,false)",[owner]);await db.exec('set role authenticated')};
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;");
 const dir=new URL('../../migrations/',import.meta.url);
 for(const f of (await readdir(dir)).filter(f=>f.endsWith('.sql')).sort())await db.exec(await readFile(new URL(f,dir),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'a@example.invalid'),($2,'b@example.invalid')",[A,B]);await db.exec("update profiles set timezone='UTC',onboarded_at=now() where user_id in (select id from auth.users)");
 const today=await val("select (public._now() at time zone 'UTC')::date::text"),shift=n=>new Date(Date.parse(today+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
 const target=shift(20),routineDay=shift(22),title='Read Kotlin';
 const read=async(owner,day,name=title,claimOwner=owner)=>{await actor(owner);return val('select check_learning_task_day($1,$2,$3::date,$4::date,$5)',[claimOwner,zone,today,day,name]);};
 const draft={title,kind:'one_off',effort:2,important:false,duration:25,clock:null,days:null,target_day:target,distinct_title:true};
 const save=async(owner,id,review=draft,claimOwner=owner)=>{await actor(owner);return val('select save_reviewed_learning_task_creation($1,$2,$3::date,$4,$5::jsonb)',[claimOwner,zone,today,id,review]);};
 assert.equal((await read(A,target)).outcome,'clear');assert.equal((await read(B,target)).outcome,'clear');await assert.rejects(read(B,target,title,A),/account_changed/);
 const r=uid(),first=await save(A,r);assert.equal(first.outcome,'saved');assert.deepEqual(first.review.task,draft);assert.deepEqual(await save(A,r),first);
 await assert.rejects(save(A,r,{...draft,duration:35}),/request_identity_changed/);await assert.rejects(save(B,r,draft,A),/account_changed/);
 const dupId=uid(),dup=await save(A,dupId,{...draft,title:'  READ   Kotlin  '});assert.equal(dup.outcome,'duplicate');assert.deepEqual(await save(A,dupId,{...draft,title:'  READ   Kotlin  '}),dup);
 assert.equal((await read(A,target,'read   kotlin')).saved,1);assert.equal((await read(B,target)).outcome,'clear');
 const b=await save(B,uid());assert.equal(b.outcome,'saved');
 // Routine is projected long beyond the 7-day materialization horizon.
 const routineId=uid(),weekday=new Date(routineDay+'T00:00:00Z').getUTCDay()||7;
 await db.exec('reset role');await db.query("insert into tasks(id,user_id,title,kind,recurrence,routine_start_date,duration_min) values($1,$2,'Read Kotlin','routine',$3::jsonb,$4::date,20)",[routineId,A,{days:[weekday]},today]);
 const projected=await read(A,routineDay);assert.equal(projected.saved,0);assert.equal(projected.planned,1);
 const skipped=await save(A,uid(),{...draft,target_day:routineDay});assert.equal(skipped.outcome,'duplicate');
 await db.exec('reset role');assert.equal(await val("select count(*)::int from task_occurrences where task_id=$1",[routineId]),0);
 // Archived tasks don't block deliberate new planning.
 await db.query("update tasks set archived_at=now() where id=$1",[routineId]);assert.equal((await read(A,routineDay)).outcome,'clear');
 const cancel=uid();await actor(A);const canceled=await val('select cancel_reviewed_task_creation($1,$2,$3::date,$4,$5::jsonb)',[A,zone,today,cancel,{...draft,target_day:shift(24)}]);
 assert.equal(canceled.outcome,'cancelled');assert.deepEqual(await save(A,cancel,{...draft,target_day:shift(24)}),canceled);
 await actor(A);assert.deepEqual(await val('select reviewed_task_creation_status($1,$2)',[A,r]),first);assert.deepEqual(await val('select reviewed_task_creation_status($1,$2)',[A,dupId]),dup);
 await db.exec('reset role');assert.equal(await val("select count(*)::int from tasks where user_id=$1 and kind='one_off'",[A]),1);assert.equal(await val("select coins from user_state where user_id=$1",[A]),0);assert.equal(await val("select has_function_privilege('authenticated','lifequest_private.learning_task_day_counts(uuid,date,text,text)','execute')"),false);
 console.log('Learning dated task SQL PASS: exact title/day, separate owner, future projected routine, atomic duplicate refusal, exact save/status/cancel/retry and no routine materialization or rewards.');
}finally{await db.close()}
