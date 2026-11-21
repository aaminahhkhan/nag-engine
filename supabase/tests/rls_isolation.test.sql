set search_path = extensions, public;

begin;

set local role postgres;

select extensions.plan(56);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
    'rls-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated',
    'rls-user-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

insert into public.profiles (user_id, display_name) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'User A'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'User B');

insert into public.tasks (id, user_id, title, kind) values
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A task', 'routine'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B task', 'one_off');

insert into public.task_occurrences (id, user_id, task_id, occurrence_date) values
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', '2026-11-19');

insert into public.events (id, user_id, client_event_id, type, screen, occurred_at) values
  ('ffffffff-ffff-4fff-8fff-ffffffffffff', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', 'app_opened', 'home', now());

insert into public.user_state (user_id) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
insert into public.xp_ledger (user_id, delta, reason) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 10, 'fixture');
insert into public.coin_ledger (user_id, delta, reason) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 2, 'fixture');
insert into public.trust_ledger (user_id, delta, reason) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 1, 'fixture');

insert into public.config (key, value) values ('fixture', 'true'::jsonb);
insert into public.unlock_registry (id, kind, name) values
  ('22222222-2222-4222-8222-222222222222', 'feature', 'fixture');
insert into public.user_unlocks (user_id, unlock_id) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222');

set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select extensions.is((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), true, 'profiles has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.tasks'::regclass), true, 'tasks has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.task_occurrences'::regclass), true, 'task_occurrences has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.events'::regclass), true, 'events has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.user_state'::regclass), true, 'user_state has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.xp_ledger'::regclass), true, 'xp_ledger has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.coin_ledger'::regclass), true, 'coin_ledger has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.trust_ledger'::regclass), true, 'trust_ledger has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.config'::regclass), true, 'config has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.unlock_registry'::regclass), true, 'unlock_registry has RLS enabled');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.user_unlocks'::regclass), true, 'user_unlocks has RLS enabled');

select extensions.is_empty('select 1 from public.profiles where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'A cannot read B profile');
select extensions.is_empty('select 1 from public.tasks where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'A cannot read B tasks');
select extensions.is_empty('select 1 from public.task_occurrences where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'A cannot read B task occurrences');
select extensions.is_empty('select 1 from public.events where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'A cannot read B events');
select extensions.is_empty('select 1 from public.user_state where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'A cannot read B user state');
select extensions.is_empty('select 1 from public.xp_ledger where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'A cannot read B XP ledger');
select extensions.is_empty('select 1 from public.coin_ledger where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'A cannot read B coin ledger');
select extensions.is_empty('select 1 from public.trust_ledger where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'A cannot read B trust ledger');
select extensions.is_empty('select 1 from public.user_unlocks where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'A cannot read B unlocks');
select extensions.is((select count(*)::integer from public.config where key = 'fixture'), 1, 'A can read shared config');
select extensions.is((select count(*)::integer from public.unlock_registry where id = '22222222-2222-4222-8222-222222222222'), 1, 'A can read shared unlock registry');

with changed as (
  update public.profiles set display_name = 'Changed'
  where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  returning 1
)
select extensions.is((select count(*)::integer from changed), 0, 'A cannot update B profile');
with changed as (
  delete from public.profiles where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  returning 1
)
select extensions.is((select count(*)::integer from changed), 0, 'A cannot delete B profile');
with changed as (
  update public.tasks set title = 'Changed'
  where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  returning 1
)
select extensions.is((select count(*)::integer from changed), 0, 'A cannot update B tasks');
with changed as (
  delete from public.tasks where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  returning 1
)
select extensions.is((select count(*)::integer from changed), 0, 'A cannot delete B tasks');
select extensions.throws_ok($$insert into public.profiles (user_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$, '42501', 'new row violates row-level security policy for table "profiles"', 'A cannot create B profile');
select extensions.throws_ok($$insert into public.tasks (user_id, title, kind) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'forged task', 'routine')$$, '42501', 'new row violates row-level security policy for table "tasks"', 'A cannot create B task');

select extensions.throws_ok($$update public.task_occurrences set status = 'done' where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table task_occurrences', 'A cannot update task occurrences');
select extensions.throws_ok($$delete from public.task_occurrences where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table task_occurrences', 'A cannot delete task occurrences');
select extensions.throws_ok($$update public.events set screen = 'changed' where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table events', 'A cannot update events');
select extensions.throws_ok($$delete from public.events where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table events', 'A cannot delete events');
select extensions.throws_ok($$insert into public.events (user_id, client_event_id, type, screen, occurred_at, received_at) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '44444444-4444-4444-8444-444444444444', 'app_opened', 'home', now(), now())$$, '42501', 'permission denied for table events', 'client cannot forge event receipt time');
select extensions.throws_ok($$update public.user_state set coins = 999 where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table user_state', 'client cannot update user state');
select extensions.throws_ok($$delete from public.user_state where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table user_state', 'client cannot delete user state');
select extensions.throws_ok($$update public.xp_ledger set delta = 999 where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table xp_ledger', 'client cannot update XP ledger');
select extensions.throws_ok($$delete from public.xp_ledger where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table xp_ledger', 'client cannot delete XP ledger');
select extensions.throws_ok($$update public.coin_ledger set delta = 999 where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table coin_ledger', 'client cannot update coin ledger');
select extensions.throws_ok($$delete from public.coin_ledger where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table coin_ledger', 'client cannot delete coin ledger');
select extensions.throws_ok($$update public.trust_ledger set delta = 999 where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table trust_ledger', 'client cannot update trust ledger');
select extensions.throws_ok($$delete from public.trust_ledger where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table trust_ledger', 'client cannot delete trust ledger');
select extensions.throws_ok($$insert into public.user_state (user_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')$$, '42501', 'permission denied for table user_state', 'client cannot insert user state');
select extensions.throws_ok($$insert into public.xp_ledger (user_id, delta, reason) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 'client')$$, '42501', 'permission denied for table xp_ledger', 'client cannot insert XP ledger');
select extensions.throws_ok($$insert into public.coin_ledger (user_id, delta, reason) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 'client')$$, '42501', 'permission denied for table coin_ledger', 'client cannot insert coin ledger');
select extensions.throws_ok($$insert into public.trust_ledger (user_id, delta, reason) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 1, 'client')$$, '42501', 'permission denied for table trust_ledger', 'client cannot insert trust ledger');
select extensions.throws_ok($$insert into public.config (key, value) values ('client', 'true'::jsonb)$$, '42501', 'permission denied for table config', 'client cannot write shared config');
select extensions.throws_ok($$update public.config set value = 'false'::jsonb where key = 'fixture'$$, '42501', 'permission denied for table config', 'client cannot update shared config');
select extensions.throws_ok($$delete from public.config where key = 'fixture'$$, '42501', 'permission denied for table config', 'client cannot delete shared config');
select extensions.throws_ok($$insert into public.unlock_registry (kind, name) values ('feature', 'client')$$, '42501', 'permission denied for table unlock_registry', 'client cannot write shared unlock registry');
select extensions.throws_ok($$update public.unlock_registry set name = 'changed' where id = '22222222-2222-4222-8222-222222222222'$$, '42501', 'permission denied for table unlock_registry', 'client cannot update shared unlock registry');
select extensions.throws_ok($$delete from public.unlock_registry where id = '22222222-2222-4222-8222-222222222222'$$, '42501', 'permission denied for table unlock_registry', 'client cannot delete shared unlock registry');

select extensions.throws_ok($$insert into public.task_occurrences (user_id, task_id, occurrence_date) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', '2026-11-20')$$, '23503', 'insert or update on table "task_occurrences" violates foreign key constraint "task_occurrences_task_owner_fkey"', 'A cannot reference B task from an occurrence');
select extensions.throws_ok($$insert into public.events (user_id, client_event_id, type, screen, occurred_at) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '33333333-3333-4333-8333-333333333333', 'app_opened', 'home', now())$$, '42501', 'new row violates row-level security policy for table "events"', 'A cannot insert an event for B');
select extensions.throws_ok($$insert into public.user_unlocks (user_id, unlock_id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222')$$, '42501', 'permission denied for table user_unlocks', 'client cannot assign another user unlocks');
select extensions.throws_ok($$update public.user_unlocks set unlocked_at = now() where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table user_unlocks', 'client cannot update unlock assignments');
select extensions.throws_ok($$delete from public.user_unlocks where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'$$, '42501', 'permission denied for table user_unlocks', 'client cannot delete unlock assignments');

select * from extensions.finish();
rollback;