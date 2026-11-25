-- Milestone T1: Dev Clock
-- Adds config.dev_clock_offset_minutes (default 0), public._now() helper
-- (applies offset ONLY when config.dev_tools_enabled is true), public.dev_set_clock(integer),
-- and routes server time checks through public._now().

-- ---------------------------------------------------------------------------
-- 1. Config row: dev_clock_offset_minutes (default 0)
-- ---------------------------------------------------------------------------
insert into public.config (key, value) values
  ('dev_clock_offset_minutes', '0'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 2. public._now(): clock_timestamp() + offset ONLY when dev_tools_enabled = true
-- ---------------------------------------------------------------------------
create or replace function public._now()
returns timestamptz
language plpgsql
volatile
security definer
set search_path = ''
as $function$
declare
  v_enabled boolean := false;
  v_offset_min integer := 0;
begin
  select coalesce((config.value #>> '{}')::boolean, false) into v_enabled
  from public.config as config
  where config.key = 'dev_tools_enabled';

  if coalesce(v_enabled, false) then
    select coalesce((config.value #>> '{}')::integer, 0) into v_offset_min
    from public.config as config
    where config.key = 'dev_clock_offset_minutes';

    if coalesce(v_offset_min, 0) <> 0 then
      return pg_catalog.clock_timestamp() + pg_catalog.make_interval(mins => v_offset_min);
    end if;
  end if;

  return pg_catalog.clock_timestamp();
end;
$function$;

revoke all on function public._now() from public, anon, authenticated, service_role;
grant execute on function public._now() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. public.dev_set_clock(p_offset_minutes integer)
-- ---------------------------------------------------------------------------
create or replace function public.dev_set_clock(p_offset_minutes integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_offset integer := coalesce(p_offset_minutes, 0);
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_dev_tools_enabled();

  insert into public.config (key, value)
  values ('dev_clock_offset_minutes', pg_catalog.to_jsonb(v_offset))
  on conflict (key) do update set value = excluded.value;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'dev_clock_offset_minutes', v_offset,
    'effective_now', public._now()
  );
end;
$function$;

revoke all on function public.dev_set_clock(integer) from public, anon, authenticated, service_role;
grant execute on function public.dev_set_clock(integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Route server RPCs and guards through public._now()
-- ---------------------------------------------------------------------------

-- 4a. _guard_occurrence_completion trigger function (future-date completion guard)
create or replace function public._guard_occurrence_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_timezone text;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('occurrence_state:' || new.user_id::text, 0)
  );

  if new.status = 'done' and old.status is distinct from 'done' then
    select profiles.timezone into v_timezone
    from public.profiles as profiles
    where profiles.user_id = new.user_id;

    if v_timezone is null then
      raise exception 'Profile not found' using errcode = 'P0002';
    end if;

    if new.occurrence_date
      > public._profile_local_date(public._now(), v_timezone)
    then
      raise exception 'Occurrence is in the future' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function public._guard_occurrence_completion()
  from public, anon, authenticated, service_role;

-- 4b. ensure_occurrences
create or replace function public.ensure_occurrences(p_date date)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_timezone text;
  v_inserted integer := 0;
  v_rows integer;
  v_task record;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_date is null then
    raise exception 'Occurrence date is required' using errcode = '22023';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if p_date < public._profile_local_date(public._now(), v_timezone) then
    return 0;
  end if;

  for v_task in
    select tasks.id, tasks.schedule_time
    from public.tasks as tasks
    where tasks.user_id = v_user_id
      and tasks.kind = 'routine'
      and tasks.archived_at is null
      and p_date >= (tasks.created_at at time zone v_timezone)::date
      and pg_catalog.jsonb_typeof(tasks.recurrence -> 'days') = 'array'
      and exists (
        select 1
        from pg_catalog.jsonb_array_elements_text(tasks.recurrence -> 'days') as days(day_number)
        where days.day_number = extract(isodow from p_date)::integer::text
      )
  loop
    insert into public.task_occurrences (user_id, task_id, occurrence_date, scheduled_at)
    values (
      v_user_id,
      v_task.id,
      p_date,
      case
        when v_task.schedule_time is null then null
        else pg_catalog.timezone(v_timezone, p_date + v_task.schedule_time)
      end
    )
    on conflict (task_id, occurrence_date) do nothing;

    get diagnostics v_rows = row_count;
    v_inserted := v_inserted + v_rows;
  end loop;

  return v_inserted;
end;
$function$;

-- 4c. _assert_not_in_cooldown
create or replace function public._assert_not_in_cooldown(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_cooldown_until timestamptz;
begin
  select state.cooldown_until into v_cooldown_until
  from public.user_state as state
  where state.user_id = p_user_id;

  if v_cooldown_until is not null and v_cooldown_until > public._now() then
    raise exception 'App is in X cooldown until %', v_cooldown_until using errcode = '55000';
  end if;
end;
$function$;

revoke all on function public._assert_not_in_cooldown(uuid) from public, anon, authenticated, service_role;

-- 4d. complete_occurrence
create or replace function public.complete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_action text;
  v_action_occurrence_id uuid;
  v_result jsonb;
  v_timezone text;
  v_edit_window_days integer;
  v_today date;
  v_occurrence_date date;
  v_task_id uuid;
  v_status text;
  v_effort smallint;
  v_important boolean;
  v_locked_until timestamptz;
  v_cooldown_until timestamptz;
  v_trivial_count integer;
  v_trivial_full_xp_per_day integer;
  v_xp_per_effort numeric;
  v_important_multiplier numeric;
  v_coins_divisor numeric;
  v_level_xp_base numeric;
  v_is_trivial boolean;
  v_xp_awarded integer;
  v_coins_awarded integer;
  v_xp_total integer;
  v_coins_total integer;
  v_level integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || p_client_event_id::text, 0)
  );

  select actions.action, actions.occurrence_id, actions.result
  into v_action, v_action_occurrence_id, v_result
  from public.occurrence_action_results as actions
  where actions.user_id = v_user_id
    and actions.client_event_id = p_client_event_id;

  if found then
    if v_action <> 'complete' or v_action_occurrence_id <> p_occurrence_id then
      raise exception 'Client event id was already used for another action' using errcode = '23505';
    end if;
    return v_result;
  end if;

  select state.cooldown_until into v_cooldown_until
  from public.user_state as state
  where state.user_id = v_user_id;

  if v_cooldown_until is not null and v_cooldown_until > v_now then
    raise exception 'App is in X cooldown until %', v_cooldown_until using errcode = '55000';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  select occurrences.task_id, occurrences.occurrence_date, occurrences.status, tasks.effort, tasks.important
  into v_task_id, v_occurrence_date, v_status, v_effort, v_important
  from public.task_occurrences as occurrences
  join public.tasks as tasks
    on tasks.id = occurrences.task_id
   and tasks.user_id = occurrences.user_id
  where occurrences.id = p_occurrence_id
    and occurrences.user_id = v_user_id
  for update of occurrences;

  if not found then
    raise exception 'Occurrence not found or not owned by caller' using errcode = 'P0002';
  end if;

  select tl.locked_until into v_locked_until
  from public.task_locks as tl
  where tl.user_id = v_user_id
    and tl.task_id = v_task_id
    and tl.locked_until > v_now;

  if found then
    raise exception 'Task is locked by X until %', v_locked_until using errcode = '55000';
  end if;

  if v_status = 'done' then
    raise exception 'Occurrence is already done' using errcode = '55000';
  end if;

  select (config.value #>> '{}')::integer into v_edit_window_days
  from public.config as config where config.key = 'edit_window_days';
  select (config.value #>> '{}')::numeric into v_xp_per_effort
  from public.config as config where config.key = 'xp_per_effort';
  select (config.value #>> '{}')::numeric into v_important_multiplier
  from public.config as config where config.key = 'important_multiplier';
  select (config.value #>> '{}')::numeric into v_coins_divisor
  from public.config as config where config.key = 'coins_divisor';
  select (config.value #>> '{}')::integer into v_trivial_full_xp_per_day
  from public.config as config where config.key = 'trivial_full_xp_per_day';
  select (config.value #>> '{}')::numeric into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  if v_edit_window_days is null or v_xp_per_effort is null
    or v_important_multiplier is null or v_coins_divisor is null
    or v_trivial_full_xp_per_day is null or v_level_xp_base is null
    or v_coins_divisor <= 0 or v_level_xp_base <= 0
  then
    raise exception 'Required task reward config is missing or invalid' using errcode = '22023';
  end if;

  v_today := (v_now at time zone v_timezone)::date;
  if v_occurrence_date < v_today - v_edit_window_days then
    raise exception 'Occurrence is outside the edit window' using errcode = '22023';
  end if;

  select pg_catalog.count(*)::integer into v_trivial_count
  from public.task_occurrences as occurrences
  join public.tasks as tasks
    on tasks.id = occurrences.task_id
   and tasks.user_id = occurrences.user_id
  where occurrences.user_id = v_user_id
    and occurrences.occurrence_date = v_occurrence_date
    and occurrences.status = 'done'
    and tasks.effort = 1;

  v_is_trivial := v_effort = 1 and v_trivial_count >= v_trivial_full_xp_per_day;
  v_xp_awarded := pg_catalog.floor(
    v_effort::numeric * v_xp_per_effort
    * case when v_important then v_important_multiplier else 1 end
    * case when v_is_trivial then 0.5 else 1 end
  )::integer;
  v_coins_awarded := pg_catalog.floor(v_xp_awarded::numeric / v_coins_divisor)::integer;

  update public.task_occurrences as occurrences
  set status = 'done', completed_at = v_now,
      xp_awarded = v_xp_awarded, coins_awarded = v_coins_awarded
  where occurrences.id = p_occurrence_id and occurrences.user_id = v_user_id;

  insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
  values (v_user_id, v_xp_awarded, 'task_completed', 'task_occurrence', p_occurrence_id);
  insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
  values (v_user_id, v_coins_awarded, 'task_completed', 'task_occurrence', p_occurrence_id);

  select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_xp_total
  from public.xp_ledger as ledger where ledger.user_id = v_user_id;
  select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_coins_total
  from public.coin_ledger as ledger where ledger.user_id = v_user_id;
  v_level := pg_catalog.floor(pg_catalog.sqrt(greatest(v_xp_total, 0)::numeric / v_level_xp_base))::integer + 1;

  update public.user_state as state
  set xp_total = v_xp_total, coins = v_coins_total, level = v_level
  where state.user_id = v_user_id;

  if not found then
    raise exception 'User state not found' using errcode = 'P0002';
  end if;

  v_result := pg_catalog.jsonb_build_object(
    'occurrence_id', p_occurrence_id,
    'xp_awarded', v_xp_awarded,
    'coins_awarded', v_coins_awarded,
    'xp_total', v_xp_total,
    'coins', v_coins_total,
    'level', v_level
  );

  insert into public.occurrence_action_results (user_id, client_event_id, action, occurrence_id, result)
  values (v_user_id, p_client_event_id, 'complete', p_occurrence_id, v_result);

  insert into public.events (
    user_id, client_event_id, type, payload, screen, occurred_at
  ) values (
    v_user_id, p_client_event_id, 'task_completed', v_result, 'tasks', v_now
  );

  return v_result;
end;
$function$;

-- 4e. uncomplete_occurrence
create or replace function public.uncomplete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_action text;
  v_action_occurrence_id uuid;
  v_result jsonb;
  v_timezone text;
  v_edit_window_days integer;
  v_today date;
  v_task_id uuid;
  v_occurrence_date date;
  v_status text;
  v_xp_awarded integer;
  v_coins_awarded integer;
  v_locked_until timestamptz;
  v_cooldown_until timestamptz;
  v_xp_total integer;
  v_coins_total integer;
  v_level_xp_base numeric;
  v_level integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || p_client_event_id::text, 0)
  );

  select actions.action, actions.occurrence_id, actions.result
  into v_action, v_action_occurrence_id, v_result
  from public.occurrence_action_results as actions
  where actions.user_id = v_user_id
    and actions.client_event_id = p_client_event_id;

  if found then
    if v_action <> 'uncomplete' or v_action_occurrence_id <> p_occurrence_id then
      raise exception 'Client event id was already used for another action' using errcode = '23505';
    end if;
    return v_result;
  end if;

  select state.cooldown_until into v_cooldown_until
  from public.user_state as state
  where state.user_id = v_user_id;

  if v_cooldown_until is not null and v_cooldown_until > v_now then
    raise exception 'App is in X cooldown until %', v_cooldown_until using errcode = '55000';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  select occurrences.task_id, occurrences.occurrence_date, occurrences.status,
         occurrences.xp_awarded, occurrences.coins_awarded
  into v_task_id, v_occurrence_date, v_status, v_xp_awarded, v_coins_awarded
  from public.task_occurrences as occurrences
  where occurrences.id = p_occurrence_id
    and occurrences.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Occurrence not found or not owned by caller' using errcode = 'P0002';
  end if;

  select tl.locked_until into v_locked_until
  from public.task_locks as tl
  where tl.user_id = v_user_id
    and tl.task_id = v_task_id
    and tl.locked_until > v_now;

  if found then
    raise exception 'Task is locked by X until %', v_locked_until using errcode = '55000';
  end if;

  if v_status <> 'done' then
    raise exception 'Occurrence is not done' using errcode = '55000';
  end if;

  select (config.value #>> '{}')::integer into v_edit_window_days
  from public.config as config where config.key = 'edit_window_days';
  select (config.value #>> '{}')::numeric into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  if v_edit_window_days is null or v_level_xp_base is null or v_level_xp_base <= 0 then
    raise exception 'Required task reward config is missing or invalid' using errcode = '22023';
  end if;

  v_today := (v_now at time zone v_timezone)::date;
  if v_occurrence_date < v_today - v_edit_window_days then
    raise exception 'Occurrence is outside the edit window' using errcode = '22023';
  end if;

  update public.task_occurrences as occurrences
  set status = 'pending', completed_at = null, xp_awarded = 0, coins_awarded = 0
  where occurrences.id = p_occurrence_id and occurrences.user_id = v_user_id;

  insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
  values (v_user_id, -v_xp_awarded, 'task_uncompleted', 'task_occurrence', p_occurrence_id);
  insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
  values (v_user_id, -v_coins_awarded, 'task_uncompleted', 'task_occurrence', p_occurrence_id);

  select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_xp_total
  from public.xp_ledger as ledger where ledger.user_id = v_user_id;
  select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_coins_total
  from public.coin_ledger as ledger where ledger.user_id = v_user_id;
  v_level := pg_catalog.floor(pg_catalog.sqrt(greatest(v_xp_total, 0)::numeric / v_level_xp_base))::integer + 1;

  update public.user_state as state
  set xp_total = v_xp_total, coins = v_coins_total, level = v_level
  where state.user_id = v_user_id;

  if not found then
    raise exception 'User state not found' using errcode = 'P0002';
  end if;

  v_result := pg_catalog.jsonb_build_object(
    'occurrence_id', p_occurrence_id,
    'xp_reversed', -v_xp_awarded,
    'coins_reversed', -v_coins_awarded,
    'xp_total', v_xp_total,
    'coins', v_coins_total,
    'level', v_level
  );

  insert into public.occurrence_action_results (user_id, client_event_id, action, occurrence_id, result)
  values (v_user_id, p_client_event_id, 'uncomplete', p_occurrence_id, v_result);

  insert into public.events (
    user_id, client_event_id, type, payload, screen, occurred_at
  ) values (
    v_user_id, p_client_event_id, 'task_uncompleted', v_result, 'tasks', v_now
  );

  return v_result;
end;
$function$;

-- 4f. delete_task
create or replace function public.delete_task(
  p_task_id uuid,
  p_client_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_archived_at timestamptz;
  v_deleted_pending integer := 0;
  v_event_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_not_in_cooldown(v_user_id);

  if p_task_id is null then
    raise exception 'Task id is required' using errcode = '22023';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  update public.tasks as tasks
  set archived_at = coalesce(tasks.archived_at, v_now)
  where tasks.id = p_task_id
    and tasks.user_id = v_user_id
  returning tasks.archived_at into v_archived_at;

  if not found then
    raise exception 'Task not found or not owned by caller' using errcode = 'P0002';
  end if;

  delete from public.task_occurrences as occurrences
  where occurrences.task_id = p_task_id
    and occurrences.user_id = v_user_id
    and occurrences.status = 'pending';

  get diagnostics v_deleted_pending = row_count;

  insert into public.events (
    user_id, client_event_id, type, payload, screen, occurred_at
  ) values (
    v_user_id,
    p_client_event_id,
    'task_deleted',
    pg_catalog.jsonb_build_object('task_id', p_task_id),
    'home',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing
  returning id into v_event_id;

  return pg_catalog.jsonb_build_object(
    'task_id', p_task_id,
    'archived_at', v_archived_at,
    'pending_occurrences_deleted', v_deleted_pending,
    'logged', v_event_id is not null
  );
end;
$function$;

-- 4g. adjust_trust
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
  v_now timestamptz := public._now();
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
    insert into public.trust_ledger (user_id, delta, reason, ref_type, ref_id, created_at)
    values (p_user_id, v_applied_delta, coalesce(p_reason, 'adjustment'), p_ref_type, p_ref_id, v_now);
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

-- 4h. close_day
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

  v_today := (public._now() at time zone coalesce(v_timezone, 'UTC'))::date;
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

-- 4i. mark_prayer & unmark_prayer
create or replace function public.mark_prayer(
  p_prayer text,
  p_date date,
  p_client_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_action text;
  v_cached_result jsonb;
  v_occ_id uuid;
  v_window_start timestamptz;
  v_window_end timestamptz;
  v_status text;
  v_attempts smallint := 0;
  v_locked boolean := false;
  v_locked_until timestamptz := null;
  v_next_prayer_start timestamptz := null;
  v_prayer_xp integer;
  v_all_five_bonus_xp integer;
  v_coins_divisor numeric;
  v_level_xp_base numeric;
  v_within_window boolean;
  v_xp_awarded integer := 0;
  v_coins_awarded integer := 0;
  v_bonus_xp integer := 0;
  v_bonus_coins integer := 0;
  v_done_count integer := 0;
  v_bonus_already_awarded boolean := false;
  v_xp_total integer;
  v_coins_total integer;
  v_level integer;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  if p_prayer is null or p_prayer not in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha') then
    raise exception 'Invalid prayer: %', p_prayer using errcode = '22023';
  end if;

  if p_date is null then
    raise exception 'Occurrence date is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':prayer:' || p_client_event_id::text, 0)
  );

  select actions.action, actions.result
  into v_action, v_cached_result
  from public.prayer_action_results as actions
  where actions.user_id = v_user_id
    and actions.client_event_id = p_client_event_id;

  if found then
    if v_action <> 'mark' then
      raise exception 'Client event id was already used for another prayer action' using errcode = '23505';
    end if;
    return v_cached_result;
  end if;

  select po.id, po.window_start, po.window_end, po.status
  into v_occ_id, v_window_start, v_window_end, v_status
  from public.prayer_occurrences as po
  where po.user_id = v_user_id
    and po.prayer = p_prayer
    and po.occurrence_date = p_date
  for update;

  if not found then
    raise exception 'Prayer occurrence not found for % on %', p_prayer, p_date using errcode = 'P0002';
  end if;

  if v_status = 'done' then
    raise exception 'Prayer occurrence is already done' using errcode = '55000';
  end if;

  select dl.early_attempts, dl.locked, dl.locked_until
  into v_attempts, v_locked, v_locked_until
  from public.prayer_daily_locks as dl
  where dl.user_id = v_user_id
    and dl.occurrence_date = p_date
  for update;

  if not found then
    v_attempts := 0;
    v_locked := false;
    v_locked_until := null;
  elsif v_locked and v_locked_until is not null and v_now >= v_locked_until then
    v_attempts := 0;
    v_locked := false;
    v_locked_until := null;
    update public.prayer_daily_locks as dl
    set early_attempts = 0, locked = false, locked_until = null, updated_at = v_now
    where dl.user_id = v_user_id and dl.occurrence_date = p_date;
  end if;

  if v_now < v_window_start then
    if not v_locked then
      v_attempts := v_attempts + 1;
      v_locked := v_attempts >= 3;
      if v_locked then
        select pg_catalog.min(po.window_start) into v_next_prayer_start
        from public.prayer_occurrences as po
        where po.user_id = v_user_id
          and po.occurrence_date = p_date
          and po.window_start > v_now;

        v_locked_until := coalesce(v_next_prayer_start, v_window_start);
      end if;

      insert into public.prayer_daily_locks (
        user_id, occurrence_date, early_attempts, locked, locked_until, updated_at
      )
      values (v_user_id, p_date, v_attempts, v_locked, v_locked_until, v_now)
      on conflict (user_id, occurrence_date) do update
        set early_attempts = excluded.early_attempts,
            locked = excluded.locked,
            locked_until = excluded.locked_until,
            updated_at = excluded.updated_at;
    end if;

    insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
    values (
      v_user_id,
      p_client_event_id,
      'prayer_marked',
      pg_catalog.jsonb_build_object(
        'prayer', p_prayer,
        'occurrence_date', p_date,
        'within_window', false,
        'early', true,
        'attempt', v_attempts,
        'locked', v_locked,
        'locked_until', v_locked_until
      ),
      'home',
      v_now
    )
    on conflict (user_id, client_event_id) do nothing;

    v_result := pg_catalog.jsonb_build_object(
      'ok', false,
      'error', 'too_early',
      'prayer', p_prayer,
      'occurrence_date', p_date,
      'attempt', v_attempts,
      'locked', v_locked,
      'locked_until', v_locked_until,
      'window_start', v_window_start,
      'xp_awarded', 0,
      'coins_awarded', 0
    );

    insert into public.prayer_action_results (
      user_id, client_event_id, action, prayer_occurrence_id, prayer, occurrence_date, result
    ) values (
      v_user_id, p_client_event_id, 'mark', v_occ_id, p_prayer, p_date, v_result
    );

    return v_result;
  end if;

  select coalesce((config.value #>> '{}')::integer, 10) into v_prayer_xp
  from public.config as config where config.key = 'prayer_xp';
  select coalesce((config.value #>> '{}')::integer, 20) into v_all_five_bonus_xp
  from public.config as config where config.key = 'prayer_all_five_bonus_xp';
  select coalesce((config.value #>> '{}')::numeric, 5) into v_coins_divisor
  from public.config as config where config.key = 'coins_divisor';
  select coalesce((config.value #>> '{}')::numeric, 50) into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  v_within_window := v_now <= v_window_end;
  if v_within_window then
    v_xp_awarded := v_prayer_xp;
  else
    v_xp_awarded := pg_catalog.floor(v_prayer_xp::numeric / 2)::integer;
  end if;
  v_coins_awarded := pg_catalog.floor(v_xp_awarded::numeric / v_coins_divisor)::integer;

  update public.prayer_occurrences as po
  set status = 'done',
      marked_at = v_now,
      within_window = v_within_window,
      xp_awarded = v_xp_awarded,
      coins_awarded = v_coins_awarded,
      bonus_xp_awarded = 0,
      bonus_coins_awarded = 0
  where po.id = v_occ_id
    and po.user_id = v_user_id;

  select pg_catalog.count(*)::integer,
         pg_catalog.bool_or(po.bonus_xp_awarded > 0)
  into v_done_count, v_bonus_already_awarded
  from public.prayer_occurrences as po
  where po.user_id = v_user_id
    and po.occurrence_date = p_date
    and po.status = 'done';

  if v_done_count = 5 and not coalesce(v_bonus_already_awarded, false) then
    v_bonus_xp := v_all_five_bonus_xp;
    v_bonus_coins := pg_catalog.floor(v_bonus_xp::numeric / v_coins_divisor)::integer;

    update public.prayer_occurrences as po
    set bonus_xp_awarded = v_bonus_xp,
        bonus_coins_awarded = v_bonus_coins
    where po.id = v_occ_id
      and po.user_id = v_user_id;
  end if;

  if (v_xp_awarded + v_bonus_xp) <> 0 then
    insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
    values (
      v_user_id,
      v_xp_awarded + v_bonus_xp,
      case when v_bonus_xp > 0 then 'prayer_marked_all_five_bonus' else 'prayer_marked' end,
      'prayer_occurrence',
      v_occ_id
    );
  end if;

  if (v_coins_awarded + v_bonus_coins) <> 0 then
    insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
    values (
      v_user_id,
      v_coins_awarded + v_bonus_coins,
      case when v_bonus_coins > 0 then 'prayer_marked_all_five_bonus' else 'prayer_marked' end,
      'prayer_occurrence',
      v_occ_id
    );
  end if;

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

  insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
  values (
    v_user_id,
    p_client_event_id,
    'prayer_marked',
    pg_catalog.jsonb_build_object(
      'prayer', p_prayer,
      'occurrence_date', p_date,
      'within_window', v_within_window,
      'early', false,
      'xp_awarded', v_xp_awarded,
      'bonus_xp_awarded', v_bonus_xp
    ),
    'home',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing;

  v_result := pg_catalog.jsonb_build_object(
    'ok', true,
    'prayer', p_prayer,
    'occurrence_date', p_date,
    'within_window', v_within_window,
    'xp_awarded', v_xp_awarded,
    'coins_awarded', v_coins_awarded,
    'bonus_xp_awarded', v_bonus_xp,
    'bonus_coins_awarded', v_bonus_coins,
    'xp_total', v_xp_total,
    'coins', v_coins_total,
    'level', v_level
  );

  insert into public.prayer_action_results (
    user_id, client_event_id, action, prayer_occurrence_id, prayer, occurrence_date, result
  ) values (
    v_user_id, p_client_event_id, 'mark', v_occ_id, p_prayer, p_date, v_result
  );

  return v_result;
end;
$function$;

create or replace function public.unmark_prayer(
  p_prayer text,
  p_date date,
  p_client_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_action text;
  v_cached_result jsonb;
  v_occ_id uuid;
  v_status text;
  v_xp_awarded integer;
  v_coins_awarded integer;
  v_bonus_holder_id uuid;
  v_bonus_xp integer := 0;
  v_bonus_coins integer := 0;
  v_total_xp_rev integer;
  v_total_coins_rev integer;
  v_level_xp_base numeric;
  v_xp_total integer;
  v_coins_total integer;
  v_level integer;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  if p_prayer is null or p_prayer not in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha') then
    raise exception 'Invalid prayer: %', p_prayer using errcode = '22023';
  end if;

  if p_date is null then
    raise exception 'Occurrence date is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':prayer:' || p_client_event_id::text, 0)
  );

  select actions.action, actions.result
  into v_action, v_cached_result
  from public.prayer_action_results as actions
  where actions.user_id = v_user_id
    and actions.client_event_id = p_client_event_id;

  if found then
    if v_action <> 'unmark' then
      raise exception 'Client event id was already used for another prayer action' using errcode = '23505';
    end if;
    return v_cached_result;
  end if;

  select po.id, po.status, po.xp_awarded, po.coins_awarded
  into v_occ_id, v_status, v_xp_awarded, v_coins_awarded
  from public.prayer_occurrences as po
  where po.user_id = v_user_id
    and po.prayer = p_prayer
    and po.occurrence_date = p_date
  for update;

  if not found then
    raise exception 'Prayer occurrence not found for % on %', p_prayer, p_date using errcode = 'P0002';
  end if;

  if v_status <> 'done' then
    raise exception 'Prayer occurrence is not done' using errcode = '55000';
  end if;

  select po.id, po.bonus_xp_awarded, po.bonus_coins_awarded
  into v_bonus_holder_id, v_bonus_xp, v_bonus_coins
  from public.prayer_occurrences as po
  where po.user_id = v_user_id
    and po.occurrence_date = p_date
    and (po.bonus_xp_awarded > 0 or po.bonus_coins_awarded > 0)
  limit 1
  for update;

  if found then
    update public.prayer_occurrences as po
    set bonus_xp_awarded = 0, bonus_coins_awarded = 0
    where po.id = v_bonus_holder_id and po.user_id = v_user_id;
  else
    v_bonus_xp := 0;
    v_bonus_coins := 0;
  end if;

  update public.prayer_occurrences as po
  set status = 'pending',
      marked_at = null,
      within_window = null,
      xp_awarded = 0,
      coins_awarded = 0
  where po.id = v_occ_id
    and po.user_id = v_user_id;

  v_total_xp_rev := coalesce(v_xp_awarded, 0) + coalesce(v_bonus_xp, 0);
  v_total_coins_rev := coalesce(v_coins_awarded, 0) + coalesce(v_bonus_coins, 0);

  if v_total_xp_rev <> 0 then
    insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
    values (v_user_id, -v_total_xp_rev, 'prayer_unmarked', 'prayer_occurrence', v_occ_id);
  end if;

  if v_total_coins_rev <> 0 then
    insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
    values (v_user_id, -v_total_coins_rev, 'prayer_unmarked', 'prayer_occurrence', v_occ_id);
  end if;

  select coalesce((config.value #>> '{}')::numeric, 50) into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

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

  insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
  values (
    v_user_id,
    p_client_event_id,
    'prayer_unmarked',
    pg_catalog.jsonb_build_object(
      'prayer', p_prayer,
      'occurrence_date', p_date,
      'xp_reversed', v_total_xp_rev,
      'coins_reversed', v_total_coins_rev
    ),
    'home',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing;

  v_result := pg_catalog.jsonb_build_object(
    'ok', true,
    'prayer', p_prayer,
    'occurrence_date', p_date,
    'status', 'pending',
    'xp_reversed', v_total_xp_rev,
    'coins_reversed', v_total_coins_rev,
    'xp_total', v_xp_total,
    'coins', v_coins_total,
    'level', v_level
  );

  insert into public.prayer_action_results (
    user_id, client_event_id, action, prayer_occurrence_id, prayer, occurrence_date, result
  ) values (
    v_user_id, p_client_event_id, 'unmark', v_occ_id, p_prayer, p_date, v_result
  );

  return v_result;
end;
$function$;

-- 4j. start_cooldown, apply_task_lock, apply_shutdown_cooldown, record_nag
create or replace function public.start_cooldown(
  p_client_event_id uuid,
  p_reason text default 'tease_score'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_cached jsonb;
  v_timezone text;
  v_today date;
  v_existing_cooldown timestamptz;
  v_shutdowns_today integer;
  v_last_shutdown_date date;
  v_next_shutdowns integer;
  v_duration integer;
  v_candidate_until timestamptz;
  v_new_cooldown_until timestamptz;
  v_reason text := coalesce(nullif(pg_catalog.btrim(p_reason), ''), 'tease_score');
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':cooldown:' || p_client_event_id::text, 0)
  );

  select car.result into v_cached
  from public.cooldown_action_results as car
  where car.user_id = v_user_id
    and car.client_event_id = p_client_event_id;

  if found then
    return v_cached;
  end if;

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  v_today := (v_now at time zone coalesce(v_timezone, 'UTC'))::date;

  select state.cooldown_until, state.shutdowns_today, state.last_shutdown_date
  into v_existing_cooldown, v_shutdowns_today, v_last_shutdown_date
  from public.user_state as state
  where state.user_id = v_user_id
  for update;

  if v_last_shutdown_date is null or v_last_shutdown_date <> v_today then
    v_shutdowns_today := 0;
  end if;

  v_next_shutdowns := coalesce(v_shutdowns_today, 0) + 1;

  if v_next_shutdowns = 1 then
    select coalesce((config.value #>> '{}')::integer, 30) into v_duration
    from public.config as config where config.key = 'cooldown_escalation_seconds_1';
  elsif v_next_shutdowns = 2 then
    select coalesce((config.value #>> '{}')::integer, 120) into v_duration
    from public.config as config where config.key = 'cooldown_escalation_seconds_2';
  elsif v_next_shutdowns = 3 then
    select coalesce((config.value #>> '{}')::integer, 600) into v_duration
    from public.config as config where config.key = 'cooldown_escalation_seconds_3';
  else
    select coalesce((config.value #>> '{}')::integer, 1800) into v_duration
    from public.config as config where config.key = 'cooldown_escalation_seconds_4';
  end if;

  v_candidate_until := v_now + pg_catalog.make_interval(secs => v_duration);
  if v_existing_cooldown is not null and v_existing_cooldown > v_candidate_until then
    v_new_cooldown_until := v_existing_cooldown;
  else
    v_new_cooldown_until := v_candidate_until;
  end if;

  update public.user_state as state
  set cooldown_until = v_new_cooldown_until,
      shutdowns_today = v_next_shutdowns,
      last_shutdown_date = v_today
  where state.user_id = v_user_id;

  insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
  values (
    v_user_id,
    p_client_event_id,
    'shutdown_started',
    pg_catalog.jsonb_build_object(
      'reason', v_reason,
      'duration_seconds', v_duration,
      'shutdowns_today', v_next_shutdowns,
      'cooldown_until', v_new_cooldown_until
    ),
    'home',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing;

  v_result := pg_catalog.jsonb_build_object(
    'ok', true,
    'reason', v_reason,
    'duration_seconds', v_duration,
    'shutdowns_today', v_next_shutdowns,
    'cooldown_until', v_new_cooldown_until
  );

  insert into public.cooldown_action_results (
    user_id, client_event_id, reason, cooldown_until, result
  ) values (
    v_user_id, p_client_event_id, v_reason, v_new_cooldown_until, v_result
  );

  return v_result;
end;
$function$;

create or replace function public.apply_task_lock(
  p_task_id uuid,
  p_duration_seconds integer default 120,
  p_reason text default 'toggle_loop'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_duration integer := greatest(10, least(coalesce(p_duration_seconds, 120), 1800));
  v_locked_until timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform 1
  from public.tasks as t
  where t.id = p_task_id
    and t.user_id = v_user_id;

  if not found then
    raise exception 'Task not found or not owned by caller' using errcode = 'P0002';
  end if;

  v_locked_until := v_now + pg_catalog.make_interval(secs => v_duration);

  insert into public.task_locks (user_id, task_id, locked_until, reason)
  values (v_user_id, p_task_id, v_locked_until, coalesce(p_reason, 'toggle_loop'))
  on conflict (user_id, task_id) do update
    set locked_until = greatest(public.task_locks.locked_until, excluded.locked_until),
        reason = excluded.reason
  returning locked_until into v_locked_until;

  return pg_catalog.jsonb_build_object(
    'task_id', p_task_id,
    'locked_until', v_locked_until,
    'server_now', v_now,
    'duration_seconds', v_duration
  );
end;
$function$;

create or replace function public.apply_shutdown_cooldown(
  p_base_seconds integer default 30,
  p_reason text default 'teasing'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_today date;
  v_prev_date date;
  v_prev_count integer;
  v_next_count integer;
  v_base integer := greatest(10, least(coalesce(p_base_seconds, 30), 300));
  v_duration integer;
  v_cooldown_until timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  v_today := (v_now at time zone coalesce(v_timezone, 'UTC'))::date;

  select state.last_shutdown_date, state.shutdowns_today
  into v_prev_date, v_prev_count
  from public.user_state as state
  where state.user_id = v_user_id
  for update;

  if not found then
    raise exception 'User state not found' using errcode = 'P0002';
  end if;

  if v_prev_date = v_today then
    v_next_count := coalesce(v_prev_count, 0) + 1;
  else
    v_next_count := 1;
  end if;

  v_duration := least(300, v_base * (2 ^ least(v_next_count - 1, 4))::integer);
  v_cooldown_until := v_now + pg_catalog.make_interval(secs => v_duration);

  update public.user_state as state
  set cooldown_until = v_cooldown_until,
      shutdowns_today = v_next_count,
      last_shutdown_date = v_today
  where state.user_id = v_user_id;

  insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
  values (
    v_user_id,
    pg_catalog.gen_random_uuid(),
    'app_closed',
    pg_catalog.jsonb_build_object(
      'reason', 'shutdown',
      'trigger', coalesce(p_reason, 'teasing'),
      'shutdowns_today', v_next_count,
      'duration_seconds', v_duration
    ),
    'home',
    v_now
  );

  return pg_catalog.jsonb_build_object(
    'cooldown_until', v_cooldown_until,
    'shutdowns_today', v_next_count,
    'duration_seconds', v_duration,
    'server_now', v_now
  );
end;
$function$;

create or replace function public.record_nag(
  p_rule_id text,
  p_line_text text default null,
  p_delivered_via text default 'bubble',
  p_task_id uuid default null,
  p_line_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_id uuid;
  v_shown_at timestamptz := public._now();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_rule_id is null or pg_catalog.btrim(p_rule_id) = '' then
    raise exception 'rule_id is required' using errcode = '22023';
  end if;

  insert into public.nag_log (
    user_id, rule_id, line_id, line_text, task_id, delivered_via, shown_at
  ) values (
    v_user_id,
    p_rule_id,
    p_line_id,
    p_line_text,
    p_task_id,
    coalesce(p_delivered_via, 'bubble'),
    v_shown_at
  )
  returning id into v_id;

  return pg_catalog.jsonb_build_object(
    'id', v_id,
    'rule_id', p_rule_id,
    'shown_at', v_shown_at
  );
end;
$function$;

-- 4k. evaluate_promises, vow_checkin, log_event
create or replace function public.evaluate_promises(p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_today date;
  v_yesterday date;
  v_promise record;
  v_total_tasks integer;
  v_done_tasks integer;
  v_total_prayers integer;
  v_done_prayers integer;
  v_streak integer;
  v_other_active integer;
  v_collateral_used_today integer;
  v_collateral_remaining integer;
  v_collateral_penalty integer;
  v_trust_res jsonb;
  v_delta integer;
  v_collateral_delta integer;
  v_total_delta integer := 0;
  v_broken_count integer := 0;
  v_kept_count integer := 0;
  v_latest_trust integer;
  v_is_broken boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  v_today := coalesce(p_date, (v_now at time zone coalesce(v_timezone, 'UTC'))::date);
  v_yesterday := v_today - 1;

  select state.streak_current::integer, state.trust::integer
  into v_streak, v_latest_trust
  from public.user_state as state
  where state.user_id = v_user_id;

  for v_promise in
    select p.id, p.check_type, p.weight, p.starts_at
    from public.promises as p
    where p.user_id = v_user_id
      and p.status = 'active'
      and p.check_type in ('task_linked', 'prayer_linked', 'streak')
      and (p.starts_at at time zone coalesce(v_timezone, 'UTC'))::date <= v_yesterday
      and (p.ends_at is null or (p.ends_at at time zone coalesce(v_timezone, 'UTC'))::date >= v_yesterday)
      and not exists (
        select 1 from public.promise_results as pr
        where pr.promise_id = p.id and pr.result_date = v_yesterday
      )
    order by p.created_at asc, p.id asc
  loop
    v_is_broken := false;

    if v_promise.check_type = 'task_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where occ.status = 'done')::integer
      into v_total_tasks, v_done_tasks
      from public.task_occurrences as occ
      where occ.user_id = v_user_id and occ.occurrence_date = v_yesterday;

      if v_total_tasks > 0 and v_done_tasks < v_total_tasks then
        v_is_broken := true;
      end if;
    elsif v_promise.check_type = 'prayer_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where po.status = 'done')::integer
      into v_total_prayers, v_done_prayers
      from public.prayer_occurrences as po
      where po.user_id = v_user_id and po.occurrence_date = v_yesterday;

      if v_total_prayers > 0 and v_done_prayers < v_total_prayers then
        v_is_broken := true;
      end if;
    elsif v_promise.check_type = 'streak' then
      if coalesce(v_streak, 0) = 0 then
        v_is_broken := true;
      end if;
    end if;

    if v_is_broken then
      v_trust_res := public.adjust_trust(
        v_user_id, -8, 'promise_broken_auto', 'promise', v_promise.id
      );
      v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
      v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);

      select pg_catalog.count(*)::integer into v_other_active
      from public.promises as other_p
      where other_p.user_id = v_user_id
        and other_p.status = 'active'
        and other_p.id <> v_promise.id;

      select coalesce(pg_catalog.sum(-tl.delta), 0)::integer into v_collateral_used_today
      from public.trust_ledger as tl
      where tl.user_id = v_user_id
        and tl.reason = 'promise_broken_collateral'
        and (tl.created_at at time zone coalesce(v_timezone, 'UTC'))::date = v_today;

      v_collateral_remaining := greatest(0, 3 - v_collateral_used_today);
      v_collateral_penalty := least(v_other_active, v_collateral_remaining);
      v_collateral_delta := 0;

      if v_collateral_penalty > 0 then
        v_trust_res := public.adjust_trust(
          v_user_id, -v_collateral_penalty, 'promise_broken_collateral', 'promise', v_promise.id
        );
        v_collateral_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
      end if;

      insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
      values (v_user_id, v_promise.id, v_yesterday, 'broken', v_delta + v_collateral_delta);

      v_total_delta := v_total_delta + v_delta + v_collateral_delta;
      v_broken_count := v_broken_count + 1;
    end if;
  end loop;

  for v_promise in
    select p.id, p.check_type, p.weight
    from public.promises as p
    where p.user_id = v_user_id
      and p.status = 'active'
      and p.check_type in ('task_linked', 'prayer_linked', 'streak')
      and (p.ends_at is null or (p.ends_at at time zone coalesce(v_timezone, 'UTC'))::date >= v_today)
      and not exists (
        select 1 from public.promise_results as pr
        where pr.promise_id = p.id and pr.result_date = v_today
      )
    order by p.created_at asc, p.id asc
  loop
    if v_promise.check_type = 'task_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where occ.status = 'done')::integer
      into v_total_tasks, v_done_tasks
      from public.task_occurrences as occ
      where occ.user_id = v_user_id and occ.occurrence_date = v_today;

      if v_total_tasks > 0 and v_done_tasks = v_total_tasks then
        v_trust_res := public.adjust_trust(
          v_user_id, 2, 'promise_kept_auto', 'promise', v_promise.id
        );
        v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
        insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
        values (v_user_id, v_promise.id, v_today, 'kept', v_delta);
        v_total_delta := v_total_delta + v_delta;
        v_kept_count := v_kept_count + 1;
      end if;
    elsif v_promise.check_type = 'prayer_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where po.status = 'done')::integer
      into v_total_prayers, v_done_prayers
      from public.prayer_occurrences as po
      where po.user_id = v_user_id and po.occurrence_date = v_today;

      if v_total_prayers >= 5 and v_done_prayers = v_total_prayers then
        v_trust_res := public.adjust_trust(
          v_user_id, 2, 'promise_kept_auto', 'promise', v_promise.id
        );
        v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
        insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
        values (v_user_id, v_promise.id, v_today, 'kept', v_delta);
        v_total_delta := v_total_delta + v_delta;
        v_kept_count := v_kept_count + 1;
      end if;
    elsif v_promise.check_type = 'streak' then
      if coalesce(v_streak, 0) >= 3 then
        v_trust_res := public.adjust_trust(
          v_user_id, 2, 'promise_kept_auto', 'promise', v_promise.id
        );
        v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
        insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
        values (v_user_id, v_promise.id, v_today, 'kept', v_delta);
        v_total_delta := v_total_delta + v_delta;
        v_kept_count := v_kept_count + 1;
      end if;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'kept_count', v_kept_count,
    'broken_count', v_broken_count,
    'trust_delta', v_total_delta,
    'trust', v_latest_trust
  );
end;
$function$;

create or replace function public.vow_checkin(
  p_promise_id uuid,
  p_kept boolean,
  p_client_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_today date;
  v_check_type text;
  v_status text;
  v_existing_result text;
  v_existing_delta integer;
  v_vow_trust_today integer := 0;
  v_trust_res jsonb;
  v_trust_delta integer := 0;
  v_current_trust integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_promise_id is null then
    raise exception 'Promise id is required' using errcode = '22023';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':vow:' || p_promise_id::text, 0)
  );

  select p.check_type, p.status
  into v_check_type, v_status
  from public.promises as p
  where p.id = p_promise_id
    and p.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Vow not found or not owned by caller' using errcode = 'P0002';
  end if;

  if v_check_type <> 'vow' then
    raise exception 'Promise is not a vow' using errcode = '22023';
  end if;

  if v_status <> 'active' then
    raise exception 'Vow is not active' using errcode = '55000';
  end if;

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  v_today := (v_now at time zone coalesce(v_timezone, 'UTC'))::date;

  select state.trust::integer into v_current_trust
  from public.user_state as state
  where state.user_id = v_user_id;

  select pr.result, pr.trust_delta
  into v_existing_result, v_existing_delta
  from public.promise_results as pr
  where pr.promise_id = p_promise_id
    and pr.user_id = v_user_id
    and pr.result_date = v_today;

  if found then
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'already_checked_in', true,
      'promise_id', p_promise_id,
      'result_date', v_today,
      'result', v_existing_result,
      'trust_delta', 0,
      'trust', v_current_trust
    );
  end if;

  if coalesce(p_kept, false) then
    select coalesce(pg_catalog.sum(tl.delta), 0)::integer into v_vow_trust_today
    from public.trust_ledger as tl
    where tl.user_id = v_user_id
      and tl.reason = 'vow_checkin'
      and (tl.created_at at time zone coalesce(v_timezone, 'UTC'))::date = v_today;

    if v_vow_trust_today < 1 then
      v_trust_res := public.adjust_trust(v_user_id, 1, 'vow_checkin', 'promise', p_promise_id);
      v_trust_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
      v_current_trust := coalesce((v_trust_res ->> 'trust')::integer, v_current_trust);
    end if;
  end if;

  insert into public.promise_results (
    user_id, promise_id, result_date, result, trust_delta
  ) values (
    v_user_id,
    p_promise_id,
    v_today,
    case when coalesce(p_kept, false) then 'kept' else 'broken' end,
    v_trust_delta
  );

  insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
  values (
    v_user_id,
    p_client_event_id,
    'vow_checked_in',
    pg_catalog.jsonb_build_object(
      'promise_id', p_promise_id,
      'kept', coalesce(p_kept, false),
      'trust_delta', v_trust_delta
    ),
    'promises',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'already_checked_in', false,
    'promise_id', p_promise_id,
    'result_date', v_today,
    'result', case when coalesce(p_kept, false) then 'kept' else 'broken' end,
    'trust_delta', v_trust_delta,
    'trust', v_current_trust
  );
end;
$function$;

create or replace function public.log_event(
  p_client_event_id uuid,
  p_type text,
  p_payload jsonb default '{}'::jsonb,
  p_screen text default 'unknown',
  p_occurred_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_event_id uuid;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  if p_type is null or not (p_type = any(public.allowed_event_types())) then
    raise exception 'Invalid event type: %', p_type using errcode = '22023';
  end if;

  if pg_catalog.octet_length(v_payload::text) > 4096 then
    raise exception 'Payload size exceeds 4 KB limit' using errcode = '22023';
  end if;

  insert into public.events (
    user_id, client_event_id, type, payload, screen, occurred_at
  ) values (
    v_user_id,
    p_client_event_id,
    p_type,
    v_payload,
    coalesce(p_screen, 'unknown'),
    coalesce(p_occurred_at, public._now())
  )
  on conflict (user_id, client_event_id) do nothing
  returning id into v_event_id;

  return pg_catalog.jsonb_build_object(
    'client_event_id', p_client_event_id,
    'logged', v_event_id is not null
  );
end;
$function$;
