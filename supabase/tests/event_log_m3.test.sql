set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(15);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'a1111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
    'm3-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    'b2222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated',
    'm3-user-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  )
on conflict (id) do nothing;

insert into public.profiles (user_id, display_name, timezone) values
  ('a1111111-1111-4111-8111-111111111111', 'M3 User A', 'UTC'),
  ('b2222222-2222-4222-8222-222222222222', 'M3 User B', 'UTC')
on conflict (user_id) do nothing;

insert into public.tasks (id, user_id, title, kind, effort, important) values
  ('33333333-3333-4333-8333-333333333331', 'a1111111-1111-4111-8111-111111111111', 'Task for M3 A', 'one_off', 2, false)
on conflict (id, user_id) do nothing;

insert into public.task_occurrences (id, user_id, task_id, occurrence_date, status) values
  ('44444444-4444-4444-8444-444444444441', 'a1111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333331', (now() at time zone 'UTC')::date, 'pending')
on conflict (task_id, occurrence_date) do nothing;

-- Insert an event owned by User B as postgres role
insert into public.events (id, user_id, client_event_id, type, screen, occurred_at) values
  ('55555555-5555-4555-8555-555555555551', 'b2222222-2222-4222-8222-222222222222', '66666666-6666-4666-8666-666666666661', 'app_opened', 'home', now())
on conflict (user_id, client_event_id) do nothing;

-- Switch to User A
set local role authenticated;
set local request.jwt.claim.sub = 'a1111111-1111-4111-8111-111111111111';
set local request.jwt.claim.role = 'authenticated';

-- 1. log_event inserts an event cleanly
select extensions.is(
  (select public.log_event('77777777-7777-4777-8777-777777777701'::uuid, 'screen_viewed', '{"screen":"tasks"}'::jsonb, 'tasks', now()) ->> 'logged'),
  'true',
  'log_event logs a new event'
);

-- 2. duplicate client_event_id is a no-op
select extensions.is(
  (select public.log_event('77777777-7777-4777-8777-777777777701'::uuid, 'screen_viewed', '{"screen":"tasks"}'::jsonb, 'tasks', now()) ->> 'logged'),
  'false',
  'duplicate client_event_id is a no-op'
);

-- 3. exact row count after duplicate is still 1
select extensions.is(
  (select count(*)::integer from public.events where user_id = 'a1111111-1111-4111-8111-111111111111' and client_event_id = '77777777-7777-4777-8777-777777777701'::uuid),
  1,
  'duplicate client_event_id creates no extra event rows'
);

-- 4. invalid event type is rejected
select extensions.throws_ok(
  $$select public.log_event('77777777-7777-4777-8777-777777777702'::uuid, 'invalid_spoofed_type', '{}'::jsonb, 'tasks', now())$$,
  '22023',
  'Invalid event type: invalid_spoofed_type',
  'invalid event type is rejected'
);

-- 5. oversized payload (> 4 KB) is rejected
select extensions.throws_ok(
  $$select public.log_event('77777777-7777-4777-8777-777777777703'::uuid, 'app_opened', jsonb_build_object('data', repeat('x', 5000)), 'home', now())$$,
  '22023',
  'Payload size exceeds 4 KB limit',
  'oversized payload (> 4 KB) is rejected'
);

-- 6. direct insert on public.events is blocked
select extensions.throws_ok(
  $$insert into public.events (user_id, client_event_id, type, screen, occurred_at) values ('a1111111-1111-4111-8111-111111111111', '77777777-7777-4777-8777-777777777704'::uuid, 'app_opened', 'home', now())$$,
  '42501',
  'permission denied for table events',
  'direct insert on events is denied for authenticated'
);

-- 7. User A cannot read User B's events
select extensions.is_empty(
  'select 1 from public.events where user_id = ''b2222222-2222-4222-8222-222222222222''',
  'User A cannot read User B events'
);

-- 8. User A cannot update User B's events
select extensions.throws_ok(
  $$update public.events set screen = 'hacked' where user_id = 'b2222222-2222-4222-8222-222222222222'$$,
  '42501',
  'permission denied for table events',
  'User A cannot update events'
);

-- 9. User A cannot delete User B's events
select extensions.throws_ok(
  $$delete from public.events where user_id = 'b2222222-2222-4222-8222-222222222222'$$,
  '42501',
  'permission denied for table events',
  'User A cannot delete events'
);

-- 10. complete_occurrence writes exactly one task_completed event with same client_event_id
select extensions.is(
  (select (public.complete_occurrence('44444444-4444-4444-8444-444444444441'::uuid, '88888888-8888-4888-8888-888888888801'::uuid) ->> 'xp_awarded')::integer),
  20,
  'complete_occurrence returns awarded xp'
);

-- 11. verify exactly one task_completed event exists in public.events
select extensions.is(
  (select count(*)::integer from public.events where user_id = 'a1111111-1111-4111-8111-111111111111' and client_event_id = '88888888-8888-4888-8888-888888888801'::uuid and type = 'task_completed'),
  1,
  'completing an occurrence writes exactly one task_completed event'
);

-- 12. duplicate complete_occurrence call is idempotent and writes no second event
select extensions.is(
  (select (public.complete_occurrence('44444444-4444-4444-8444-444444444441'::uuid, '88888888-8888-4888-8888-888888888801'::uuid) ->> 'xp_awarded')::integer),
  20,
  'duplicate complete_occurrence is idempotent'
);

select extensions.is(
  (select count(*)::integer from public.events where user_id = 'a1111111-1111-4111-8111-111111111111' and client_event_id = '88888888-8888-4888-8888-888888888801'::uuid),
  1,
  'duplicate complete_occurrence does not create duplicate event rows'
);

-- 13. uncomplete_occurrence writes exactly one task_uncompleted event
select extensions.is(
  (select (public.uncomplete_occurrence('44444444-4444-4444-8444-444444444441'::uuid, '88888888-8888-4888-8888-888888888802'::uuid) ->> 'xp_reversed')::integer),
  -20,
  'uncomplete_occurrence returns reversed xp'
);

-- 14. Switch to anon role
set local role anon;
reset request.jwt.claim.sub;
reset request.jwt.claim.role;

-- 15. Anon cannot call log_event
select extensions.throws_ok(
  $$select public.log_event('99999999-9999-4999-8999-999999999901'::uuid, 'app_opened', '{}'::jsonb, 'home', now())$$,
  '42501',
  'permission denied for function log_event',
  'anon cannot call log_event'
);

select * from extensions.finish();
rollback;
