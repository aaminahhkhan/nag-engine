// Run against a disposable PostgreSQL-compatible database only:
// PGLITE_MODULE=/path/to/pglite/dist/index.js node supabase/tests/local/daily-gift-smoke.mjs
import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
if (!process.env.PGLITE_MODULE) throw new Error('Set PGLITE_MODULE to a local PGlite installation.');
const {PGlite} = await import(pathToFileURL(process.env.PGLITE_MODULE).href);
const db = new PGlite();
const file = s => readFile(new URL('../../migrations/'+s, import.meta.url),'utf8');
const uid = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const uid3 = '00000000-0000-4000-8000-000000000003';
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('test.uid',true),'')::uuid
$$;
create table public.user_state(user_id uuid primary key, level int, coins int, streak_best int);
create table public.profiles(user_id uuid primary key, timezone text, created_at timestamptz);
create table public.task_occurrences(user_id uuid, status text);
create table public.coin_ledger(user_id uuid, delta int, reason text);
insert into auth.users values ('${uid}'),('${other}'),('${uid3}');
insert into public.user_state values ('${uid}',5,240,5),('${other}',1,0,0),('${uid3}',5,18,0);
insert into public.profiles values ('${uid}','Asia/Karachi',now()-interval '4 days'),
 ('${other}','UTC',now()-interval '4 days'),('${uid3}','UTC',now());
`);
await db.exec(await file('20261130000000_x_rewards.sql'));
await db.exec(`insert into public.x_rewards(user_id,gift_day,last_gift_date,owned,claimed,equipped) values
 ('${uid}',6,(statement_timestamp() at time zone 'Asia/Karachi')::date-8,'{lamp}','{getting_there}','lamp'),
 ('${uid3}',2,(statement_timestamp() at time zone 'UTC')::date+1,'{}','{}',null)`);
await db.exec(await file('20261208000000_daily_gift_without_penalty.sql'));
await db.exec(await file('20261209000000_paper_star_jar.sql'));
const setUser = id => db.query("select set_config('test.uid',$1,false)",[id]);
const call = async(action='view',item=null) => (await db.query('select public.x_rewards_action($1,$2) state',[action,item])).rows[0].state;
await setUser(uid);
const initial = await call();
assert.deepEqual([initial.coins,initial.gift_day,initial.claimed_today,initial.owned,initial.claimed,initial.equipped],[240,7,false,['lamp'],['getting_there'],'lamp']);
const [first,retry] = await Promise.all([call('gift'),call('gift')]);
assert.deepEqual([first.outcome, retry.outcome, retry.coins],['gift_claimed','already_claimed',280]);
assert.deepEqual((await db.query("select delta,reason from public.coin_ledger where user_id=$1",[uid])).rows,[{delta:40,reason:'x_daily_gift'}]);
await db.query("update public.profiles set timezone='Pacific/Kiritimati' where user_id=$1",[uid]);
assert.equal((await db.query('select gift_timezone from public.x_rewards where user_id=$1',[uid])).rows[0].gift_timezone,'Asia/Karachi');
assert.equal((await call('gift')).outcome,'already_claimed');
await db.query("update public.x_rewards set last_gift_date=(statement_timestamp() at time zone 'Asia/Karachi')::date-20 where user_id=$1",[uid]);
const wrapped = await call('gift');
assert.deepEqual([wrapped.gift_day,wrapped.coins],[1,290]);
assert.equal((await call('buy','plant')).coins,260);
assert.equal((await call('equip','plant')).equipped,'plant');
await db.query("update public.user_state set coins=30 where user_id=$1",[uid]);
const [jar,jarRetry]=await Promise.all([call('buy','star_jar'),call('buy','star_jar')]);
assert.deepEqual([jar.outcome,jar.coins,jarRetry.outcome,jarRetry.coins],['purchased',0,'already_owned',0]);
assert.deepEqual(jar.owned,['lamp','plant','star_jar']);
assert.deepEqual([(await call('equip','star_jar')).outcome,(await call()).equipped],['shelf_item','plant']);
await setUser(other);
assert.deepEqual([(await call()).coins,(await call()).owned],[0,[]]);
assert.equal((await call('gift')).coins,10);
await setUser(uid3);
assert.equal((await call('buy','star_jar')).outcome,'not_enough_coins');
assert.deepEqual((await call()).owned, []);
assert.equal((await call('gift')).outcome,'already_claimed');
assert.equal((await call()).coins,18);
await setUser('');
await assert.rejects(call('gift'),/Sign in first/);
await db.exec('set role authenticated');
await assert.rejects(db.query('select * from public.x_rewards'),/permission denied/);
await db.exec('reset role');
await db.close();
console.log('PASS: missed days, preserved balances and ownership, duplicate claim, gift wrap, pinned zone, roll-back date, shop/equip, exact-cost jar purchase and duplicate retry, insufficient balance, and account isolation.');
