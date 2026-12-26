set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(18);

-- Seed two users
insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    '71717171-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
    'm7-spec-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '71717171-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated',
    'm7-spec-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

-- Configure User A location (Faisalabad) and seed prayer_times_cache as service_role/postgres
update public.profiles
set timezone = 'UTC',
    prayer_location = '{"lat":31.4504,"lng":73.1350,"method":1,"school":1,"enabled":true}'::jsonb
where user_id = '71717171-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

insert into public.prayer_times_cache (
  occurrence_date, lat_rounded, lng_rounded, method_id, school, times
) values (
  current_date,
  31.45,
  73.14,
  1,
  1,
  '{"Fajr":"05:00","Sunrise":"06:30","TimeZone":"UTC","Dhuhr":"12:00","Asr":"15:30","Maghrib":"17:30","Isha":"19:00","NextFajr":"05:01"}'::jsonb
)
on conflict (occurrence_date, lat_rounded, lng_rounded, method_id, school) do update
  set times = excluded.times;

-- 1. Anon denied on tables & RPCs
set local role anon;
select extensions.throws_ok(
  $$ select public.ensure_prayer_occurrences(current_date) $$,
  '42501',
  null,
  'anon denied execute on ensure_prayer_occurrences'
);
select extensions.throws_ok(
  $$ select public.mark_prayer('fajr', current_date, '71717171-0000-4000-8000-000000000000'::uuid) $$,
  '42501',
  null,
  'anon denied execute on mark_prayer'
);

-- Switch to authenticated User A
set local role authenticated;
set local request.jwt.claim.sub = '71717171-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

-- 2. Cache table is private to server; clients cannot enumerate or write locations.
select extensions.throws_ok(
  $$ select count(*) from public.prayer_times_cache $$,
  '42501',null,'authenticated client cannot enumerate prayer_times_cache'
);

select extensions.throws_ok(
  $$
    insert into public.prayer_times_cache (occurrence_date, lat_rounded, lng_rounded, method_id, school, times)
    values (current_date + 1, 10.00, 10.00, 1, 1, '{}'::jsonb)
  $$,
  '42501',
  null,
  'authenticated client cannot write to prayer_times_cache'
);

-- 3. ensure_prayer_occurrences creates 5 rows
select extensions.is(
  public.ensure_prayer_occurrences(current_date),
  5,
  'ensure_prayer_occurrences creates 5 prayer rows'
);

-- Adjust windows as postgres to deterministically test early, in-window, and late marks
set local role postgres;
update public.prayer_occurrences
set window_start = now() - interval '3 hours',
    window_end   = now() - interval '1 hour'
where user_id = '71717171-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and prayer = 'fajr' and occurrence_date = current_date;

update public.prayer_occurrences
set window_start = now() - interval '30 minutes',
    window_end   = now() + interval '1 hour'
where user_id = '71717171-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and prayer = 'dhuhr' and occurrence_date = current_date;

update public.prayer_occurrences
set window_start = now() + interval '3 hours',
    window_end   = now() + interval '5 hours'
where user_id = '71717171-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and prayer = 'isha' and occurrence_date = current_date;

-- Back to User A
set local role authenticated;
set local request.jwt.claim.sub = '71717171-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

-- 4. In-window mark awards 10 XP once and is idempotent on client_event_id
select extensions.is(
  (public.mark_prayer('dhuhr', current_date, '71717171-0001-4000-8000-000000000001'::uuid) ->> 'xp_awarded')::integer,
  10,
  'in-window prayer mark awards 10 XP'
);
select extensions.is(
  (public.mark_prayer('dhuhr', current_date, '71717171-0001-4000-8000-000000000001'::uuid) ->> 'xp_total')::integer,
  10,
  'idempotent retry keeps xp_total at 10'
);
select extensions.is(
  (select count(*)::integer from public.events where client_event_id = '71717171-0001-4000-8000-000000000001'::uuid),
  1,
  'event written exactly once for idempotent mark_prayer'
);

-- 5. Late mark gives half XP (5 XP)
select extensions.is(
  (public.mark_prayer('fajr', current_date, '71717171-0002-4000-8000-000000000002'::uuid) ->> 'xp_awarded')::integer,
  5,
  'late prayer mark awards half XP (5)'
);

-- 6. Unmark reverses exact XP (10 + 5 - 10 = 5, then - 5 = 0)
select extensions.is(
  (public.unmark_prayer('dhuhr', current_date, '71717171-0003-4000-8000-000000000003'::uuid) ->> 'xp_total')::integer,
  5,
  'unmark_prayer reverses dhuhr XP exactly'
);
select extensions.is(
  (public.unmark_prayer('fajr', current_date, '71717171-0004-4000-8000-000000000004'::uuid) ->> 'xp_total')::integer,
  0,
  'unmark_prayer reverses late fajr XP exactly to 0'
);

-- 7. Early marks refused and counted; 3rd locks the day
select extensions.is(
  (public.mark_prayer('isha', current_date, '71717171-0005-4000-8000-000000000005'::uuid) ->> 'attempt')::integer,
  1,
  '1st early mark returns attempt=1'
);
select extensions.is(
  (public.mark_prayer('isha', current_date, '71717171-0006-4000-8000-000000000006'::uuid) ->> 'attempt')::integer,
  2,
  '2nd early mark returns attempt=2'
);
select extensions.is(
  (public.mark_prayer('isha', current_date, '71717171-0007-4000-8000-000000000007'::uuid) ->> 'locked')::boolean,
  true,
  '3rd early mark sets locked=true until next prayer'
);
-- Even while upcoming prayers are locked, due/in-window dhuhr remains markable!
select extensions.is(
  (public.mark_prayer('dhuhr', current_date, '71717171-0008-4000-8000-000000000008'::uuid) ->> 'ok')::boolean,
  true,
  'due prayer remains markable even while upcoming prayers are locked'
);
select extensions.is(
  (select xp_total from public.user_state where user_id = '71717171-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  10,
  'due prayer awards 10 XP while upcoming prayers remain locked'
);

-- 8. Cross-user isolation: User B cannot read User A rows or locks
set local request.jwt.claim.sub = '71717171-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select extensions.is(
  (select count(*)::integer from public.prayer_occurrences),
  0,
  'User B cannot read User A prayer_occurrences'
);
select extensions.is(
  (select count(*)::integer from public.prayer_daily_locks),
  0,
  'User B cannot read User A prayer_daily_locks'
);

select * from extensions.finish();

rollback;
