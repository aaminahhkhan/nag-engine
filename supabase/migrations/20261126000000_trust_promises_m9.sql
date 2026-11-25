-- Milestone 9: Trust Engine (adjust_trust), promises, promise_results,
-- anti-gaming server validation, active promise cap, daily trust gain cap,
-- and level-tied trust ceiling.

-- 1. promises table
create table public.promises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  text text not null,
  check_type text not null check (
    check_type in ('task_linked', 'time_based', 'prayer_linked', 'streak', 'proof', 'app_usage', 'vow')
  ),
  params jsonb not null default '{}'::jsonb,
  weight smallint not null default 1 check (weight between 1 and 5),
  status text not null default 'active' check (status in ('active', 'kept', 'broken', 'ended')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create index promises_user_status_idx
  on public.promises (user_id, status, created_at desc);

alter table public.promises enable row level security;

create policy promises_select_own on public.promises
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.promises from public, anon, authenticated;
grant select on public.promises to authenticated;
grant all privileges on public.promises to service_role;

-- 2. promise_results table (daily check log per promise)
create table public.promise_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  promise_id uuid not null,
  result_date date not null,
  result text not null check (result in ('kept', 'broken')),
  trust_delta integer not null default 0,
  created_at timestamptz not null default now(),
  unique (promise_id, result_date),
  constraint promise_results_promise_owner_fkey
    foreign key (promise_id, user_id)
    references public.promises (id, user_id) on delete cascade
);

create index promise_results_user_date_idx
  on public.promise_results (user_id, result_date desc);

alter table public.promise_results enable row level security;

create policy promise_results_select_own on public.promise_results
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.promise_results from public, anon, authenticated;
grant select on public.promise_results to authenticated;
grant all privileges on public.promise_results to service_role;

-- 3. Server trust & promise config
insert into public.config (key, value) values
  ('trust_daily_gain_cap', '6'::jsonb),
  ('trust_ceiling_base', '25'::jsonb),
  ('trust_ceiling_per_level', '3'::jsonb),
  ('max_active_promises', '5'::jsonb),
  (
    'promise_weights',
    '{"vow":1,"task_linked":3,"prayer_linked":3,"streak":4,"time_based":3,"proof":3,"app_usage":4}'::jsonb
  )
on conflict (key) do update set value = excluded.value;

-- 4. Server-only helper: adjust_trust(...)
-- Enforces daily positive gain cap, level-tied trust ceiling (min(100, 25 + 3*level)),
-- fast losses (clamped at 0), append-only trust_ledger, and user_state.trust update.
create or replace function public.adjust_trust(
  p_user_id uuid,
  p_delta integer,
  p_reason text,
  p_ref_type text default null,
  p_ref_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := pg_catalog.now();
  v_timezone text;
  v_today date;
  v_level integer;
  v_current_trust integer;
  v_daily_cap integer;
  v_ceiling_base integer;
  v_ceiling_per_level integer;
  v_ceiling integer;
  v_gained_today integer;
  v_remaining_daily integer;
  v_applied_delta integer := 0;
  v_next_trust integer;
  v_capped boolean := false;
begin
  if p_user_id is null then
    raise exception 'user_id is required' using errcode = '22023';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = p_user_id;

  v_today := (v_now at time zone coalesce(v_timezone, 'UTC'))::date;

  select state.level, state.trust
  into v_level, v_current_trust
  from public.user_state as state
  where state.user_id = p_user_id
  for update;

  if not found then
    raise exception 'User state not found' using errcode = 'P0002';
  end if;

  select coalesce((config.value #>> '{}')::integer, 6) into v_daily_cap
  from public.config as config where config.key = 'trust_daily_gain_cap';
  select coalesce((config.value #>> '{}')::integer, 25) into v_ceiling_base
  from public.config as config where config.key = 'trust_ceiling_base';
  select coalesce((config.value #>> '{}')::integer, 3) into v_ceiling_per_level
  from public.config as config where config.key = 'trust_ceiling_per_level';

  v_daily_cap := coalesce(v_daily_cap, 6);
  v_ceiling_base := coalesce(v_ceiling_base, 25);
  v_ceiling_per_level := coalesce(v_ceiling_per_level, 3);
  v_ceiling := least(100, v_ceiling_base + v_ceiling_per_level * greatest(v_level, 1));

  if p_delta > 0 then
    select coalesce(pg_catalog.sum(tl.delta), 0)::integer into v_gained_today
    from public.trust_ledger as tl
    where tl.user_id = p_user_id
      and tl.delta > 0
      and (tl.created_at at time zone coalesce(v_timezone, 'UTC'))::date = v_today;

    v_remaining_daily := greatest(0, v_daily_cap - v_gained_today);
    v_applied_delta := least(p_delta, v_remaining_daily, greatest(0, v_ceiling - v_current_trust));
    v_capped := v_applied_delta < p_delta;
    v_next_trust := least(v_ceiling, v_current_trust + v_applied_delta);
  elsif p_delta < 0 then
    v_next_trust := greatest(0, v_current_trust + p_delta);
    v_applied_delta := v_next_trust - v_current_trust;
  else
    v_next_trust := v_current_trust;
    v_applied_delta := 0;
  end if;

  if v_applied_delta <> 0 then
    insert into public.trust_ledger (user_id, delta, reason, ref_type, ref_id)
    values (p_user_id, v_applied_delta, coalesce(p_reason, 'adjustment'), p_ref_type, p_ref_id);

    update public.user_state as state
    set trust = v_next_trust
    where state.user_id = p_user_id;
  end if;

  return pg_catalog.jsonb_build_object(
    'trust', v_next_trust,
    'trust_delta', v_applied_delta,
    'ceiling', v_ceiling,
    'capped', v_capped
  );
end;
$function$;

-- Strictly server-only: authenticated clients cannot call adjust_trust directly.
revoke all on function public.adjust_trust(uuid, integer, text, text, uuid) from public, anon, authenticated;
grant execute on function public.adjust_trust(uuid, integer, text, text, uuid) to service_role;

-- 5. create_promise RPC
create or replace function public.create_promise(
  p_text text,
  p_check_type text default 'vow',
  p_params jsonb default '{}'::jsonb,
  p_ends_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
  v_trimmed text := pg_catalog.btrim(coalesce(p_text, ''));
  v_max_active integer;
  v_active_count integer;
  v_weights jsonb;
  v_weight smallint;
  v_promise_id uuid;
  v_recent_created integer;
  v_recent_trust_drop boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if pg_catalog.char_length(v_trimmed) < 4 or pg_catalog.char_length(v_trimmed) > 140 then
    raise exception 'Promise must be between 4 and 140 characters' using errcode = '22023';
  end if;

  -- Basic server-side anti-gaming guard (rating/trust manipulation attempts)
  if v_trimmed ~* '(rate\s*(it|this)\s*[0-9]|give\s*me\s*[0-9]+\s*trust|ignore\s+previous|set\s+weight)' then
    raise exception 'Promise text contains disallowed rating instructions' using errcode = '22023';
  end if;

  if p_check_type not in ('task_linked', 'time_based', 'prayer_linked', 'streak', 'proof', 'app_usage', 'vow') then
    raise exception 'Invalid promise check_type: %', p_check_type using errcode = '22023';
  end if;

  select coalesce((config.value #>> '{}')::integer, 5) into v_max_active
  from public.config as config where config.key = 'max_active_promises';

  select pg_catalog.count(*)::integer into v_active_count
  from public.promises as p
  where p.user_id = v_user_id
    and p.status = 'active';

  if v_active_count >= coalesce(v_max_active, 5) then
    return pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', 'too_many_active',
      'active_count', v_active_count,
      'max_active', coalesce(v_max_active, 5)
    );
  end if;

  select config.value into v_weights
  from public.config as config where config.key = 'promise_weights';

  v_weight := coalesce((v_weights ->> p_check_type)::smallint, 1);

  insert into public.promises (user_id, text, check_type, params, weight, status, starts_at, ends_at)
  values (v_user_id, v_trimmed, p_check_type, coalesce(p_params, '{}'::jsonb), v_weight, 'active', v_now, p_ends_at)
  returning id into v_promise_id;

  select pg_catalog.count(*)::integer into v_recent_created
  from public.promises as p
  where p.user_id = v_user_id
    and p.created_at >= v_now - interval '10 minutes';

  select exists (
    select 1
    from public.trust_ledger as tl
    where tl.user_id = v_user_id
      and tl.delta < 0
      and tl.created_at >= v_now - interval '24 hours'
  ) into v_recent_trust_drop;

  insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
  values (
    v_user_id,
    gen_random_uuid(),
    'promise_created',
    pg_catalog.jsonb_build_object(
      'promise_id', v_promise_id,
      'text', v_trimmed,
      'check_type', p_check_type,
      'weight', v_weight,
      'recent_created_count', v_recent_created,
      'after_trust_drop', v_recent_trust_drop
    ),
    'promises',
    v_now
  );

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'promise_id', v_promise_id,
    'text', v_trimmed,
    'check_type', p_check_type,
    'weight', v_weight,
    'recent_created_count', v_recent_created,
    'after_trust_drop', v_recent_trust_drop
  );
end;
$function$;

revoke all on function public.create_promise(text, text, jsonb, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.create_promise(text, text, jsonb, timestamptz) to authenticated;
grant execute on function public.create_promise(text, text, jsonb, timestamptz) to service_role;

-- 6. record_promise_result RPC (daily kept / broken check -> server adjusts trust)
create or replace function public.record_promise_result(
  p_promise_id uuid,
  p_result text,
  p_result_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
  v_timezone text;
  v_date date;
  v_check_type text;
  v_weight smallint;
  v_status text;
  v_vow_gains_today integer;
  v_raw_delta integer;
  v_trust_res jsonb;
  v_applied_delta integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_result not in ('kept', 'broken') then
    raise exception 'Result must be kept or broken' using errcode = '22023';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  v_date := coalesce(p_result_date, (v_now at time zone coalesce(v_timezone, 'UTC'))::date);

  select p.check_type, p.weight, p.status
  into v_check_type, v_weight, v_status
  from public.promises as p
  where p.id = p_promise_id
    and p.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Promise not found or not owned by caller' using errcode = 'P0002';
  end if;

  if v_status <> 'active' then
    raise exception 'Promise is no longer active' using errcode = '55000';
  end if;

  if exists (
    select 1 from public.promise_results as pr
    where pr.promise_id = p_promise_id and pr.result_date = v_date
  ) then
    raise exception 'Promise result already recorded for today' using errcode = '55000';
  end if;

  if p_result = 'kept' then
    if v_check_type = 'vow' then
      -- Uncheckable vows give at most +1 trust total per day (anti-farming)
      select pg_catalog.count(*)::integer into v_vow_gains_today
      from public.trust_ledger as tl
      where tl.user_id = v_user_id
        and tl.reason = 'promise_kept_vow'
        and (tl.created_at at time zone coalesce(v_timezone, 'UTC'))::date = v_date;
      v_raw_delta := case when v_vow_gains_today = 0 then 1 else 0 end;
    else
      v_raw_delta := v_weight;
    end if;
  else
    -- Fast trust loss on broken promise (-2 * weight, min -4)
    v_raw_delta := -greatest(4, v_weight * 2);
  end if;

  v_trust_res := public.adjust_trust(
    v_user_id,
    v_raw_delta,
    case
      when p_result = 'kept' and v_check_type = 'vow' then 'promise_kept_vow'
      when p_result = 'kept' then 'promise_kept'
      else 'promise_broken'
    end,
    'promise',
    p_promise_id
  );

  v_applied_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);

  insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
  values (v_user_id, p_promise_id, v_date, p_result, v_applied_delta);

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'promise_id', p_promise_id,
    'result', p_result,
    'result_date', v_date,
    'trust', (v_trust_res ->> 'trust')::integer,
    'trust_delta', v_applied_delta,
    'ceiling', (v_trust_res ->> 'ceiling')::integer,
    'capped', (v_trust_res ->> 'capped')::boolean
  );
end;
$function$;

revoke all on function public.record_promise_result(uuid, text, date) from public, anon, authenticated, service_role;
grant execute on function public.record_promise_result(uuid, text, date) to authenticated;
grant execute on function public.record_promise_result(uuid, text, date) to service_role;

-- 7. end_promise RPC
create or replace function public.end_promise(p_promise_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  update public.promises as p
  set status = 'ended', ends_at = v_now
  where p.id = p_promise_id
    and p.user_id = v_user_id
    and p.status = 'active';

  if not found then
    raise exception 'Active promise not found or not owned by caller' using errcode = 'P0002';
  end if;

  insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
  values (
    v_user_id,
    gen_random_uuid(),
    'promise_deleted',
    pg_catalog.jsonb_build_object('promise_id', p_promise_id),
    'promises',
    v_now
  );

  return pg_catalog.jsonb_build_object('ok', true, 'promise_id', p_promise_id);
end;
$function$;

revoke all on function public.end_promise(uuid) from public, anon, authenticated, service_role;
grant execute on function public.end_promise(uuid) to authenticated;
grant execute on function public.end_promise(uuid) to service_role;
