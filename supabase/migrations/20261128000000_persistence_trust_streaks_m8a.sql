-- Milestone 8a: Persistence, Trust (adjust_trust with ledger=state invariant),
-- Day Closures (day_closures + close_day(date) streak & trust rules),
-- and dev_tools_enabled-gated dev RPCs (dev_set_trust, dev_seed_history, dev_clear_history).

-- ---------------------------------------------------------------------------
-- 1. Config values for trust, day close, and dev tools gate
-- ---------------------------------------------------------------------------
insert into public.config (key, value) values
  ('trust_start', '20'::jsonb),
  ('trust_ceiling_base', '25'::jsonb),
  ('trust_ceiling_per_level', '3'::jsonb),
  ('trust_max', '100'::jsonb),
  ('trust_daily_gain_cap', '6'::jsonb),
  ('trust_good_day_gain', '1'::jsonb),
  ('trust_missed_important_loss', '-1'::jsonb),
  ('good_day_min_ratio', '0.70'::jsonb),
  ('dev_tools_enabled', 'true'::jsonb)
on conflict (key) do update set value = excluded.value;

-- ---------------------------------------------------------------------------
-- 2. Bootstrap & backfill trust_ledger so sum(trust_ledger.delta) ALWAYS equals user_state.trust
-- ---------------------------------------------------------------------------
create or replace function public.bootstrap_user_rows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_trust_start integer := 20;
begin
  if new.id is null then
    raise exception 'auth.users.id must be present for bootstrap';
  end if;

  select coalesce((config.value #>> '{}')::integer, 20) into v_trust_start
  from public.config as config where config.key = 'trust_start';
  v_trust_start := coalesce(v_trust_start, 20);

  insert into public.profiles (user_id, gender, timezone, intensity, nags_enabled)
  values (new.id, 'unset', 'UTC', 2, true)
  on conflict (user_id) do nothing;

  insert into public.user_state (user_id, trust)
  values (new.id, v_trust_start)
  on conflict (user_id) do nothing;

  if not exists (
    select 1 from public.trust_ledger as tl where tl.user_id = new.id
  ) then
    insert into public.trust_ledger (user_id, delta, reason, ref_type)
    values (new.id, v_trust_start, 'initial_trust', 'bootstrap');
  end if;

  return new;
end;
$function$;

revoke all on function public.bootstrap_user_rows() from public, anon, authenticated, service_role;

-- Backfill existing users so sum(trust_ledger.delta) == user_state.trust
do $$
declare
  v_rec record;
  v_ledger_sum integer;
begin
  for v_rec in
    select state.user_id, state.trust
    from public.user_state as state
  loop
    select coalesce(pg_catalog.sum(tl.delta), 0)::integer into v_ledger_sum
    from public.trust_ledger as tl
    where tl.user_id = v_rec.user_id;

    if v_ledger_sum <> v_rec.trust then
      insert into public.trust_ledger (user_id, delta, reason, ref_type)
      values (v_rec.user_id, v_rec.trust - v_ledger_sum, 'initial_trust', 'bootstrap');
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Server-only adjust_trust(p_user_id, p_delta, p_reason, p_ref_type, p_ref_id)
-- Not callable by authenticated or anon clients.
-- Always keeps user_state.trust == sum(trust_ledger.delta).
-- ---------------------------------------------------------------------------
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
  v_ledger_sum integer;
  v_daily_cap integer;
  v_ceiling_base integer;
  v_ceiling_per_level integer;
  v_trust_max integer;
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

  select state.level into v_level
  from public.user_state as state
  where state.user_id = p_user_id
  for update;

  if not found then
    raise exception 'User state not found' using errcode = 'P0002';
  end if;

  select coalesce(pg_catalog.sum(tl.delta), 0)::integer into v_ledger_sum
  from public.trust_ledger as tl
  where tl.user_id = p_user_id;

  select coalesce((config.value #>> '{}')::integer, 6) into v_daily_cap
  from public.config as config where config.key = 'trust_daily_gain_cap';
  select coalesce((config.value #>> '{}')::integer, 25) into v_ceiling_base
  from public.config as config where config.key = 'trust_ceiling_base';
  select coalesce((config.value #>> '{}')::integer, 3) into v_ceiling_per_level
  from public.config as config where config.key = 'trust_ceiling_per_level';
  select coalesce((config.value #>> '{}')::integer, 100) into v_trust_max
  from public.config as config where config.key = 'trust_max';

  v_daily_cap := coalesce(v_daily_cap, 6);
  v_ceiling_base := coalesce(v_ceiling_base, 25);
  v_ceiling_per_level := coalesce(v_ceiling_per_level, 3);
  v_trust_max := coalesce(v_trust_max, 100);
  v_ceiling := least(v_trust_max, v_ceiling_base + v_ceiling_per_level * greatest(v_level, 1));

  if p_delta > 0 then
    select coalesce(pg_catalog.sum(tl.delta), 0)::integer into v_gained_today
    from public.trust_ledger as tl
    where tl.user_id = p_user_id
      and tl.delta > 0
      and tl.reason not in ('initial_trust', 'dev_set_trust')
      and (tl.created_at at time zone coalesce(v_timezone, 'UTC'))::date = v_today;

    v_remaining_daily := greatest(0, v_daily_cap - v_gained_today);
    v_applied_delta := least(
      p_delta,
      v_remaining_daily,
      greatest(0, v_ceiling - v_ledger_sum)
    );
    v_capped := v_applied_delta < p_delta;
  elsif p_delta < 0 then
    v_applied_delta := greatest(p_delta, -v_ledger_sum);
  else
    v_applied_delta := 0;
  end if;

  if v_applied_delta <> 0 then
    insert into public.trust_ledger (user_id, delta, reason, ref_type, ref_id)
    values (p_user_id, v_applied_delta, coalesce(p_reason, 'adjustment'), p_ref_type, p_ref_id);
  end if;

  select coalesce(pg_catalog.sum(tl.delta), 0)::integer into v_next_trust
  from public.trust_ledger as tl
  where tl.user_id = p_user_id;

  v_next_trust := greatest(0, least(v_ceiling, v_next_trust));

  update public.user_state as state
  set trust = v_next_trust
  where state.user_id = p_user_id;

  return pg_catalog.jsonb_build_object(
    'trust', v_next_trust,
    'trust_delta', v_applied_delta,
    'ceiling', v_ceiling,
    'capped', v_capped
  );
end;
$function$;

revoke all on function public.adjust_trust(uuid, integer, text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.adjust_trust(uuid, integer, text, text, uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 4. day_closures table & close_day(p_date date)
-- ---------------------------------------------------------------------------
create table if not exists public.day_closures (
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  tasks_total integer not null check (tasks_total >= 0),
  tasks_done integer not null check (tasks_done >= 0),
  good_day boolean not null,
  created_at timestamptz not null default now(),
  primary key (user_id, date)
);

create index if not exists day_closures_user_date_idx
  on public.day_closures (user_id, date desc);

alter table public.day_closures enable row level security;

drop policy if exists day_closures_select_own on public.day_closures;
create policy day_closures_select_own on public.day_closures
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.day_closures from public, anon, authenticated;
grant select on public.day_closures to authenticated;
grant all privileges on public.day_closures to service_role;

create or replace function public.close_day(p_date date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_timezone text;
  v_today date;
  v_existing record;
  v_tasks_total integer := 0;
  v_tasks_done integer := 0;
  v_missed_important integer := 0;
  v_min_ratio numeric := 0.70;
  v_good_day_gain integer := 1;
  v_missed_imp_loss integer := -1;
  v_good_day boolean := false;
  v_streak_before integer := 0;
  v_streak_current integer := 0;
  v_streak_best integer := 0;
  v_trust_after integer := 20;
  v_trust_delta integer := 0;
  v_trust_res jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_date is null then
    raise exception 'Date is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('close_day:' || v_user_id::text || ':' || p_date::text, 0)
  );

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  v_today := (pg_catalog.now() at time zone coalesce(v_timezone, 'UTC'))::date;
  if p_date >= v_today then
    raise exception 'Cannot close today or a future date (% >= %)', p_date, v_today using errcode = '22023';
  end if;

  select state.streak_current, state.streak_best, state.trust
  into v_streak_before, v_streak_best, v_trust_after
  from public.user_state as state
  where state.user_id = v_user_id
  for update;

  if not found then
    raise exception 'User state not found' using errcode = 'P0002';
  end if;

  -- Idempotency check: if already closed, return stored closure
  select dc.tasks_total, dc.tasks_done, dc.good_day
  into v_existing
  from public.day_closures as dc
  where dc.user_id = v_user_id
    and dc.date = p_date;

  if found then
    return pg_catalog.jsonb_build_object(
      'date', p_date,
      'tasks_total', v_existing.tasks_total,
      'tasks_done', v_existing.tasks_done,
      'good_day', v_existing.good_day,
      'streak_before', v_streak_before,
      'streak_current', v_streak_before,
      'streak_best', v_streak_best,
      'trust', v_trust_after,
      'trust_delta', 0,
      'already_closed', true
    );
  end if;

  select coalesce((config.value #>> '{}')::numeric, 0.70) into v_min_ratio
  from public.config as config where config.key = 'good_day_min_ratio';
  select coalesce((config.value #>> '{}')::integer, 1) into v_good_day_gain
  from public.config as config where config.key = 'trust_good_day_gain';
  select coalesce((config.value #>> '{}')::integer, -1) into v_missed_imp_loss
  from public.config as config where config.key = 'trust_missed_important_loss';

  select
    pg_catalog.count(*)::integer,
    pg_catalog.count(*) filter (where occ.status = 'done')::integer,
    pg_catalog.count(*) filter (where occ.status <> 'done' and t.important = true)::integer
  into v_tasks_total, v_tasks_done, v_missed_important
  from public.task_occurrences as occ
  join public.tasks as t
    on t.id = occ.task_id
   and t.user_id = occ.user_id
  where occ.user_id = v_user_id
    and occ.occurrence_date = p_date;

  v_streak_current := v_streak_before;

  if v_tasks_total >= 1 and (v_tasks_done::numeric / v_tasks_total::numeric) >= coalesce(v_min_ratio, 0.70) then
    -- Good day: +1 streak, +1 trust
    v_good_day := true;
    v_streak_current := v_streak_before + 1;
    v_streak_best := greatest(v_streak_best, v_streak_current);

    v_trust_res := public.adjust_trust(
      v_user_id,
      coalesce(v_good_day_gain, 1),
      'good_day',
      'day_closure',
      null
    );
    v_trust_after := coalesce((v_trust_res ->> 'trust')::integer, v_trust_after);
    v_trust_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
  elsif v_tasks_total >= 1 then
    -- Not a good day with >=1 task: reset streak (keep best), -1 trust per missed important task
    v_good_day := false;
    v_streak_current := 0;

    if v_missed_important > 0 then
      v_trust_res := public.adjust_trust(
        v_user_id,
        coalesce(v_missed_imp_loss, -1) * v_missed_important,
        'missed_important_task',
        'day_closure',
        null
      );
      v_trust_after := coalesce((v_trust_res ->> 'trust')::integer, v_trust_after);
      v_trust_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
    end if;
  else
    -- 0 tasks scheduled: neither breaks nor extends streak; trust unchanged
    v_good_day := false;
    v_streak_current := v_streak_before;
  end if;

  update public.user_state as state
  set streak_current = v_streak_current,
      streak_best = v_streak_best,
      last_active_date = greatest(coalesce(state.last_active_date, p_date), p_date)
  where state.user_id = v_user_id;

  insert into public.day_closures (user_id, date, tasks_total, tasks_done, good_day)
  values (v_user_id, p_date, v_tasks_total, v_tasks_done, v_good_day);

  return pg_catalog.jsonb_build_object(
    'date', p_date,
    'tasks_total', v_tasks_total,
    'tasks_done', v_tasks_done,
    'good_day', v_good_day,
    'missed_important', v_missed_important,
    'streak_before', v_streak_before,
    'streak_current', v_streak_current,
    'streak_best', v_streak_best,
    'trust', v_trust_after,
    'trust_delta', v_trust_delta,
    'already_closed', false
  );
end;
$function$;

revoke all on function public.close_day(date) from public, anon, authenticated, service_role;
grant execute on function public.close_day(date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Dev tools gated by config.dev_tools_enabled
-- ---------------------------------------------------------------------------
create or replace function public._assert_dev_tools_enabled()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_enabled boolean := false;
begin
  select coalesce((config.value #>> '{}')::boolean, false) into v_enabled
  from public.config as config
  where config.key = 'dev_tools_enabled';

  if not coalesce(v_enabled, false) then
    raise exception 'Dev tools are disabled' using errcode = '55000';
  end if;
end;
$function$;

revoke all on function public._assert_dev_tools_enabled() from public, anon, authenticated, service_role;

-- Also gate dev_unlock_prayers behind dev_tools_enabled
create or replace function public.dev_unlock_prayers(p_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_dev_tools_enabled();

  delete from public.prayer_daily_locks as dl
  where dl.user_id = v_user_id
    and (p_date is null or dl.occurrence_date = p_date);

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'unlocked_date', p_date
  );
end;
$function$;

revoke all on function public.dev_unlock_prayers(date) from public, anon, authenticated, service_role;
grant execute on function public.dev_unlock_prayers(date) to authenticated, service_role;

-- dev_set_trust(p_value integer)
create or replace function public.dev_set_trust(p_value integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_level integer;
  v_ceiling_base integer;
  v_ceiling_per_level integer;
  v_trust_max integer;
  v_ceiling integer;
  v_clamped integer;
  v_ledger_sum integer;
  v_diff integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_dev_tools_enabled();

  if p_value is null then
    raise exception 'Trust value is required' using errcode = '22023';
  end if;

  select state.level into v_level
  from public.user_state as state
  where state.user_id = v_user_id
  for update;

  if not found then
    raise exception 'User state not found' using errcode = 'P0002';
  end if;

  select coalesce((config.value #>> '{}')::integer, 25) into v_ceiling_base
  from public.config as config where config.key = 'trust_ceiling_base';
  select coalesce((config.value #>> '{}')::integer, 3) into v_ceiling_per_level
  from public.config as config where config.key = 'trust_ceiling_per_level';
  select coalesce((config.value #>> '{}')::integer, 100) into v_trust_max
  from public.config as config where config.key = 'trust_max';

  v_ceiling := least(coalesce(v_trust_max, 100), coalesce(v_ceiling_base, 25) + coalesce(v_ceiling_per_level, 3) * greatest(v_level, 1));
  v_clamped := greatest(0, least(v_ceiling, p_value));

  select coalesce(pg_catalog.sum(tl.delta), 0)::integer into v_ledger_sum
  from public.trust_ledger as tl
  where tl.user_id = v_user_id;

  v_diff := v_clamped - v_ledger_sum;
  if v_diff <> 0 then
    insert into public.trust_ledger (user_id, delta, reason, ref_type)
    values (v_user_id, v_diff, 'dev_set_trust', 'dev');
  end if;

  update public.user_state as state
  set trust = v_clamped
  where state.user_id = v_user_id;

  return pg_catalog.jsonb_build_object(
    'trust', v_clamped,
    'ceiling', v_ceiling,
    'delta', v_diff
  );
end;
$function$;

revoke all on function public.dev_set_trust(integer) from public, anon, authenticated, service_role;
grant execute on function public.dev_set_trust(integer) to authenticated, service_role;

-- dev_seed_history(p_days integer, p_completion_ratio numeric)
create or replace function public.dev_seed_history(
  p_days integer,
  p_completion_ratio numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_timezone text;
  v_today date;
  v_days integer := greatest(1, least(coalesce(p_days, 7), 60));
  v_ratio numeric := greatest(0.0, least(coalesce(p_completion_ratio, 1.0), 1.0));
  v_task_ids uuid[];
  v_t1 uuid;
  v_t2 uuid;
  v_t3 uuid;
  v_t4 uuid;
  v_i integer;
  v_idx integer;
  v_date date;
  v_done_target integer;
  v_occ_id uuid;
  v_xp integer;
  v_coins integer;
  v_level_xp_base numeric;
  v_xp_total integer;
  v_coins_total integer;
  v_level integer;
  v_last_closure jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_dev_tools_enabled();

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  v_today := (pg_catalog.now() at time zone coalesce(v_timezone, 'UTC'))::date;

  -- Clear prior day_closures in the seeded window so re-seeding is deterministic
  delete from public.day_closures as dc
  where dc.user_id = v_user_id
    and dc.date >= (v_today - v_days)
    and dc.date < v_today;

  -- Create 4 realistic seed tasks (1st is important)
  insert into public.tasks (user_id, title, kind, effort, important)
  values (v_user_id, 'Deep work session', 'routine', 3, true)
  returning id into v_t1;

  insert into public.tasks (user_id, title, kind, effort, important)
  values (v_user_id, 'Read 15 pages', 'routine', 2, false)
  returning id into v_t2;

  insert into public.tasks (user_id, title, kind, effort, important)
  values (v_user_id, 'Exercise 20 min', 'routine', 2, false)
  returning id into v_t3;

  insert into public.tasks (user_id, title, kind, effort, important)
  values (v_user_id, 'Evening review', 'routine', 1, false)
  returning id into v_t4;

  v_task_ids := array[v_t1, v_t2, v_t3, v_t4];
  v_done_target := pg_catalog.round(4 * v_ratio)::integer;

  select coalesce((config.value #>> '{}')::numeric, 50) into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  for v_i in reverse v_days..1 loop
    v_date := v_today - v_i;

    -- Remove any existing occurrences on v_date so seed is clean for that day
    delete from public.task_occurrences as occ
    where occ.user_id = v_user_id
      and occ.occurrence_date = v_date;

    for v_idx in 1..4 loop
      if v_idx <= v_done_target then
        v_xp := case when v_idx = 1 then 45 when v_idx in (2, 3) then 20 else 10 end;
        v_coins := pg_catalog.floor(v_xp::numeric / 5)::integer;

        insert into public.task_occurrences (
          user_id, task_id, occurrence_date, status, completed_at, xp_awarded, coins_awarded
        ) values (
          v_user_id, v_task_ids[v_idx], v_date, 'done', (v_date + time '18:00') at time zone coalesce(v_timezone, 'UTC'), v_xp, v_coins
        )
        returning id into v_occ_id;

        insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
        values (v_user_id, v_xp, 'task_completed', 'task_occurrence', v_occ_id);

        insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
        values (v_user_id, v_coins, 'task_completed', 'task_occurrence', v_occ_id);
      else
        insert into public.task_occurrences (
          user_id, task_id, occurrence_date, status, xp_awarded, coins_awarded
        ) values (
          v_user_id, v_task_ids[v_idx], v_date, 'pending', 0, 0
        );
      end if;
    end loop;

    select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_xp_total
    from public.xp_ledger as ledger where ledger.user_id = v_user_id;
    select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_coins_total
    from public.coin_ledger as ledger where ledger.user_id = v_user_id;
    v_level := pg_catalog.floor(pg_catalog.sqrt(greatest(v_xp_total, 0)::numeric / v_level_xp_base))::integer + 1;

    update public.user_state as state
    set xp_total = v_xp_total,
        coins = v_coins_total,
        level = v_level
    where state.user_id = v_user_id;

    v_last_closure := public.close_day(v_date);
  end loop;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'days_seeded', v_days,
    'completion_ratio', v_ratio,
    'last_closure', v_last_closure
  );
end;
$function$;

revoke all on function public.dev_seed_history(integer, numeric) from public, anon, authenticated, service_role;
grant execute on function public.dev_seed_history(integer, numeric) to authenticated, service_role;

-- dev_clear_history()
create or replace function public.dev_clear_history()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_trust_start integer := 20;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_dev_tools_enabled();

  select coalesce((config.value #>> '{}')::integer, 20) into v_trust_start
  from public.config as config where config.key = 'trust_start';
  v_trust_start := coalesce(v_trust_start, 20);

  delete from public.day_closures where user_id = v_user_id;
  delete from public.task_locks where user_id = v_user_id;
  delete from public.occurrence_action_results where user_id = v_user_id;
  delete from public.task_occurrences where user_id = v_user_id;
  delete from public.tasks where user_id = v_user_id;
  delete from public.prayer_action_results where user_id = v_user_id;
  delete from public.prayer_daily_locks where user_id = v_user_id;
  delete from public.prayer_occurrences where user_id = v_user_id;
  delete from public.promise_results where user_id = v_user_id;
  delete from public.promises where user_id = v_user_id;
  delete from public.nag_log where user_id = v_user_id;
  delete from public.events where user_id = v_user_id;
  delete from public.xp_ledger where user_id = v_user_id;
  delete from public.coin_ledger where user_id = v_user_id;
  delete from public.trust_ledger where user_id = v_user_id;

  insert into public.trust_ledger (user_id, delta, reason, ref_type)
  values (v_user_id, v_trust_start, 'initial_trust', 'bootstrap');

  update public.user_state as state
  set xp_total = 0,
      level = 1,
      coins = 0,
      trust = v_trust_start,
      streak_current = 0,
      streak_best = 0,
      last_active_date = null,
      cooldown_until = null,
      shutdowns_today = 0
  where state.user_id = v_user_id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'trust', v_trust_start
  );
end;
$function$;

revoke all on function public.dev_clear_history() from public, anon, authenticated, service_role;
grant execute on function public.dev_clear_history() to authenticated, service_role;
