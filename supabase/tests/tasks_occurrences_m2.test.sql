set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(61);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
    'm2-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated',
    'm2-user-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

insert into public.tasks (id, user_id, title, kind, effort, important) values
  ('10000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Normal task', 'one_off', 2, false),
  ('10000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Important task', 'one_off', 3, true),
  ('10000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Trivial one', 'one_off', 1, false),
  ('10000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Trivial two', 'one_off', 1, false),
  ('10000000-0000-4000-8000-000000000005', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Trivial three', 'one_off', 1, false),
  ('10000000-0000-4000-8000-000000000006', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Trivial four', 'one_off', 1, false),
  ('10000000-0000-4000-8000-000000000007', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Old pending task', 'one_off', 2, false),
  ('10000000-0000-4000-8000-000000000008', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Old done task', 'one_off', 2, false),
  ('20000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B task', 'one_off', 2, false),
  ('20000000-0000-4000-8000-000000000002', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B trivial one', 'one_off', 1, false),
  ('20000000-0000-4000-8000-000000000003', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B trivial two', 'one_off', 1, false),
  ('20000000-0000-4000-8000-000000000004', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'B trivial three', 'one_off', 1, false);

insert into public.task_occurrences (
  id, user_id, task_id, occurrence_date, status, completed_at, xp_awarded, coins_awarded
) values
  ('30000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '10000000-0000-4000-8000-000000000001', public._profile_local_date(clock_timestamp(), 'Asia/Karachi'), 'pending', null, 0, 0),
  ('30000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '10000000-0000-4000-8000-000000000002', public._profile_local_date(clock_timestamp(), 'Asia/Karachi'), 'pending', null, 0, 0),
  ('30000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '10000000-0000-4000-8000-000000000003', public._profile_local_date(clock_timestamp(), 'Asia/Karachi'), 'pending', null, 0, 0),
  ('30000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '10000000-0000-4000-8000-000000000004', public._profile_local_date(clock_timestamp(), 'Asia/Karachi'), 'pending', null, 0, 0),
  ('30000000-0000-4000-8000-000000000005', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '10000000-0000-4000-8000-000000000005', public._profile_local_date(clock_timestamp(), 'Asia/Karachi'), 'pending', null, 0, 0),
  ('30000000-0000-4000-8000-000000000006', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '10000000-0000-4000-8000-000000000006', public._profile_local_date(clock_timestamp(), 'Asia/Karachi'), 'pending', null, 0, 0),
  ('30000000-0000-4000-8000-000000000007', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '10000000-0000-4000-8000-000000000007', public._profile_local_date(clock_timestamp(), 'Asia/Karachi') - 3, 'pending', null, 0, 0),
  ('30000000-0000-4000-8000-000000000008', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '10000000-0000-4000-8000-000000000008', public._profile_local_date(clock_timestamp(), 'Asia/Karachi') - 3, 'done', clock_timestamp() - interval '3 days', 20, 4),
  ('40000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '20000000-0000-4000-8000-000000000001', public._profile_local_date(clock_timestamp(), 'Asia/Karachi'), 'pending', null, 0, 0),
  ('40000000-0000-4000-8000-000000000002', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '20000000-0000-4000-8000-000000000002', date '2026-11-21', 'done', timestamptz '2026-11-21 18:30:00+00', 10, 2),
  ('40000000-0000-4000-8000-000000000003', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '20000000-0000-4000-8000-000000000003', date '2026-11-21', 'done', timestamptz '2026-11-21 18:30:00+00', 10, 2),
  ('40000000-0000-4000-8000-000000000004', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '20000000-0000-4000-8000-000000000004', date '2026-11-21', 'done', timestamptz '2026-11-21 18:30:00+00', 10, 2);

insert into public.events (user_id, client_event_id, type, screen, occurred_at)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '50000000-0000-4000-8000-000000000001', 'app_opened', 'home', now());
insert into public.xp_ledger (user_id, delta, reason) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 10, 'fixture');
insert into public.coin_ledger (user_id, delta, reason) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 2, 'fixture');
insert into public.trust_ledger (user_id, delta, reason) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 1, 'fixture');
insert into public.unlock_registry (id, kind, name)
values ('60000000-0000-4000-8000-000000000001', 'feature', 'm2 fixture');
insert into public.user_unlocks (user_id, unlock_id)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '60000000-0000-4000-8000-000000000001');
insert into public.occurrence_action_results (user_id, client_event_id, action, occurrence_id, result)
values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '70000000-0000-4000-8000-000000000001', 'complete', '40000000-0000-4000-8000-000000000001', '{}'::jsonb);

select extensions.is(
  (select pg_catalog.jsonb_build_object('gender', gender, 'timezone', timezone, 'intensity', intensity, 'nags_enabled', nags_enabled)
   from public.profiles where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  '{"gender":"unset","timezone":"UTC","intensity":2,"nags_enabled":true}'::jsonb,
  'signup trigger initializes profile defaults'
);
select extensions.is(
  (select pg_catalog.jsonb_build_object('xp_total', xp_total, 'level', level, 'coins', coins, 'trust', trust)
   from public.user_state where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  '{"xp_total":0,"level":1,"coins":0,"trust":20}'::jsonb,
  'signup trigger initializes user state defaults'
);
update public.profiles set timezone = 'Asia/Karachi'
where user_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

select extensions.is(
  (select pg_catalog.jsonb_object_agg(key, value) from public.config
   where key = any(array['xp_per_effort', 'important_multiplier', 'coins_divisor', 'trivial_full_xp_per_day', 'level_xp_base', 'edit_window_days'])),
  '{"xp_per_effort":10,"important_multiplier":1.5,"coins_divisor":5,"trivial_full_xp_per_day":3,"level_xp_base":50,"edit_window_days":2}'::jsonb,
  'task reward and edit-window config values are seeded'
);
select extensions.is((select relrowsecurity from pg_class where oid = 'public.occurrence_action_results'::regclass), true, 'action result cache has RLS enabled');
select extensions.is(
  (select pg_catalog.jsonb_agg(
     pg_catalog.jsonb_build_object('local', local_attribute.attname, 'referenced', referenced_attribute.attname)
     order by key_columns.ordinality
   )
   from pg_constraint as constraints
   cross join lateral unnest(constraints.conkey, constraints.confkey) with ordinality
     as key_columns(local_attnum, referenced_attnum, ordinality)
   join pg_attribute as local_attribute
     on local_attribute.attrelid = constraints.conrelid and local_attribute.attnum = key_columns.local_attnum
   join pg_attribute as referenced_attribute
     on referenced_attribute.attrelid = constraints.confrelid and referenced_attribute.attnum = key_columns.referenced_attnum
   where constraints.conname = 'task_occurrences_task_owner_fkey'
     and constraints.conrelid = 'public.task_occurrences'::regclass
     and constraints.confrelid = 'public.tasks'::regclass
     and constraints.contype = 'f' and constraints.convalidated),
  '[{"local":"task_id","referenced":"id"},{"local":"user_id","referenced":"user_id"}]'::jsonb,
  'task ownership foreign key includes user_id on both sides'
);
select extensions.is(
  (select pg_catalog.count(*)::integer from pg_proc
   where oid in (
     'public.ensure_occurrences(date)'::regprocedure,
     'public.create_task(text,text,smallint,boolean,time,integer,jsonb,date)'::regprocedure,
     'public.complete_occurrence(uuid,uuid)'::regprocedure,
     'public.uncomplete_occurrence(uuid,uuid)'::regprocedure
   ) and prosecdef and proconfig @> array['search_path=""']::text[]),
  4,
  'all four state-changing RPCs are security definer with empty search_path'
);
select extensions.is((select pg_catalog.count(*)::integer from pg_proc where oid in (
  'public.ensure_occurrences(date)'::regprocedure,
  'public.create_task(text,text,smallint,boolean,time,integer,jsonb,date)'::regprocedure,
  'public.complete_occurrence(uuid,uuid)'::regprocedure,
  'public.uncomplete_occurrence(uuid,uuid)'::regprocedure
) and not has_function_privilege('anon', oid, 'EXECUTE')), 4, 'anon cannot execute any state-changing RPC');
select extensions.is((select pg_catalog.count(*)::integer from pg_proc where oid in (
  'public.ensure_occurrences(date)'::regprocedure,
  'public.create_task(text,text,smallint,boolean,time,integer,jsonb,date)'::regprocedure,
  'public.complete_occurrence(uuid,uuid)'::regprocedure,
  'public.uncomplete_occurrence(uuid,uuid)'::regprocedure
) and has_function_privilege('authenticated', oid, 'EXECUTE')), 4, 'authenticated can execute all four RPCs');
select extensions.is((select pg_catalog.count(*)::integer from pg_proc where oid in (
  'public.ensure_occurrences(date)'::regprocedure,
  'public.create_task(text,text,smallint,boolean,time,integer,jsonb,date)'::regprocedure,
  'public.complete_occurrence(uuid,uuid)'::regprocedure,
  'public.uncomplete_occurrence(uuid,uuid)'::regprocedure
) and not has_function_privilege('service_role', oid, 'EXECUTE')), 4, 'service_role has no direct execute grants on the RPCs');
select extensions.is((select relrowsecurity from pg_class where oid = 'public.occurrence_action_results'::regclass), true, 'action result cache is RLS protected');
select extensions.is(public._profile_local_date(timestamptz '2026-11-21 18:30:00+00', 'Asia/Karachi'), date '2026-11-21', '23:30 Asia/Karachi is the first local day');
select extensions.is(public._profile_local_date(timestamptz '2026-11-21 19:30:00+00', 'Asia/Karachi'), date '2026-11-22', '00:30 Asia/Karachi is the next local day');
select extensions.is(public._completed_trivial_count('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', timestamptz '2026-11-21 18:30:00+00', 'Asia/Karachi'), 3, 'three trivial completions count at 23:30 local');
select extensions.is(public._completed_trivial_count('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', timestamptz '2026-11-21 19:30:00+00', 'Asia/Karachi'), 0, 'trivial count resets at 00:30 local');

set local role authenticated;
set local request.jwt.claim.sub = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select extensions.is_empty('select 1 from public.occurrence_action_results where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'user A cannot read user B action results');

select extensions.is((select pg_catalog.count(*)::integer from public.create_task(
  'API one-off', 'one_off', 2::smallint, false, time '10:00', 30, null::jsonb,
  (clock_timestamp() at time zone 'Asia/Karachi')::date
)), 1, 'create_task creates a one-off task');
select extensions.is((select pg_catalog.count(*)::integer from public.tasks as tasks
  join public.task_occurrences as occurrences on occurrences.task_id = tasks.id and occurrences.user_id = tasks.user_id
  where tasks.user_id = auth.uid() and tasks.title = 'API one-off'), 1, 'create_task creates its one-off occurrence atomically');

select extensions.is((select pg_catalog.count(*)::integer from public.create_task(
  'Matching routine', 'routine', 1::smallint, false, null, null,
  pg_catalog.jsonb_build_object('days', pg_catalog.jsonb_build_array(extract(isodow from (clock_timestamp() at time zone 'Asia/Karachi')::date)::integer)),
  null
)), 1, 'create_task accepts an ISO weekday routine');
select extensions.is((select pg_catalog.count(*)::integer from public.create_task(
  'Nonmatching routine', 'routine', 1::smallint, false, null, null,
  pg_catalog.jsonb_build_object('days', pg_catalog.jsonb_build_array((extract(isodow from (clock_timestamp() at time zone 'Asia/Karachi')::date)::integer % 7) + 1)),
  null
)), 1, 'create_task accepts a nonmatching weekday routine');
select extensions.is(public.ensure_occurrences((clock_timestamp() at time zone 'Asia/Karachi')::date), 1, 'ensure_occurrences creates only the matching weekday occurrence');
select extensions.is(public.ensure_occurrences((clock_timestamp() at time zone 'Asia/Karachi')::date), 0, 'ensure_occurrences is idempotent');
select extensions.is((select pg_catalog.count(*)::integer from public.task_occurrences as occurrences
  join public.tasks as tasks on tasks.id = occurrences.task_id and tasks.user_id = occurrences.user_id
  where tasks.user_id = auth.uid() and tasks.title = 'Matching routine'), 1, 'matching routine has one occurrence');
select extensions.is((select pg_catalog.count(*)::integer from public.task_occurrences as occurrences
  join public.tasks as tasks on tasks.id = occurrences.task_id and tasks.user_id = occurrences.user_id
  where tasks.user_id = auth.uid() and tasks.title = 'Nonmatching routine'), 0, 'nonmatching routine has no occurrence');
select extensions.is(public.ensure_occurrences((clock_timestamp() at time zone 'Asia/Karachi')::date - 1), 0, 'ensure_occurrences never backfills past dates');

select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001')->>'xp_awarded')::integer, 20, 'effort 2 awards 20 XP');
select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001')->>'coins_awarded')::integer, 4, 'effort 2 awards 4 Coins');
select extensions.is(public.complete_occurrence('30000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001'),
  (select result from public.occurrence_action_results where user_id = auth.uid() and client_event_id = '80000000-0000-4000-8000-000000000001'),
  'same client_event_id returns the stored completion result');
select extensions.is((select pg_catalog.count(*)::integer from public.xp_ledger where user_id = auth.uid() and ref_id = '30000000-0000-4000-8000-000000000001'), 1, 'idempotent completion adds no duplicate XP ledger row');
select extensions.throws_ok($$select public.complete_occurrence('30000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000002')$$, '55000', 'Occurrence is already done', 'a second distinct completion is refused');
select extensions.is((select pg_catalog.jsonb_build_object('xp_total', xp_total, 'coins', coins, 'level', level)
  from public.user_state where user_id = auth.uid()), '{"xp_total":20,"coins":4,"level":1}'::jsonb, 'completion updates totals and level');
select extensions.is((public.uncomplete_occurrence('30000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000003')->>'xp_reversed')::integer, -20, 'uncomplete reverses exact XP');
select extensions.is((public.uncomplete_occurrence('30000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000003')->>'coins_reversed')::integer, -4, 'uncomplete reverses exact Coins');
select extensions.is((select pg_catalog.jsonb_build_object('xp_total', xp_total, 'coins', coins, 'level', level)
  from public.user_state where user_id = auth.uid()), '{"xp_total":0,"coins":0,"level":1}'::jsonb, 'uncomplete restores totals and level');
select extensions.is((select pg_catalog.jsonb_build_object(
    'xp_ledger', (select coalesce(pg_catalog.sum(delta), 0) from public.xp_ledger where user_id = auth.uid()),
    'coin_ledger', (select coalesce(pg_catalog.sum(delta), 0) from public.coin_ledger where user_id = auth.uid()),
    'xp_total', (select xp_total from public.user_state where user_id = auth.uid()),
    'coins', (select coins from public.user_state where user_id = auth.uid())
  )), '{"xp_ledger":0,"coin_ledger":0,"xp_total":0,"coins":0}'::jsonb, 'ledger sums equal state totals after reversal');
select extensions.is(public.uncomplete_occurrence('30000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000003'),
  (select result from public.occurrence_action_results where user_id = auth.uid() and client_event_id = '80000000-0000-4000-8000-000000000003'),
  'same uncomplete client_event_id returns the stored result');
select extensions.is((select pg_catalog.count(*)::integer from public.xp_ledger where user_id = auth.uid() and ref_id = '30000000-0000-4000-8000-000000000001'), 2, 'idempotent uncomplete adds no duplicate XP ledger row');

select extensions.throws_ok($$select public.complete_occurrence('40000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000004')$$, 'P0002', 'Occurrence not found or not owned by caller', 'user A cannot complete user B occurrence');
select extensions.throws_ok($$select public.uncomplete_occurrence('40000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000005')$$, 'P0002', 'Occurrence not found or not owned by caller', 'user A cannot uncomplete user B occurrence');
select extensions.is_empty('select 1 from public.task_occurrences where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'user A cannot read user B occurrences');

select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000006')->>'xp_awarded')::integer, 45, 'important multiplier produces 45 XP');
select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000006')->>'coins_awarded')::integer, 9, 'important multiplier produces 9 Coins');
select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000007')->>'level')::integer, 2, 'level formula advances at 65 XP');
select extensions.is((public.uncomplete_occurrence('30000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000008')->>'level')::integer, 1, 'uncomplete recomputes level after reversal');

select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000009')->>'xp_awarded')::integer, 10, 'first trivial completion earns full XP');
select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000004', '80000000-0000-4000-8000-000000000010')->>'xp_awarded')::integer, 10, 'second trivial completion earns full XP');
select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000005', '80000000-0000-4000-8000-000000000011')->>'xp_awarded')::integer, 10, 'third trivial completion earns full XP');
select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000006', '80000000-0000-4000-8000-000000000012')->>'xp_awarded')::integer, 5, 'fourth trivial completion earns half XP');
select extensions.is((public.complete_occurrence('30000000-0000-4000-8000-000000000006', '80000000-0000-4000-8000-000000000012')->>'coins_awarded')::integer, 1, 'half-XP trivial completion earns floored Coins');

select extensions.throws_ok($$select public.complete_occurrence('30000000-0000-4000-8000-000000000007', '80000000-0000-4000-8000-000000000013')$$, '22023', 'Occurrence is outside the edit window', 'completion outside edit window is refused');
select extensions.throws_ok($$select public.uncomplete_occurrence('30000000-0000-4000-8000-000000000008', '80000000-0000-4000-8000-000000000014')$$, '22023', 'Occurrence is outside the edit window', 'uncomplete outside edit window is refused');

set local role postgres;
delete from auth.users where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select extensions.is_empty('select 1 from auth.users where id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion removes auth user');
select extensions.is_empty('select 1 from public.profiles where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades profile');
select extensions.is_empty('select 1 from public.tasks where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades tasks');
select extensions.is_empty('select 1 from public.task_occurrences where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades occurrences');
select extensions.is_empty('select 1 from public.events where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades events');
select extensions.is_empty('select 1 from public.user_state where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades user state');
select extensions.is_empty('select 1 from public.xp_ledger where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades XP ledger');
select extensions.is_empty('select 1 from public.coin_ledger where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades coin ledger');
select extensions.is_empty('select 1 from public.trust_ledger where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades trust ledger');
select extensions.is_empty('select 1 from public.user_unlocks where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades unlocks');
select extensions.is_empty('select 1 from public.occurrence_action_results where user_id = ''bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb''', 'account deletion cascades action results');

select * from extensions.finish();
rollback;