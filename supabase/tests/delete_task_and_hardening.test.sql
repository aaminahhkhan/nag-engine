set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(19);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'c1111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
    'closeout-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    'd2222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated',
    'closeout-user-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  )
on conflict (id) do nothing;

insert into public.profiles (user_id, display_name, timezone) values
  ('c1111111-1111-4111-8111-111111111111', 'Closeout A', 'UTC'),
  ('d2222222-2222-4222-8222-222222222222', 'Closeout B', 'UTC')
on conflict (user_id) do update set timezone = excluded.timezone;

-- Tasks for A and B
insert into public.tasks (id, user_id, title, kind, effort, important) values
  ('c0000000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111', 'A task with done and pending', 'routine', 2, false),
  ('c0000000-0000-4000-8000-000000000002', 'c1111111-1111-4111-8111-111111111111', 'A hardening task', 'routine', 2, false),
  ('d0000000-0000-4000-8000-000000000001', 'd2222222-2222-4222-8222-222222222222', 'B task', 'one_off', 2, false);

-- Occurrences for A: today (will be completed) and tomorrow (pending, will be deleted on task delete)
-- Plus hardening task occurrences: today and tomorrow
insert into public.task_occurrences (id, user_id, task_id, occurrence_date, status) values
  ('c1000000-0000-4000-8000-000000000001', 'c1111111-1111-4111-8111-111111111111', 'c0000000-0000-4000-8000-000000000001', (now() at time zone 'UTC')::date, 'pending'),
  ('c1000000-0000-4000-8000-000000000002', 'c1111111-1111-4111-8111-111111111111', 'c0000000-0000-4000-8000-000000000001', ((now() at time zone 'UTC')::date + 1), 'pending'),
  ('c1000000-0000-4000-8000-000000000003', 'c1111111-1111-4111-8111-111111111111', 'c0000000-0000-4000-8000-000000000002', (now() at time zone 'UTC')::date, 'pending'),
  ('c1000000-0000-4000-8000-000000000004', 'c1111111-1111-4111-8111-111111111111', 'c0000000-0000-4000-8000-000000000002', ((now() at time zone 'UTC')::date + 1), 'pending'),
  ('d1000000-0000-4000-8000-000000000001', 'd2222222-2222-4222-8222-222222222222', 'd0000000-0000-4000-8000-000000000001', (now() at time zone 'UTC')::date, 'pending');

-- Switch to User A
set local role authenticated;
set local request.jwt.claim.sub = 'c1111111-1111-4111-8111-111111111111';
set local request.jwt.claim.role = 'authenticated';

-- 1. Direct DELETE on public.tasks is denied for authenticated
select extensions.throws_ok(
  $$delete from public.tasks where id = 'c0000000-0000-4000-8000-000000000001'$$,
  '42501',
  'permission denied for table tasks',
  'direct DELETE on public.tasks is denied for authenticated'
);

-- 2. Direct UPDATE of archived_at on public.tasks is denied for authenticated
select extensions.throws_ok(
  $$update public.tasks set archived_at = now() where id = 'c0000000-0000-4000-8000-000000000001'$$,
  '42501',
  'permission denied for table tasks',
  'direct UPDATE of archived_at on public.tasks is denied for authenticated'
);

-- 3. Direct UPDATE of kind on public.tasks is denied for authenticated
select extensions.throws_ok(
  $$update public.tasks set kind = 'one_off' where id = 'c0000000-0000-4000-8000-000000000001'$$,
  '42501',
  'permission denied for table tasks',
  'direct UPDATE of kind on public.tasks is denied for authenticated'
);

-- 4. Direct UPDATE of editable column (title) still works for own task
select extensions.lives_ok(
  $$update public.tasks set title = 'A task renamed' where id = 'c0000000-0000-4000-8000-000000000001'$$,
  'direct UPDATE of title on own task succeeds'
);

-- Complete today's occurrence on task 1 so A has XP and Coins in ledgers before deleting
select extensions.is(
  (select public.complete_occurrence('c1000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000001'::uuid) ->> 'xp_awarded'),
  '20',
  'completing today occurrence on task 1 awards 20 XP'
);

-- 5. User A can delete their own task via delete_task
select extensions.is(
  (select public.delete_task('c0000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000002'::uuid) ->> 'pending_occurrences_deleted'),
  '1',
  'delete_task removes 1 pending occurrence'
);

-- 6. Task is soft-deleted (archived_at is set)
select extensions.ok(
  (select archived_at is not null from public.tasks where id = 'c0000000-0000-4000-8000-000000000001'),
  'delete_task sets archived_at on own task'
);

-- 7. Completed occurrence is preserved while pending occurrence is deleted
select extensions.is(
  (select count(*)::integer from public.task_occurrences where task_id = 'c0000000-0000-4000-8000-000000000001' and status = 'done'),
  1,
  'delete_task keeps completed occurrences intact'
);

-- 8. Exactly one task_deleted event logged
select extensions.is(
  (select count(*)::integer from public.events where client_event_id = 'e1000000-0000-4000-8000-000000000002'::uuid and type = 'task_deleted'),
  1,
  'delete_task writes one task_deleted event'
);

-- 9. Re-calling delete_task with same client_event_id is idempotent (no duplicate event)
select extensions.is(
  (select public.delete_task('c0000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000002'::uuid) ->> 'logged'),
  'false',
  'duplicate delete_task call with same client_event_id does not duplicate event'
);

-- 10. Deleting a task does not break XP ledger / user_state consistency
select extensions.is(
  (select xp_total from public.user_state where user_id = 'c1111111-1111-4111-8111-111111111111'),
  (select coalesce(sum(delta), 0)::integer from public.xp_ledger where user_id = 'c1111111-1111-4111-8111-111111111111'),
  'user_state.xp_total remains equal to SUM(xp_ledger.delta) after delete_task'
);

-- 11. Deleting a task does not break Coin ledger / user_state consistency
select extensions.is(
  (select coins from public.user_state where user_id = 'c1111111-1111-4111-8111-111111111111'),
  (select coalesce(sum(delta), 0)::integer from public.coin_ledger where user_id = 'c1111111-1111-4111-8111-111111111111'),
  'user_state.coins remains equal to SUM(coin_ledger.delta) after delete_task'
);

-- 12. User A cannot delete User B's task
select extensions.throws_ok(
  $$select public.delete_task('d0000000-0000-4000-8000-000000000001'::uuid, 'e1000000-0000-4000-8000-000000000003'::uuid)$$,
  'P0002',
  'Task not found or not owned by caller',
  'user A cannot delete user B task'
);

-- 13. Hardening (20261121000200): completing a future-dated occurrence is refused
select extensions.throws_ok(
  $$select public.complete_occurrence('c1000000-0000-4000-8000-000000000004'::uuid, 'e1000000-0000-4000-8000-000000000004'::uuid)$$,
  '22023',
  'Occurrence is in the future',
  'completing a future-dated occurrence is refused by hardening guard'
);

-- 14. Hardening (20261121000200): completing today works
select extensions.is(
  (select public.complete_occurrence('c1000000-0000-4000-8000-000000000003'::uuid, 'e1000000-0000-4000-8000-000000000005'::uuid) ->> 'xp_awarded'),
  '20',
  'completing today occurrence works with hardening guard active'
);

-- 15. Hardening (20261121000200): non-status update on future occurrence does NOT fire guard
reset role;
set local role postgres;
select extensions.lives_ok(
  $$update public.task_occurrences set scheduled_at = now() + interval '1 day' where id = 'c1000000-0000-4000-8000-000000000004'$$,
  'non-status update on future occurrence does not fire completion guard'
);

-- 16. Verify B's task and occurrence are still untouched
select extensions.ok(
  (select archived_at is null from public.tasks where id = 'd0000000-0000-4000-8000-000000000001'),
  'user B task remains unarchived after user A delete attempt'
);
select extensions.is(
  (select count(*)::integer from public.task_occurrences where id = 'd1000000-0000-4000-8000-000000000001' and status = 'pending'),
  1,
  'user B pending occurrence remains intact'
);

-- 17. Anon cannot call delete_task
set local role anon;
select extensions.throws_ok(
  $$select public.delete_task('c0000000-0000-4000-8000-000000000002'::uuid, 'e1000000-0000-4000-8000-000000000006'::uuid)$$,
  '42501',
  'permission denied for function delete_task',
  'anon cannot call delete_task'
);

select * from extensions.finish();
rollback;
