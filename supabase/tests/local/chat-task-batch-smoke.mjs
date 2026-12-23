import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw new Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href);
const db=new PGlite();
const A='00000000-0000-4000-8000-000000000071',B='00000000-0000-4000-8000-000000000072',I='00000000-0000-4000-8000-000000000073',J='00000000-0000-4000-8000-000000000074';
try{
  await db.exec(`
    create role anon;create role authenticated;create role service_role;create schema auth;
    create function auth.uid() returns uuid stable language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
    create table auth.users(id uuid primary key);
    insert into auth.users values('${A}'),('${B}');
    create table public.profiles(user_id uuid primary key,timezone text);
    insert into public.profiles values('${A}','UTC'),('${B}','UTC');
    create table public.tasks(id uuid primary key default gen_random_uuid(),user_id uuid,title text,kind text,effort smallint,important boolean,schedule_time time,duration_min integer,recurrence jsonb);
    create table public.task_occurrences(id uuid primary key default gen_random_uuid(),user_id uuid,task_id uuid references tasks(id),occurrence_date date,scheduled_at timestamptz,status text default 'pending',xp_awarded int default 0,coins_awarded int default 0);
    create function public._assert_not_in_cooldown(p_user uuid) returns void language plpgsql as $$begin if current_setting('test.cooldown',true)='on' then raise exception 'Cooldown active';end if;end;$$;
  `);
  // Execute the versioned canonical task creator, not a replacement that
  // skips the ownership, cooldown or task validations.
  const source=await readFile(new URL('../../migrations/20261128000100_teasing_cooldown_m8b.sql',import.meta.url),'utf8');
  const create=source.match(/create or replace function public\.create_task\([\s\S]*?\$function\$;/)?.[0];
  assert(create);await db.exec(create);
  await db.exec(await readFile(new URL('../../migrations/20261223090000_chat_task_batch.sql',import.meta.url),'utf8'));
  const day=(await db.query("select (now() at time zone 'UTC')::date::text as day")).rows[0].day;
  const rows=[{title:'Read',durationMinutes:20,effort:2,important:false,day},{title:'Check tests',durationMinutes:null,effort:4,important:true,day}];
  const identify=async(id,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('test.uid',$1,false)",[id])};
  const run=async(owner=A,id=I,payload=rows)=>(await db.query('select public.create_chat_task_batch($1,$2,$3::jsonb) as result',[owner,id,JSON.stringify(payload)])).rows[0].result;
  await identify('');await assert.rejects(run(),/Authentication required/);
  await identify(A,'anon');await assert.rejects(run(),/permission denied/);
  await identify(A);await assert.rejects(run(B),/Authentication required/);
  await assert.rejects(run(A,J,[rows[0],{...rows[1],effort:9}]),/invalid details/);
  await db.exec('reset role');assert.equal((await db.query('select count(*)::int as n from tasks')).rows[0].n,0,'Second invalid row rolls back first');
  await identify(A);await db.query("select set_config('test.cooldown','on',false)");
  await assert.rejects(run(A,J),/Cooldown active/);
  await db.query("select set_config('test.cooldown','off',false)");
  const first=await run(),retry=await run();
  assert.equal(first.created,true);assert.equal(retry.created,false);assert.deepEqual(first.task_ids,retry.task_ids);
  await assert.rejects(run(A,I,[{...rows[0],title:'Different'},rows[1]]),/different review/);
  await assert.rejects(run(A,J,[{...rows[0],day:'2000-01-01'},rows[1]]),/Choose a date/);
  await assert.rejects(db.query('select * from public.chat_task_batch_receipts'),/permission denied/);
  await identify(B);const other=await run(B);assert(other.created);assert(!other.task_ids.some(id=>first.task_ids.includes(id)));
  await db.exec('reset role');
  const counts=(await db.query('select(select count(*)::int from tasks) tasks,(select count(*)::int from task_occurrences) occurrences,(select count(*)::int from chat_task_batch_receipts) receipts,(select coalesce(sum(xp_awarded),0)::int from task_occurrences) xp,(select coalesce(sum(coins_awarded),0)::int from task_occurrences) coins')).rows[0];
  assert.deepEqual(counts,{tasks:4,occurrences:4,receipts:2,xp:0,coins:0});
  assert.deepEqual((await db.query('select distinct scheduled_at from task_occurrences')).rows,[{scheduled_at:null}]);
  console.log('Chat task batch: auth/cooldown, rollback, retry, changed-payload rejection, owner isolation, date range and zero reward/notification mutations passed.');
}finally{await db.close()}
