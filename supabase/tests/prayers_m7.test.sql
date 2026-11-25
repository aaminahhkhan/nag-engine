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
    '77777777-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
    'prayer-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '77777777-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated',
    'prayer-user-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

-- Switch to User A
set local role authenticated;
set local request.jwt.claim.sub = '77777777-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

-- 1. RLS enabled
select extensions.is(
  (select relrowsecurity from pg_class where oid = 'public.prayer_occurrences'::regclass),
  true,
  'prayer_occurrences has RLS enabled'
);

-- 2. ensure_prayer_occurrences creates today's prayers
select extensions.is(
  public.ensure_prayer_occurrences(
    current_date,
    jsonb_build_array(
      jsonb_build_object(
        'prayer', 'fajr',
        'window_start', (now() - interval '2 hours')::text,
        'window_end', (now() - interval '1 hour')::text
      ),
      jsonb_build_object(
        'prayer', 'dhuhr',
        'window_start', (now() - interval '30 minutes')::text,
        'window_end', (now() + interval '2 hours')::text
      ),
      jsonb_build_object(
        'prayer', 'isha',
        'window_start', (now() + interval '4 hours')::text,
        'window_end', (now() + interval '6 hours')::text
      )
    )
  ),
  3,
  'ensure_prayer_occurrences inserts 3 prayer rows'
);

-- 3. Idempotent re-call inserts 0
select extensions.is(
  public.ensure_prayer_occurrences(
    current_date,
    jsonb_build_array(
      jsonb_build_object(
        'prayer', 'dhuhr',
        'window_start', (now() - interval '30 minutes')::text,
        'window_end', (now() + interval '2 hours')::text
      )
    )
  ),
  0,
  'ensure_prayer_occurrences is idempotent'
);

-- 4. Early mark (Isha in future) returns ok=false, reason=early_mark, 0 XP
select extensions.is(
  (
    public.mark_prayer(
      (select id from public.prayer_occurrences where prayer = 'isha' and occurrence_date = current_date),
      '77777777-0001-4000-8000-000000000001'::uuid
    ) ->> 'reason'
  ),
  'early_mark',
  'early prayer mark is rejected with early_mark'
);

select extensions.is(
  (select status from public.prayer_occurrences where prayer = 'isha' and occurrence_date = current_date),
  'pending',
  'early prayer remains pending'
);

select extensions.is(
  (select xp_total from public.user_state where user_id = '77777777-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'early prayer awards 0 XP'
);

-- 5. In-window mark (Dhuhr) awards XP and Coins
select extensions.is(
  (
    public.mark_prayer(
      (select id from public.prayer_occurrences where prayer = 'dhuhr' and occurrence_date = current_date),
      '77777777-0002-4000-8000-000000000002'::uuid
    ) ->> 'ok'
  ),
  'true',
  'in-window prayer mark succeeds'
);

select extensions.is(
  (select xp_total from public.user_state where user_id = '77777777-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  15,
  'in-window prayer awards 15 XP'
);

select extensions.is(
  (select coins from public.user_state where user_id = '77777777-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  5,
  'in-window prayer awards 5 Coins'
);

-- 6. Idempotent retry with same client_event_id does not duplicate XP
select extensions.is(
  (
    public.mark_prayer(
      (select id from public.prayer_occurrences where prayer = 'dhuhr' and occurrence_date = current_date),
      '77777777-0002-4000-8000-000000000002'::uuid
    ) ->> 'xp_total'
  )::integer,
  15,
  'idempotent mark_prayer retry keeps XP at 15'
);

-- 7. Unmark reverses XP and Coins exactly to 0
select extensions.is(
  (
    public.unmark_prayer(
      (select id from public.prayer_occurrences where prayer = 'dhuhr' and occurrence_date = current_date),
      '77777777-0003-4000-8000-000000000003'::uuid
    ) ->> 'xp_total'
  )::integer,
  0,
  'unmark_prayer reverses XP to 0'
);

-- 8. Switch to User B: cannot see User A's prayer_occurrences
set local request.jwt.claim.sub = '77777777-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

select extensions.is(
  (select count(*)::integer from public.prayer_occurrences),
  0,
  'User B cannot read User A prayer_occurrences'
);

select * from extensions.finish();

rollback;
