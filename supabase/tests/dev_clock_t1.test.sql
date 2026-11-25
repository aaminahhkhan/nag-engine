set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(7);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '7c7c7c7c-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
  'dev-clock-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
);

set local role authenticated;
set local request.jwt.claim.sub = '7c7c7c7c-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

-- 1. With dev_tools_enabled = true, dev_set_clock(+120) shifts _now() forward by ~2 hours
select extensions.is(
  (public.dev_set_clock(120) ->> 'dev_clock_offset_minutes')::integer,
  120,
  'dev_set_clock sets dev_clock_offset_minutes to 120 when enabled'
);

select extensions.ok(
  extract(epoch from (public._now() - pg_catalog.clock_timestamp())) between 7190 and 7210,
  '_now() applies +120 min offset when dev_tools_enabled is true'
);

-- 2. Moving clock +1 day (1440 min) allows close_day(current_date) to succeed (today becomes yesterday)
select extensions.is(
  (public.dev_set_clock(1440) ->> 'dev_clock_offset_minutes')::integer,
  1440,
  'dev_set_clock sets +1440 min (+1 day)'
);

select extensions.is(
  (public.close_day(current_date) ->> 'already_closed')::boolean,
  false,
  'close_day respects _now() shifted +1 day'
);

-- 3. When dev_tools_enabled is false, _now() ignores dev_clock_offset_minutes and returns real time
set local role postgres;
update public.config set value = 'false'::jsonb where key = 'dev_tools_enabled';

set local role authenticated;
set local request.jwt.claim.sub = '7c7c7c7c-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select extensions.ok(
  abs(extract(epoch from (public._now() - pg_catalog.clock_timestamp()))) < 5,
  '_now() ignores dev_clock_offset_minutes when dev_tools_enabled is false'
);

-- 4. dev_set_clock refuses when dev_tools_enabled is false
select extensions.throws_ok(
  $$ select public.dev_set_clock(60) $$,
  '55000',
  null,
  'dev_set_clock refuses when dev_tools_enabled is false'
);

-- 5. close_day(current_date) refuses again when flag is off (real time)
select extensions.throws_ok(
  $$ select public.close_day(current_date + 1) $$,
  '22023',
  null,
  'close_day refuses future date when dev_tools_enabled is false'
);

select * from extensions.finish();

rollback;
