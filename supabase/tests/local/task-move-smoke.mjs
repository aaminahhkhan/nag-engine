// PGLITE_MODULE=/path/to/pglite/dist/index.js node supabase/tests/local/task-move-smoke.mjs
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to a local PGlite installation.');
const {PGlite}=await import(pathToFileURL(process.env.PGLITE_MODULE).href);
const db=new PGlite();
const uid='00000000-0000-4000-8000-000000000001', outsider='00000000-0000-4000-8000-000000000002';
const task='00000000-0000-4000-8000-000000000011', routine='00000000-0000-4000-8000-000000000012';
const occ='00000000-0000-4000-8000-000000000021', fixed='00000000-0000-4000-8000-000000000022';
await db.exec(`
create role anon;create role authenticated;create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('test.uid',true),'')::uuid
$$;
create function public._assert_not_in_cooldown(uuid) returns void language plpgsql as $$begin end$$;
create table public.profiles(user_id uuid primary key,timezone text);
create table public.tasks(id uuid primary key,user_id uuid,kind text,archived_at timestamptz,schedule_time time,duration_min integer,created_at timestamptz,recurrence jsonb);
create table public.task_occurrences(id uuid primary key,user_id uuid,task_id uuid,occurrence_date date,status text,scheduled_at timestamptz,xp_awarded int,coins_awarded int);
create table public.day_closures(user_id uuid,date date);
create table public.task_locks(user_id uuid,task_id uuid,locked_until timestamptz);
`);
const {rows:[{tz}]}=await db.query(`select name as tz from pg_timezone_names
  where extract(hour from statement_timestamp() at time zone name) between 9 and 11 order by name limit 1`);
await db.query('insert into profiles values($1,$3),($2,$3)',[uid,outsider,tz]);
const {rows:[dates]}=await db.query(`select
 (now() at time zone $1)::date::text as day,
 ((now() at time zone $1)::date + '08:00'::time) at time zone $1 as old_at,
 ((now() at time zone $1)::date + '16:00'::time) at time zone $1 as fixed_at,
 (((now() at time zone $1)::date + '16:45'::time) at time zone $1)::text as study_at,
 (((now() at time zone $1)::date + '17:10'::time) at time zone $1)::text as study_end`,[tz]);
await db.query("insert into tasks values($1,$3,'one_off',null,'08:00',30,now()-interval '7 days',null),($2,$3,'routine',null,'16:00',40,now()-interval '7 days',jsonb_build_object('days',array[1,2,3,4,5,6,7]))",[task,routine,uid]);
await db.query("insert into task_occurrences values($1,$3,$4,$6,'pending',$7,0,0),($2,$3,$5,$6,'pending',$8,0,0)",[occ,fixed,uid,task,routine,dates.day,dates.old_at,dates.fixed_at]);
await db.exec(await readFile(new URL('../../migrations/20261208000100_move_task_later_today.sql',import.meta.url),'utf8'));
const asUser = id => db.query("select set_config('test.uid',$1,false)",[id]);
const day = days => new Date(Date.parse(dates.day+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
const move = async (time, {id=occ,old=dates.old_at,duration=30,fromDay=dates.day,toDay=dates.day,blocks=[]}={}) =>
  (await db.query("select move_one_off_task($1,$2,$3,$4,$5,$6,$7) as result",[id,old,duration,fromDay,toDay,time,JSON.stringify(blocks)])).rows[0].result;
await asUser(uid);
assert.equal((await move('08:30')).outcome,'time');
assert.equal((await move('24:00')).outcome,'time');
assert.equal((await move('23:45')).outcome,'time');
assert.equal((await move('15:45')).outcome,'conflict');
assert.equal((await move('16:40',{blocks:[{starts_at:dates.study_at,ends_at:dates.study_end}]})).outcome,'study_conflict');
assert.equal((await move('17:30',{id:fixed})).outcome,'unavailable');
assert.equal((await move('17:30',{duration:20})).outcome,'stale');
await asUser(outsider);
assert.equal((await move('17:30')).outcome,'unavailable');
await asUser(uid);
await db.query("insert into task_locks values ($1,$2,now()+interval '1 hour')",[uid,task]);
assert.equal((await move('17:30')).outcome,'locked');
await db.exec('delete from task_locks');
assert.equal((await move('16:40')).outcome,'moved');
assert.equal((await move('16:40')).outcome,'unchanged');
assert.equal((await move('17:30')).outcome,'stale');
const rows=(await db.query('select * from task_occurrences order by id')).rows;
assert.equal(rows.length,2);
assert.deepEqual([rows[0].id,rows[0].task_id,rows[0].status,rows[0].xp_awarded,rows[0].coins_awarded],[occ,task,'pending',0,0]);
assert.equal(rows[1].scheduled_at.toISOString(),dates.fixed_at.toISOString());
assert.equal((await db.query('select schedule_time::text from tasks where id=$1',[task])).rows[0].schedule_time,'16:40:00');
const savedAt=rows[0].scheduled_at;
assert.equal((await move('15:45',{old:savedAt,toDay:day(1)})).outcome,'conflict'); // Future routine is projected, not inserted.
assert.equal((await move('17:10',{old:savedAt,toDay:day(7)})).outcome,'day');
await db.query('insert into day_closures values ($1,$2)',[uid,day(1)]);
assert.equal((await move('17:10',{old:savedAt,toDay:day(1)})).outcome,'closed');
await db.exec('delete from day_closures');
const next=await move('17:10',{old:savedAt,toDay:day(1)});
assert.deepEqual([next.outcome,next.occurrence_date],['moved',day(1)]);
const after=(await db.query('select id,occurrence_date::text as day,xp_awarded from task_occurrences order by id')).rows;
assert.deepEqual(after,[{id:occ,day:day(1),xp_awarded:0},{id:fixed,day:dates.day,xp_awarded:0}]);
assert.equal((await move('18:00',{old:new Date(next.scheduled_at),fromDay:dates.day,toDay:day(1)})).outcome,'stale');
assert.equal((await move('18:00',{old:new Date(next.scheduled_at),fromDay:day(1),toDay:dates.day})).outcome,'moved');
await asUser('');
await assert.rejects(move('16:40'),/Authentication required/);
await db.close();
console.log('PASS: identity, same-day time, fixed task and local-study collision checks, exact boundary, stale/retry, routine and lock, account isolation, closed dates, projected routines, tomorrow move and return, unchanged XP/coins.');
