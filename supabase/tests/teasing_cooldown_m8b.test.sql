set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(16);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
  'm8b-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
);

update public.profiles
set timezone = 'Asia/Karachi'
where user_id = '8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claim.sub = '8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

-- Create a task before cooldown starts so we can test complete/delete refusals during cooldown
select * from public.create_task('Pre-cooldown task', 'one_off', 2::smallint, false, null, null, null, current_date);

-- 1. 1st shutdown of day = 30s
select extensions.is(
  (public.start_cooldown('8b8b8b8b-0001-4000-8000-000000000001'::uuid, 'tease_score') ->> 'duration_seconds')::integer,
  30,
  '1st shutdown of day sets duration_seconds = 30'
);

-- 2. Idempotent retry with same client_event_id keeps shutdowns_today = 1 and duration = 30
select extensions.is(
  (public.start_cooldown('8b8b8b8b-0001-4000-8000-000000000001'::uuid, 'tease_score') ->> 'shutdowns_today')::integer,
  1,
  'start_cooldown is idempotent on client_event_id'
);

-- 3. The global X break no longer withholds essential planner actions.
select extensions.lives_ok(
  $$ select * from public.create_task('Planner task', 'one_off', 2::smallint, false, null, null, null, current_date) $$,
  'create_task remains available during active X cooldown'
);
select extensions.lives_ok(
  $$
    select public.complete_occurrence(
      (select o.id from public.task_occurrences o join public.tasks t on t.id=o.task_id where t.title='Pre-cooldown task' limit 1),
      '8b8b8b8b-0099-4000-8000-000000000099'::uuid
    )
  $$,
  'complete_occurrence remains available during active X cooldown'
);
select extensions.lives_ok(
  $$
    select public.delete_task(
      (select id from public.tasks where title='Planner task' limit 1),
      '8b8b8b8b-0098-4000-8000-000000000098'::uuid
    )
  $$,
  'delete_task remains available during active X cooldown'
);

-- Independent devices cannot escalate an existing break.
select extensions.is(
  (public.start_cooldown('8b8b8b8b-0042-4000-8000-000000000042'::uuid, 'tease_score') ->> 'shutdowns_today')::integer,
  1,
  'active cooldown never increments the count on a different request'
);

-- 4. Client cannot shorten cooldown_until directly
select extensions.throws_ok(
  $$ update public.user_state set cooldown_until = now() - interval '1 minute' where user_id = '8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '42501',
  null,
  'client cannot shorten cooldown_until'
);

-- 5. Escalation: 2nd = 120s (2m), 3rd = 600s (10m), 4th = 1800s (30m), 5th = 1800s (30m)
set local role postgres;
update public.user_state set cooldown_until=now()-interval '1 second'
where user_id='8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select extensions.is(
  (public.start_cooldown('8b8b8b8b-0002-4000-8000-000000000002'::uuid, 'tease_score') ->> 'duration_seconds')::integer,
  120,
  '2nd shutdown escalates to 120s (2 min)'
);
set local role postgres;
update public.user_state set cooldown_until=now()-interval '1 second'
where user_id='8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select extensions.is(
  (public.start_cooldown('8b8b8b8b-0003-4000-8000-000000000003'::uuid, 'tease_score') ->> 'duration_seconds')::integer,
  600,
  '3rd shutdown escalates to 600s (10 min)'
);
set local role postgres;
update public.user_state set cooldown_until=now()-interval '1 second'
where user_id='8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select extensions.is(
  (public.start_cooldown('8b8b8b8b-0004-4000-8000-000000000004'::uuid, 'tease_score') ->> 'duration_seconds')::integer,
  1800,
  '4th shutdown escalates to 1800s (30 min)'
);
set local role postgres;
update public.user_state set cooldown_until=now()-interval '1 second'
where user_id='8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select extensions.is(
  (public.start_cooldown('8b8b8b8b-0005-4000-8000-000000000005'::uuid, 'tease_score') ->> 'duration_seconds')::integer,
  1800,
  '5th shutdown caps at 1800s (30 min)'
);

-- 6. Local midnight reset in user timezone: when last_shutdown_date is yesterday, next shutdown resets to 1 (30s)
--    AND never shortens an existing longer future cooldown_until
set local role postgres;
update public.user_state
set last_shutdown_date = ((now() at time zone 'Asia/Karachi')::date - 1),
    cooldown_until = now() - interval '1 second'
where user_id = '8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

set local role authenticated;
set local request.jwt.claim.sub = '8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select extensions.is(
  (public.start_cooldown('8b8b8b8b-0006-4000-8000-000000000006'::uuid, 'after_midnight') ->> 'duration_seconds')::integer,
  30,
  'local midnight reset resets shutdowns_today to 1 (30s)'
);

-- 7. Dev tease functions work when enabled and refuse when dev_tools_enabled is false
select extensions.is(
  (public.dev_seed_tease_days(4) ->> 'tease_days_seeded')::integer,
  4,
  'dev_seed_tease_days seeds 4 tease days'
);
select extensions.is(
  (public.dev_clear_tease_days() ->> 'ok')::boolean,
  true,
  'dev_clear_tease_days clears tease events and cooldown'
);

set local role postgres;
update public.config set value = 'false'::jsonb where key = 'dev_tools_enabled';

set local role authenticated;
set local request.jwt.claim.sub = '8b8b8b8b-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select extensions.throws_ok(
  $$ select public.dev_seed_tease_days(3) $$,
  '55000',
  null,
  'dev_seed_tease_days refuses when dev_tools_enabled is false'
);
select extensions.throws_ok(
  $$ select public.dev_clear_tease_days() $$,
  '55000',
  null,
  'dev_clear_tease_days refuses when dev_tools_enabled is false'
);

select * from extensions.finish();

rollback;
