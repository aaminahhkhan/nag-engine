-- Milestone 8b: Teasing, Fatigue, Shutdown & Cooldown
-- Adds M8b event types, detector/cooldown config, cooldown_action_results,
-- start_cooldown RPC (idempotent + escalating + midnight reset),
-- active-cooldown guards in task RPCs, and dev_tools_enabled-gated tease dev RPCs.

-- ---------------------------------------------------------------------------
-- 1. Extend single-source events type whitelist
-- ---------------------------------------------------------------------------
create or replace function public.allowed_event_types()
returns text[]
language sql
immutable
as $$
  select array[
    'app_opened',
    'app_closed',
    'screen_viewed',
    'x_poked',
    'task_created',
    'task_edited',
    'task_deleted',
    'task_completed',
    'task_uncompleted',
    'task_rescheduled',
    'prayer_marked',
    'prayer_unmarked',
    'prayer_day_locked',
    'promise_created',
    'promise_deleted',
    'promise_broken',
    'vow_checked_in',
    'achievement_claimed',
    'nag_shown',
    'nag_dismissed',
    'day_closed',
    'add_delete_loop',
    'bulk_mark',
    'mark_then_undo',
    'undo_after_praise',
    'idle_teasing',
    'shutdown_started',
    'task_locked',
    'task_unlocked'
  ]::text[];
$$;

revoke all on function public.allowed_event_types() from public, anon, authenticated, service_role;
grant execute on function public.allowed_event_types() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. M8b detector and cooldown escalation config (do not clobber dev_tools_enabled)
-- ---------------------------------------------------------------------------
insert into public.config (key, value) values
  ('tease_score_window_seconds', '60'::jsonb),
  ('tease_score_lock_threshold', '6'::jsonb),
  ('tease_score_shutdown_threshold', '10'::jsonb),
  ('add_delete_loop_limit', '5'::jsonb),
  ('add_delete_loop_window_seconds', '300'::jsonb),
  ('bulk_mark_min_tasks', '4'::jsonb),
  ('bulk_mark_window_seconds', '15'::jsonb),
  ('bulk_mark_all_window_seconds', '5'::jsonb),
  ('mark_then_undo_count', '3'::jsonb),
  ('mark_then_undo_window_seconds', '120'::jsonb),
  ('idle_tease_warn_seconds', '300'::jsonb),
  ('idle_tease_close_seconds', '600'::jsonb),
  ('cooldown_escalation_seconds_1', '30'::jsonb),
  ('cooldown_escalation_seconds_2', '120'::jsonb),
  ('cooldown_escalation_seconds_3', '600'::jsonb),
  ('cooldown_escalation_seconds_4', '1800'::jsonb)
on conflict (key) do update set value = excluded.value;

-- ---------------------------------------------------------------------------
-- 3. Idempotency table for start_cooldown
-- ---------------------------------------------------------------------------
create table if not exists public.cooldown_action_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_event_id uuid not null,
  reason text not null,
  cooldown_until timestamptz not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, client_event_id)
);

alter table public.cooldown_action_results enable row level security;

drop policy if exists cooldown_action_results_select_own on public.cooldown_action_results;
create policy cooldown_action_results_select_own on public.cooldown_action_results
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.cooldown_action_results from public, anon, authenticated;
grant select on public.cooldown_action_results to authenticated;
grant all privileges on table public.cooldown_action_results to service_role;

-- ---------------------------------------------------------------------------
-- 4. start_cooldown(p_client_event_id uuid, p_reason text)
--    Idempotent on client_event_id; escalates 30s -> 120s -> 600s -> 1800s;
--    resets at local midnight in profiles.timezone; never shortens an existing
--    longer active cooldown_until.
-- ---------------------------------------------------------------------------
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
  v_now timestamptz := pg_catalog.now();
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

revoke all on function public.start_cooldown(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.start_cooldown(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Active-cooldown guard helper + enforcement in create_task & delete_task
--    (complete_occurrence & uncomplete_occurrence already enforce cooldown in M8)
-- ---------------------------------------------------------------------------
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

  if v_cooldown_until is not null and v_cooldown_until > pg_catalog.now() then
    raise exception 'App is in X cooldown until %', v_cooldown_until using errcode = '55000';
  end if;
end;
$function$;

revoke all on function public._assert_not_in_cooldown(uuid) from public, anon, authenticated, service_role;

create or replace function public.create_task(
  p_title text,
  p_kind text,
  p_effort smallint,
  p_important boolean,
  p_schedule_time time,
  p_duration_min integer,
  p_recurrence jsonb,
  p_occurrence_date date
)
returns table (task_id uuid, occurrence_id uuid)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_timezone text;
  v_task_id uuid;
  v_occurrence_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_not_in_cooldown(v_user_id);

  if p_title is null or pg_catalog.length(pg_catalog.btrim(p_title)) = 0 then
    raise exception 'Task title is required' using errcode = '22023';
  end if;

  if p_kind not in ('routine', 'one_off') then
    raise exception 'Task kind must be routine or one_off' using errcode = '22023';
  end if;

  if p_effort is null or p_effort not between 1 and 5 then
    raise exception 'Effort must be between 1 and 5' using errcode = '22023';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if p_kind = 'routine' then
    if p_recurrence is null
      or pg_catalog.jsonb_typeof(p_recurrence) <> 'object'
      or pg_catalog.jsonb_typeof(p_recurrence -> 'days') <> 'array'
      or pg_catalog.jsonb_array_length(p_recurrence -> 'days') = 0
      or exists (
        select 1
        from pg_catalog.jsonb_array_elements_text(p_recurrence -> 'days') as days(day_number)
        where days.day_number !~ '^[1-7]$'
      )
    then
      raise exception 'Routine recurrence must contain ISO weekdays 1 through 7' using errcode = '22023';
    end if;
  elsif p_occurrence_date is null then
    raise exception 'One-off tasks require an occurrence date' using errcode = '22023';
  end if;

  insert into public.tasks (user_id, title, kind, effort, important, schedule_time, duration_min, recurrence)
  values (
    v_user_id,
    pg_catalog.btrim(p_title),
    p_kind,
    p_effort,
    coalesce(p_important, false),
    p_schedule_time,
    p_duration_min,
    case when p_kind = 'routine' then p_recurrence else null end
  )
  returning id into v_task_id;

  if p_kind = 'one_off' then
    insert into public.task_occurrences (user_id, task_id, occurrence_date, scheduled_at)
    values (
      v_user_id,
      v_task_id,
      p_occurrence_date,
      case
        when p_schedule_time is null then null
        else pg_catalog.timezone(v_timezone, p_occurrence_date + p_schedule_time)
      end
    )
    returning id into v_occurrence_id;
  end if;

  return query select v_task_id, v_occurrence_id;
end;
$function$;

revoke all on function public.create_task(text, text, smallint, boolean, time, integer, jsonb, date) from public, anon, authenticated, service_role;
grant execute on function public.create_task(text, text, smallint, boolean, time, integer, jsonb, date) to authenticated;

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
  set archived_at = coalesce(tasks.archived_at, pg_catalog.clock_timestamp())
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
    user_id,
    client_event_id,
    type,
    payload,
    screen,
    occurred_at
  ) values (
    v_user_id,
    p_client_event_id,
    'task_deleted',
    pg_catalog.jsonb_build_object('task_id', p_task_id),
    'home',
    pg_catalog.clock_timestamp()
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

revoke all on function public.delete_task(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.delete_task(uuid, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Dev tools: dev_seed_tease_days & dev_clear_tease_days (gated by dev_tools_enabled)
-- ---------------------------------------------------------------------------
create or replace function public.dev_seed_tease_days(p_days integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_days integer := greatest(0, least(coalesce(p_days, 0), 14));
  v_i integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_dev_tools_enabled();

  for v_i in 1..v_days loop
    insert into public.events (
      user_id, client_event_id, type, payload, screen, occurred_at
    ) values (
      v_user_id,
      pg_catalog.gen_random_uuid(),
      'shutdown_started',
      pg_catalog.jsonb_build_object('seeded', true, 'day_offset', v_i),
      'dev',
      pg_catalog.now() - pg_catalog.make_interval(days => v_i)
    );
  end loop;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'tease_days_seeded', v_days
  );
end;
$function$;

revoke all on function public.dev_seed_tease_days(integer) from public, anon, authenticated, service_role;
grant execute on function public.dev_seed_tease_days(integer) to authenticated, service_role;

create or replace function public.dev_clear_tease_days()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_deleted integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_dev_tools_enabled();

  delete from public.events as ev
  where ev.user_id = v_user_id
    and ev.type in (
      'shutdown_started',
      'task_locked',
      'task_unlocked',
      'x_poked',
      'add_delete_loop',
      'bulk_mark',
      'mark_then_undo',
      'undo_after_praise',
      'idle_teasing'
    );

  get diagnostics v_deleted = row_count;

  delete from public.cooldown_action_results as car
  where car.user_id = v_user_id;

  delete from public.task_locks as tl
  where tl.user_id = v_user_id;

  update public.user_state as state
  set cooldown_until = null,
      shutdowns_today = 0,
      last_shutdown_date = null
  where state.user_id = v_user_id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'events_deleted', v_deleted
  );
end;
$function$;

revoke all on function public.dev_clear_tease_days() from public, anon, authenticated, service_role;
grant execute on function public.dev_clear_tease_days() to authenticated, service_role;
