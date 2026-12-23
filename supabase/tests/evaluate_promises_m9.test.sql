set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(12);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
    'eval-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '91919191-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated',
    'eval-user-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

-- Give User A level 10 (ceiling = 55) and streak = 3 so kept gains are not ceiling-blocked
update public.user_state
set level = 10, streak_current = 3
where user_id = '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

-- Seed 4 active promises for User A: 2 task_linked, 1 prayer_linked, 1 streak (all started 2 days ago)
insert into public.promises (id, user_id, text, check_type, weight, status, starts_at) values
  ('91919191-0001-4000-8000-000000000001', '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Complete all daily tasks', 'task_linked', 3, 'active', now() - interval '2 days'),
  ('91919191-0002-4000-8000-000000000002', '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Pray all 5 prayers', 'prayer_linked', 3, 'active', now() - interval '2 days'),
  ('91919191-0003-4000-8000-000000000003', '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Keep 3-day streak', 'streak', 4, 'active', now() - interval '2 days'),
  ('91919191-0004-4000-8000-000000000004', '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Second task promise', 'task_linked', 3, 'active', now() - interval '2 days');

-- Seed TODAY: 1 done task + 5 done prayers (so all 4 kept today -> +2, +2, +2, +0 capped at +6/day!)
insert into public.tasks (id, user_id, title, kind, effort) values
  ('91919191-1001-4000-8000-000000000001', '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Daily study', 'one_off', 2);

insert into public.task_occurrences (user_id, task_id, occurrence_date, status, completed_at) values
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '91919191-1001-4000-8000-000000000001', current_date, 'done', now());

insert into public.prayer_occurrences (user_id, prayer, occurrence_date, window_start, window_end, status, marked_at) values
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'fajr',    current_date, now() - interval '10 hours', now() - interval '9 hours', 'done', now()),
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dhuhr',   current_date, now() - interval '8 hours',  now() - interval '7 hours', 'done', now()),
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'asr',     current_date, now() - interval '6 hours',  now() - interval '5 hours', 'done', now()),
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'maghrib', current_date, now() - interval '4 hours',  now() - interval '3 hours', 'done', now()),
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'isha',    current_date, now() - interval '2 hours',  now() - interval '1 hour',  'done', now());

-- Switch to authenticated User A
set local role authenticated;
set local request.jwt.claim.sub = '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

-- 1. Evaluate today: 4 kept promises award +2 each, clamped by +6 daily gain cap (20 -> 26)
select extensions.is(
  (public.evaluate_promises(current_date) ->> 'kept_count')::integer,
  4,
  'evaluate_promises marks all 4 met promises (task_linked x2, prayer_linked, streak) kept'
);
select extensions.is(
  (select trust::integer from public.user_state where user_id = '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  26,
  'kept checkable promises award +2 each inside the +6 daily gain cap (20 -> 26)'
);
select extensions.is(
  (select trust_delta::integer from public.promise_results where promise_id = '91919191-0001-4000-8000-000000000001' and result_date = current_date),
  2,
  'task_linked kept awards exactly +2 trust'
);
select extensions.is(
  (select trust_delta::integer from public.promise_results where promise_id = '91919191-0002-4000-8000-000000000002' and result_date = current_date),
  2,
  'prayer_linked kept awards exactly +2 trust'
);
select extensions.is(
  (select trust_delta::integer from public.promise_results where promise_id = '91919191-0003-4000-8000-000000000003' and result_date = current_date),
  2,
  'streak kept awards exactly +2 trust'
);

-- 2. Idempotency: re-running evaluate_promises on same date does nothing
select extensions.is(
  (public.evaluate_promises(current_date) ->> 'trust_delta')::integer,
  0,
  'idempotent evaluate_promises re-run awards 0 additional trust'
);

-- 3. Broken evaluation for yesterday:
--    Set User A trust = 40 (preserving trust_ledger == user_state.trust invariant), streak_current = 0,
--    add 1 pending task & a complete 5-row timetable with pending prayers for yesterday,
--    and add active vows so 4 other active promises exist -> collateral caps at -3/day!
set local role postgres;
insert into public.trust_ledger (user_id, delta, reason, created_at)
values ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 14, 'test_setup', now() - interval '2 days');
update public.user_state
set trust = 40, streak_current = 0
where user_id = '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

insert into public.promises (id, user_id, text, check_type, weight, status, starts_at) values
  ('91919191-0005-4000-8000-000000000005', '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Be honest', 'vow', 1, 'active', now() - interval '2 days');

insert into public.task_occurrences (user_id, task_id, occurrence_date, status) values
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '91919191-1001-4000-8000-000000000001', current_date - 1, 'pending');

insert into public.prayer_occurrences (user_id, prayer, occurrence_date, window_start, window_end, status) values
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'fajr', current_date - 1, now() - interval '34 hours', now() - interval '33 hours', 'pending'),
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'dhuhr', current_date - 1, now() - interval '31 hours', now() - interval '30 hours', 'pending'),
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'asr', current_date - 1, now() - interval '28 hours', now() - interval '27 hours', 'pending'),
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'maghrib', current_date - 1, now() - interval '25 hours', now() - interval '24 hours', 'pending'),
  ('91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'isha', current_date - 1, now() - interval '23 hours', now() - interval '22 hours', 'pending');

-- Keep only 1 task_linked + 1 prayer_linked + 1 streak + 2 others (end promise #4 so we test exactly 3 breaks: task_linked, prayer_linked, streak)
-- Wait: keep #4 ended and add another active vow so there are 4 other active promises when #1 breaks!
update public.promises set status = 'ended' where id = '91919191-0004-4000-8000-000000000004';
insert into public.promises (id, user_id, text, check_type, weight, status, starts_at) values
  ('91919191-0006-4000-8000-000000000006', '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Stay calm', 'vow', 1, 'active', now() - interval '2 days');

set local role authenticated;
set local request.jwt.claim.sub = '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

-- Evaluate: 3 broken promises (task_linked -8, prayer_linked -8, streak -8 = -24) + collateral capped at -3/day = -27 total (40 -> 13)
select extensions.is(
  (public.evaluate_promises(current_date) ->> 'broken_count')::integer,
  3,
  'evaluate_promises marks yesterday task_linked, prayer_linked, and streak broken'
);
select extensions.is(
  (select trust::integer from public.user_state where user_id = '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  13,
  '3 broken promises (-8 each = -24) plus collateral (-1/other capped at -3/day) drops trust 40 -> 13'
);
select extensions.is(
  (select coalesce(sum(-delta), 0)::integer from public.trust_ledger where user_id = '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and reason = 'promise_broken_collateral'),
  3,
  'collateral trust penalty is capped at -3 per day across multiple breaks'
);
select extensions.is(
  (select result from public.promise_results where promise_id = '91919191-0003-4000-8000-000000000003' and result_date = current_date - 1),
  'broken',
  'streak promise marked broken when streak_current is 0'
);

-- 4. Cross-user isolation: User B calling evaluate_promises does not affect User A
set local request.jwt.claim.sub = '91919191-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select extensions.is(
  (public.evaluate_promises(current_date) ->> 'kept_count')::integer,
  0,
  'User B evaluate_promises sees 0 of User A promises'
);
select extensions.is(
  (select count(*)::integer from public.promise_results where user_id = '91919191-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'User B cannot read User A promise_results (RLS)'
);

select * from extensions.finish();

rollback;
