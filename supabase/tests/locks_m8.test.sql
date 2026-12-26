set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(9);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    '88888888-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
    'lock-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '88888888-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated',
    'lock-user-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

set local role authenticated;
set local request.jwt.claim.sub = '88888888-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

-- 1. RLS enabled on nag_log and task_locks
select extensions.is(
  (select relrowsecurity from pg_class where oid = 'public.nag_log'::regclass),
  true,
  'nag_log has RLS enabled'
);
select extensions.is(
  (select relrowsecurity from pg_class where oid = 'public.task_locks'::regclass),
  true,
  'task_locks has RLS enabled'
);

-- 2. record_nag persists row
select extensions.ok(
  (public.record_nag('A1_poke_flat', 'what.', 'bubble', null, null) ->> 'id') is not null,
  'record_nag inserts nag_log row'
);

-- 3. Create task + apply_task_lock blocks complete_occurrence
with created as (
  select * from public.create_task('Test flip lock', 'one_off', 2::smallint, false, null, null, null, current_date)
)
select extensions.ok(
  (public.apply_task_lock((select task_id from created), 120, 'toggle_loop') ->> 'locked_until') is not null,
  'apply_task_lock returns locked_until'
);

select extensions.throws_ok(
  $$
    select public.complete_occurrence(
      (select id from public.task_occurrences where user_id = '88888888-aaaa-4aaa-8aaa-aaaaaaaaaaaa' limit 1),
      '88888888-0001-4000-8000-000000000001'::uuid
    )
  $$,
  '55000',
  null,
  'complete_occurrence refuses locked task'
);

-- 4. apply_shutdown_cooldown sets cooldown_until and escalates shutdowns_today
select extensions.is(
  (public.apply_shutdown_cooldown(30, 'teasing') ->> 'shutdowns_today')::integer,
  1,
  'first shutdown sets shutdowns_today = 1'
);

select extensions.is(
  (public.apply_shutdown_cooldown(30, 'teasing') ->> 'shutdowns_today')::integer,
  1,
  'duplicate active shutdown does not increment'
);
set local role postgres;
update public.user_state set cooldown_until=now()-interval '1 second'
where user_id='88888888-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local role authenticated;
select extensions.is(
  (public.apply_shutdown_cooldown(30, 'teasing') ->> 'duration_seconds')::integer,
  120,
  'a new shutdown after expiry follows the catalog 120s second tier'
);

-- 5. User B cannot read User A nag_log or task_locks
set local request.jwt.claim.sub = '88888888-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select extensions.is(
  (select count(*)::integer from public.nag_log) + (select count(*)::integer from public.task_locks),
  0,
  'User B cannot read User A nag_log or task_locks'
);

select * from extensions.finish();

rollback;
