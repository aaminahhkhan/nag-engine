import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw new Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href),db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),now='2026-12-23T10:00:00Z';
try{
 await db.exec(`
   create role anon;create role authenticated;create role service_role;create schema auth;
   create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
   create table auth.users(id uuid primary key);insert into auth.users values('${A}'),('${B}');
   create function public._now() returns timestamptz language sql stable as $$select current_setting('test.now')::timestamptz$$;
   select set_config('test.now','${now}',false);
   create table public.profiles(user_id uuid primary key,nags_enabled boolean,timezone text);
   insert into public.profiles values('${A}',true,'UTC'),('${B}',true,'UTC');
   create table public.user_state(user_id uuid primary key,cooldown_until timestamptz,xp_total int,coins int,level int);
   insert into public.user_state values('${A}',null,0,0,1),('${B}',null,0,0,1);
   create table public.tasks(id uuid primary key,user_id uuid);
   create table public.task_occurrences(id uuid primary key,user_id uuid,task_id uuid,occurrence_date date,status text,completed_at timestamptz,xp_awarded int,coins_awarded int);
   create table public.config(key text primary key,value jsonb);insert into public.config values('edit_window_days','7'),('level_xp_base','100');
   create table public.xp_ledger(user_id uuid,delta int,reason text,ref_type text,ref_id uuid);
   create table public.coin_ledger(user_id uuid,delta int,reason text,ref_type text,ref_id uuid);
   create table public.task_locks(user_id uuid,task_id uuid,locked_until timestamptz,reason text,primary key(user_id,task_id));
   create table public.occurrence_action_results(user_id uuid,client_event_id uuid,action text,occurrence_id uuid,result jsonb,primary key(user_id,client_event_id));
   create table public.events(id uuid primary key default gen_random_uuid(),user_id uuid,client_event_id uuid,type text,payload jsonb,screen text,occurred_at timestamptz,received_at timestamptz default now(),unique(user_id,client_event_id));
 `);
 const source=await readFile(new URL('../../migrations/20261129000000_dev_clock_t1.sql',import.meta.url),'utf8');
 for(const name of ['uncomplete_occurrence','apply_task_lock']){
   const sql=source.match(new RegExp('create or replace function public\\.'+name+'\\([\\s\\S]*?\\$function\\$;'))?.[0];assert(sql);await db.exec(sql);
 }
 await db.exec(await readFile(new URL('../../migrations/20261223094000_atomic_toggle_lock.sql',import.meta.url),'utf8'));
 async function seed(base,count=6,owner=A){
   const task=id(base),occ=id(base+1);
   await db.query('insert into tasks values($1,$2)',[task,owner]);
   const trigger=id(base+10+count-1),at=new Date(Date.parse(now)-1000).toISOString();
   await db.query("insert into task_occurrences values($1,$2,$3,'2026-12-23','done',$4,10,3)",[occ,owner,task,at]);
   await db.query("insert into xp_ledger values($1,10,'task_completed','task_occurrence',$2)",[owner,occ]);
   await db.query("insert into coin_ledger values($1,3,'task_completed','task_occurrence',$2)",[owner,occ]);
   for(let i=0;i<count;i++){
    const event=id(base+10+i),eventAt=new Date(Date.parse(at)-(count-1-i)*1000).toISOString(),complete=(count-1-i)%2===0;
    await db.query("insert into occurrence_action_results values($1,$2,$3,$4,'{}')",[owner,event,complete?'complete':'uncomplete',occ]);
    await db.query("insert into events(user_id,client_event_id,type,payload,screen,occurred_at) values($1,$2,$3,$4::jsonb,'tasks',$5)",[owner,event,complete?'task_completed':'task_uncompleted',JSON.stringify({occurrence_id:occ}),eventAt]);
   }
   return {task,occ,trigger,revert:id(base+30),owner};
 }
 const one=await seed(100),broken=await seed(200),tooFew=await seed(300,2),stale=await seed(400);
 const identify=async(owner,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('test.uid',$1,false)",[owner])};
 const call=async(r,owner=r.owner)=>(await db.query('select public.apply_owned_toggle_lock($1,$2,$3,$4) as r',[owner,r.trigger,r.occ,r.revert])).rows[0].r;
 const state=async r=>{await db.exec('reset role');return (await db.query('select status,xp_awarded,coins_awarded from task_occurrences where id=$1',[r.occ])).rows[0];};
 await identify(B);await assert.rejects(call(one),/does not own/);
 await identify(A,'anon');await assert.rejects(call(one),/permission denied/);
 await identify(A);await assert.rejects(call({...one,revert:id(114)}),/Reversal event id already used/);const done=await call(one);assert.equal(done.outcome,'locked');assert.equal(done.reverted,true);
 assert.deepEqual(await call(one),done,'receipt replay does not extend the lock or repeat the reversal');
 assert.deepEqual(await state(one),{status:'pending',xp_awarded:0,coins_awarded:0});
 assert.equal((await db.query("select count(*)::int as n from xp_ledger where ref_id=$1 and delta=-10",[one.occ])).rows[0].n,1);
 assert.equal((await db.query("select payload->>'reason' as reason from events where client_event_id=$1",[one.revert])).rows[0].reason,'flip_lock_revert');
 // Inject failure AFTER the real canonical reversal and before the lock commits.
 await db.exec("create function fail_lock() returns trigger language plpgsql as $$begin raise exception 'injected lock write failure';end;$$;create trigger fail_lock before insert on task_locks for each row execute function fail_lock();");
 await identify(A);await assert.rejects(call(broken),/injected lock write failure/);
 assert.deepEqual(await state(broken),{status:'done',xp_awarded:10,coins_awarded:3});
 assert.equal((await db.query("select count(*)::int n from xp_ledger where ref_id=$1 and delta=-10",[broken.occ])).rows[0].n,0);
 await db.exec('drop trigger fail_lock on task_locks');
 await identify(A);assert.equal((await call(broken)).reverted,true);
 // Forged generic log rows cannot count as committed task flips.
 await db.exec("reset role");
 for(let i=0;i<4;i++){
   await db.query("insert into events(user_id,client_event_id,type,payload,screen,occurred_at) values($1,$2,$3,$4::jsonb,'tasks',$5)",[A,id(350+i),i%2?'task_completed':'task_uncompleted',JSON.stringify({occurrence_id:tooFew.occ}),new Date(Date.parse(now)-3000-i*1000).toISOString()]);
 }
 await identify(A);assert.equal((await call(tooFew)).outcome,'changed');assert.deepEqual(await state(tooFew),{status:'done',xp_awarded:10,coins_awarded:3});
 // A different action landed after the captured trigger: the old request must never reverse it.
 await db.query("insert into events(user_id,client_event_id,type,payload,screen,occurred_at) values($1,$2,'task_uncompleted',$3::jsonb,'tasks',$4)",[A,id(499),JSON.stringify({occurrence_id:stale.occ}),now]);
 await db.query("insert into occurrence_action_results values($1,$2,'uncomplete',$3,'{}')",[A,id(499),stale.occ]);
 await identify(A);assert.equal((await call(stale)).outcome,'changed');assert.deepEqual(await state(stale),{status:'done',xp_awarded:10,coins_awarded:3});
 console.log('Atomic toggle lock: owner gate, actual ledger reversal, stable retry, failure rollback, insufficient and forged flip evidence, stale action PASS');
}finally{await db.close()}
