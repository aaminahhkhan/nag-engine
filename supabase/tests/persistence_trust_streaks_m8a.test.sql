set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(21);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
    'm8a-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '8a8a8a8a-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated',
    'm8a-user-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

-- 1. Bootstrap starts trust at 20 and trust_ledger sum equals user_state.trust
select extensions.is(
  (select trust::integer from public.user_state where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  20,
  'user_state.trust starts at 20'
);
select extensions.is(
  (select sum(delta)::integer from public.trust_ledger where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  20,
  'trust_ledger sum starts at 20 (equals user_state.trust)'
);

-- 2. Clients cannot call adjust_trust or write user_state / day_closures directly
set local role authenticated;
set local request.jwt.claim.sub = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select extensions.throws_ok(
  $$ select public.adjust_trust('8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, 5, 'hack', null, null) $$,
  '42501',
  null,
  'authenticated client cannot call adjust_trust directly'
);

select extensions.throws_ok(
  $$ update public.user_state set trust = 99 where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '42501',
  null,
  'authenticated client cannot update user_state directly'
);

select extensions.throws_ok(
  $$ insert into public.day_closures (user_id, date, tasks_total, tasks_done, good_day) values ('8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa', current_date - 1, 1, 1, true) $$,
  '42501',
  null,
  'authenticated client cannot write to day_closures directly'
);

-- 3. Server-side adjust_trust enforces daily gain cap (+6) and ceiling (25 + 3*1 = 28) and keeps ledger == state
set local role postgres;

select extensions.is(
  (public.adjust_trust('8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, 10, 'test_cap', null, null) ->> 'trust')::integer,
  26,
  'daily gain cap (+6) clamps +10 gain from 20 to 26'
);

-- Simulate yesterday's gain so today has fresh daily cap, then test level-1 ceiling (28)
update public.trust_ledger
set created_at = now() - interval '2 days'
where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and reason = 'test_cap';

select extensions.is(
  (public.adjust_trust('8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid, 6, 'test_ceiling', null, null) ->> 'trust')::integer,
  28,
  'level-1 ceiling (28) clamps gain from 26 to 28'
);

select extensions.is(
  (select sum(delta)::integer from public.trust_ledger where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  (select trust::integer from public.user_state where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'trust_ledger sum equals user_state.trust after clamped gains'
);

-- 4. close_day: good day, idempotent retry, 0-task day, and bad day with missed important task
set local role authenticated;
set local request.jwt.claim.sub = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select public.dev_clear_history();

-- Seed 3 days of 100% completion via dev_seed_history -> streak_current = 3, streak_best = 3, trust = 23
select extensions.is(
  (public.dev_seed_history(3, 1.0) -> 'last_closure' ->> 'streak_current')::integer,
  3,
  'dev_seed_history(3, 1.0) builds a 3-day streak'
);

-- Idempotent re-close of yesterday returns already_closed = true and keeps streak at 3
select extensions.is(
  (public.close_day(current_date - 1) ->> 'already_closed')::boolean,
  true,
  'close_day is idempotent on already-closed date'
);
select extensions.is(
  (select streak_current::integer from public.user_state where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  3,
  'idempotent close_day does not double-increment streak'
);

-- Day with 0 tasks (current_date - 5) neither breaks nor extends streak
select extensions.is(
  (public.close_day(current_date - 5) ->> 'streak_current')::integer,
  3,
  'day with 0 tasks neither breaks nor extends streak'
);

-- Bad day with 1 missed important task resets streak_current to 0, keeps streak_best = 3, and takes -1 trust
set local role postgres;
delete from public.day_closures where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and date = current_date - 1;
update public.user_state set streak_current = 2, streak_best = 3 where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.task_occurrences set status = 'pending', xp_awarded = 0, coins_awarded = 0
where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and occurrence_date = current_date - 1;

set local role authenticated;
set local request.jwt.claim.sub = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select extensions.is(
  (public.close_day(current_date - 1) ->> 'streak_current')::integer,
  0,
  'bad day resets streak_current to 0'
);
select extensions.is(
  (select streak_best::integer from public.user_state where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  3,
  'bad day preserves streak_best = 3'
);
select extensions.is(
  (select sum(delta)::integer from public.trust_ledger where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  (select trust::integer from public.user_state where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'trust_ledger sum equals user_state.trust after bad day trust loss'
);

-- 5. dev_set_trust clamps to ceiling and refuses when dev_tools_enabled is false
select extensions.is(
  (public.dev_set_trust(999) ->> 'trust')::integer,
  (public.dev_set_trust(999) ->> 'ceiling')::integer,
  'dev_set_trust clamps value to user level ceiling'
);
select extensions.is(
  (select sum(delta)::integer from public.trust_ledger where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  (select trust::integer from public.user_state where user_id = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  'trust_ledger sum equals user_state.trust after dev_set_trust'
);

set local role postgres;
update public.config set value = 'false'::jsonb where key = 'dev_tools_enabled';

set local role authenticated;
set local request.jwt.claim.sub = '8a8a8a8a-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select extensions.throws_ok(
  $$ select public.dev_set_trust(20) $$,
  '55000',
  null,
  'dev_set_trust refuses when dev_tools_enabled is false'
);
select extensions.throws_ok(
  $$ select public.dev_seed_history(3, 1.0) $$,
  '55000',
  null,
  'dev_seed_history refuses when dev_tools_enabled is false'
);
select extensions.throws_ok(
  $$ select public.dev_clear_history() $$,
  '55000',
  null,
  'dev_clear_history refuses when dev_tools_enabled is false'
);
select extensions.throws_ok(
  $$ select public.dev_unlock_prayers(current_date) $$,
  '55000',
  null,
  'dev_unlock_prayers refuses when dev_tools_enabled is false'
);

select * from extensions.finish();

rollback;
