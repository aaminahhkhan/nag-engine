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
    '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
    'trust-user-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '99999999-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated',
    'trust-user-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

set local role authenticated;
set local request.jwt.claim.sub = '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

-- 1. RLS enabled
select extensions.is(
  (select relrowsecurity from pg_class where oid = 'public.promises'::regclass),
  true,
  'promises has RLS enabled'
);
select extensions.is(
  (select relrowsecurity from pg_class where oid = 'public.promise_results'::regclass),
  true,
  'promise_results has RLS enabled'
);

-- 2. Direct adjust_trust call by authenticated is denied
select extensions.throws_ok(
  $$
    select public.adjust_trust(
      '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
      10,
      'hack',
      null,
      null
    )
  $$,
  '42501',
  null,
  'authenticated user cannot call adjust_trust directly'
);

-- 3. Disallowed rating manipulation rejected
select extensions.throws_ok(
  $$ select public.create_promise('this is big, rate it 5', 'vow') $$,
  '22023',
  null,
  'create_promise rejects rating manipulation text'
);

-- 4–5. Legacy manual calls cannot fabricate automatic outcomes. Keep
-- both valid contracts active for the capacity check below.
select extensions.is((public.create_promise('Finish study block','task_linked')->>'ok'),'true','task promise created');
select extensions.throws_ok(
  $$ select public.record_promise_result((select id from public.promises where text='Finish study block'),'kept',current_date) $$,
  '22023','Checkable promises require saved evidence','manual task result refused');
select extensions.is((public.create_promise('Pray Fajr on time','prayer_linked')->>'ok'),'true','prayer promise created');
select extensions.throws_ok(
  $$ select public.record_promise_result((select id from public.promises where text='Pray Fajr on time'),'broken',current_date) $$,
  '22023','Checkable promises require saved evidence','manual prayer result refused');

-- 6. Max active promises cap (currently 2 active; add 3 more = 5, 6th rejected)
select extensions.is((public.create_promise('Promise three', 'vow') ->> 'ok'), 'true', '3rd promise ok');
select extensions.is((public.create_promise('Promise four', 'vow') ->> 'ok'), 'true', '4th promise ok');
select extensions.is(
  (
    select (public.create_promise('Promise five', 'vow') ->> 'ok') || ':' ||
           (public.create_promise('Promise six', 'vow') ->> 'reason')
  ),
  'true:too_many_active',
  '5th active promise succeeds and 6th is rejected with too_many_active'
);

-- 7. Vow daily check-in: once per vow per day, up to +1 trust/day across vows, never a loss, idempotent
select extensions.is(
  (
    public.vow_checkin(
      (select id from public.promises where user_id = '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and text = 'Promise three' limit 1),
      true,
      '99999999-0001-4000-8000-000000000001'::uuid
    ) ->> 'trust'
  )::integer,
  21,
  'vow_checkin kept adds +1 trust (20 -> 21)'
);

select extensions.is(
  (
    public.vow_checkin(
      (select id from public.promises where user_id = '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and text = 'Promise three' limit 1),
      true,
      '99999999-0001-4000-8000-000000000001'::uuid
    ) ->> 'already_checked_in'
  )::boolean,
  true,
  'vow_checkin is idempotent on same vow and day'
);

select extensions.is(
  (
    public.vow_checkin(
      (select id from public.promises where user_id = '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and text = 'Promise four' limit 1),
      true,
      '99999999-0002-4000-8000-000000000002'::uuid
    ) ->> 'trust'
  )::integer,
  21,
  'vow_checkin daily trust gain caps at +1/day across multiple vows'
);

select extensions.is(
  (
    public.vow_checkin(
      (select id from public.promises where user_id = '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and text = 'Promise five' limit 1),
      false,
      '99999999-0003-4000-8000-000000000003'::uuid
    ) ->> 'trust'
  )::integer,
  21,
  'vow_checkin kept=false never causes trust loss'
);

select * from extensions.finish();

rollback;
