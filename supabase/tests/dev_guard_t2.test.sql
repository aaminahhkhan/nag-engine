set search_path = extensions, public;

begin;

set local role postgres;
set local statement_timeout = 0;

select extensions.plan(5);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    '72727272-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'authenticated', 'authenticated',
    'dev-guard-a@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  ),
  (
    '72727272-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'authenticated', 'authenticated',
    'dev-guard-b@example.test', '', now(), '{}'::jsonb, '{}'::jsonb, now(), now()
  );

-- Seed data for User A and User B to verify dev_reset_my_test_data isolation
set local role authenticated;
set local request.jwt.claim.sub = '72727272-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select public.dev_seed_tasks(2, 2::smallint, false, 'one_off', null, current_date);
select public.dev_set_xp(120);

set local request.jwt.claim.sub = '72727272-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select public.dev_seed_tasks(1, 2::smallint, false, 'one_off', null, current_date);

-- 1. User A runs dev_reset_my_test_data -> wipes only User A rows, preserves auth.users & User B
set local request.jwt.claim.sub = '72727272-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

select extensions.is(
  (public.dev_reset_my_test_data() ->> 'trust')::integer,
  20,
  'dev_reset_my_test_data resets caller trust to 20'
);
select extensions.is(
  (select count(*)::integer from public.tasks where user_id = '72727272-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  0,
  'dev_reset_my_test_data removes caller tasks'
);

set local role postgres;
select extensions.is(
  (select count(*)::integer from auth.users where id = '72727272-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
  1,
  'dev_reset_my_test_data never deletes auth.users row'
);
select extensions.is(
  (select count(*)::integer from public.tasks where user_id = '72727272-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
  1,
  'dev_reset_my_test_data never touches another user rows'
);

-- 2. Dynamic pg_proc check: disable dev_tools_enabled and prove EVERY public.dev_% function refuses with 55000!
update public.config set value = 'false'::jsonb where key = 'dev_tools_enabled';

set local role authenticated;
set local request.jwt.claim.sub = '72727272-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
set local request.jwt.claim.role = 'authenticated';

select extensions.lives_ok(
  $$
    do $guard$
    declare
      v_fn record;
      v_args text;
      v_sql text;
      v_checked integer := 0;
    begin
      for v_fn in
        select p.oid, p.proname, p.proargtypes
        from pg_catalog.pg_proc as p
        where p.pronamespace = 'public'::regnamespace
          and p.proname like 'dev\_%' escape '\'
        order by p.proname, p.oid
      loop
        select coalesce(
          string_agg('null::' || format_type(t.arg_oid, null), ', ' order by t.ord),
          ''
        )
        into v_args
        from unnest(v_fn.proargtypes) with ordinality as t(arg_oid, ord);

        v_sql := format('select public.%I(%s)', v_fn.proname, v_args);
        begin
          execute v_sql;
          raise exception 'UNPROTECTED DEV FUNCTION: % did not raise 55000 when dev_tools_enabled = false', v_fn.proname;
        exception
          when sqlstate '55000' then
            v_checked := v_checked + 1;
          when others then
            raise exception 'DEV FUNCTION % raised unexpected SQLSTATE % (%) instead of 55000', v_fn.proname, sqlstate, sqlerrm;
        end;
      end loop;

      if v_checked < 15 then
        raise exception 'Expected at least 15 dev_* functions in public schema, only checked %', v_checked;
      end if;
    end;
    $guard$;
  $$,
  'every public.dev_% function in pg_proc refuses with SQLSTATE 55000 when dev_tools_enabled is false'
);

select * from extensions.finish();

rollback;
