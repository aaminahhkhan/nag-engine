import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if(!process.env.PGLITE_MODULE)throw new Error('Set PGLITE_MODULE');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href);
const db=new PGlite();
const A='00000000-0000-4000-8000-000000000041',B='00000000-0000-4000-8000-000000000042';
const T='00000000-0000-4000-8000-000000000043', O='00000000-0000-4000-8000-000000000044';
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid stable language sql as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
 create function public._now() returns timestamptz stable language sql as $$select '2026-12-23 05:00:00+00'::timestamptz$$;
 create function public._profile_local_date(timestamptz,text) returns date immutable language sql as $$select ($1 at time zone $2)::date$$;
 create function public._assert_not_in_cooldown(uuid) returns void language plpgsql as $$begin end$$;
 create table public.profiles(user_id uuid primary key,timezone text);
 create table public.tasks(id uuid primary key default gen_random_uuid(),user_id uuid not null,title text,kind text,effort smallint,important boolean,
   schedule_time time,duration_min integer,recurrence jsonb,archived_at timestamptz,created_at timestamptz default '2026-12-23 05:00:00+00');
 create table public.task_occurrences(id uuid primary key default gen_random_uuid(),user_id uuid,task_id uuid references tasks(id),
   occurrence_date date,scheduled_at timestamptz,status text default 'pending',xp_awarded integer default 0,coins_awarded integer default 0,
   unique(task_id,occurrence_date));
 `);
 await db.query("insert into profiles values($1,'Asia/Karachi'),($2,'America/Los_Angeles')",[A,B]);
 await db.query("insert into tasks values($1,$2,'Reading','routine',2,false,'19:00',15,'{\"days\":[1,3,5]}'::jsonb,null,'2026-12-01'),($3,$4,'Other','routine',1,false,'19:00',15,'{\"days\":[1,2,3,4,5,6,7]}'::jsonb,null,'2026-12-01')",[T,A,O,B]);
 await db.exec(await readFile(new URL('../../migrations/20261223070701_selected_weekday_routines.sql',import.meta.url),'utf8'));
 const existing=await readFile(new URL('../../migrations/20261128000100_teasing_cooldown_m8b.sql',import.meta.url),'utf8');
 const createDefinition=existing.match(/create or replace function public\.create_task\([\s\S]*?\$function\$;/)?.[0];
 assert.ok(createDefinition);
 await db.exec(createDefinition);
 // The original function keeps its existing execute grant after migration.
 await db.exec('revoke all on function public.ensure_occurrences(date) from public;grant execute on function public.ensure_occurrences(date) to authenticated;');
 const identify=async(owner,role='authenticated')=>{await db.exec('reset role;set role '+role);await db.query("select set_config('test.uid',$1,false)",[owner]);};
 const prepare=async(day='2026-12-23')=>(await db.query('select public.prepare_routine_week($1) n',[day])).rows[0].n;
 const today=async()=>db.query("select public.ensure_occurrences('2026-12-23')");
 const edit=async(days,expected={title:'Reading',effort:2,important:false,duration_min:15,days:[1,3,5]})=>
  (await db.query('select public.edit_routine_task($1,$2::jsonb,$3,$4::smallint,$5,$6,$7::jsonb) result',[T,JSON.stringify(expected),'Reading',2,false,15,JSON.stringify(days)])).rows[0].result;
 const occurrences=async()=>{await db.exec('reset role');return (await db.query("select occurrence_date::text as day_key,status,xp_awarded,coins_awarded,scheduled_at::text stamp from task_occurrences where task_id=$1 order by occurrence_date",[T])).rows;};
 await identify(A,'anon');await assert.rejects(prepare,/permission denied/);
 await identify('');await assert.rejects(prepare,/Authentication required/);
 await identify(B);assert.equal(await edit([2]),'stale');await assert.rejects(prepare,/current profile date/);
 await identify(A);await today();assert.equal(await prepare(),2);assert.equal(await prepare(),0);
 let rows=await occurrences();assert.deepEqual(rows.map(r=>r.day_key),['2026-12-23','2026-12-25','2026-12-28']);
 assert.ok(rows.every(r=>r.stamp.includes('14:00:00')));
 await db.query("update task_occurrences set status='done',xp_awarded=5,coins_awarded=2 where task_id=$1 and occurrence_date='2026-12-23'",[T]);
 await identify(A);await assert.rejects(()=>edit([]),/Invalid routine details/);await assert.rejects(()=>edit([8]),/Invalid routine details/);
 assert.equal(await edit([2,4]),'saved');assert.equal(await edit([7]),'stale');assert.equal(await prepare(),2);
 rows=await occurrences();assert.deepEqual(rows.map(r=>r.day_key),['2026-12-23','2026-12-24','2026-12-29']);
 assert.deepEqual([rows[0].status,rows[0].xp_awarded,rows[0].coins_awarded],['done',5,2]);
 assert.ok(rows.slice(1).every(r=>r.status==='pending'&&!r.xp_awarded&&!r.coins_awarded));
 await db.query('update tasks set archived_at=now() where id=$1',[T]);await identify(A);assert.equal(await prepare(),0);
 assert.equal(await edit([1],{title:'Reading',effort:2,important:false,duration_min:15,days:[2,4]}),'stale');
 await db.exec('reset role');assert.equal((await db.query('select count(*) n from task_occurrences where task_id=$1',[O])).rows[0].n,0);
 await identify(A);
 const newlyCreated=(await db.query("select * from public.create_task('Stretch','routine',1::smallint,false,'12:00',10,'{\"days\":[4,6]}'::jsonb,null)")).rows[0];
 assert.equal(newlyCreated.occurrence_id,null);
 await today();assert.equal(await prepare(),2);
 await db.exec('reset role');
 const createdDates=(await db.query('select occurrence_date::text as day_key from task_occurrences where task_id=$1 order by occurrence_date',[newlyCreated.task_id])).rows;
 assert.deepEqual(createdDates.map(row=>row.day_key),['2026-12-24','2026-12-26']);
 console.log('Routine week database checks passed: bounded/profile-zone dates, ISO recurrence, idempotent preparation, stale/cross-account edits, future reconciliation, archived tasks, preserved rewards.');
}finally{await db.close();}
