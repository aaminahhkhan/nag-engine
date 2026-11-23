-- Milestone 3: event log, log_event function, offline queue support,
-- and transactional completion event logging.

-- Ensure occurrence_action_results exists for backward compatibility and M2 test suite
create table if not exists public.occurrence_action_results (
  user_id uuid not null references auth.users (id) on delete cascade,
  client_event_id uuid not null,
  action text not null check (action in ('complete', 'uncomplete')),
  occurrence_id uuid not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, client_event_id),
  constraint occurrence_action_results_occurrence_owner_fkey
    foreign key (occurrence_id, user_id)
    references public.task_occurrences (id, user_id) on delete cascade
);

alter table public.occurrence_action_results enable row level security;

drop policy if exists occurrence_action_results_select_own on public.occurrence_action_results;
create policy occurrence_action_results_select_own on public.occurrence_action_results
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.occurrence_action_results from public, anon, authenticated;
grant select on public.occurrence_action_results to authenticated;
grant all privileges on public.occurrence_action_results to service_role;

-- Revoke direct insert on public.events from authenticated and anon
drop policy if exists events_insert_own on public.events;
revoke insert on public.events from public, anon, authenticated;
grant select on public.events to authenticated;

-- log_event server function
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
  v_allowed_types text[] := array[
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
    'promise_created',
    'promise_deleted',
    'achievement_claimed',
    'nag_shown',
    'nag_dismissed'
  ];
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  if p_type is null or not (p_type = any(v_allowed_types)) then
    raise exception 'Invalid event type: %', p_type using errcode = '22023';
  end if;

  if pg_catalog.octet_length(v_payload::text) > 4096 then
    raise exception 'Payload size exceeds 4 KB limit' using errcode = '22023';
  end if;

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
    p_type,
    v_payload,
    coalesce(p_screen, 'unknown'),
    coalesce(p_occurred_at, pg_catalog.clock_timestamp())
  )
  on conflict (user_id, client_event_id) do nothing
  returning id into v_event_id;

  return pg_catalog.jsonb_build_object(
    'client_event_id', p_client_event_id,
    'logged', v_event_id is not null
  );
end;
$function$;

revoke all on function public.log_event(uuid, text, jsonb, text, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.log_event(uuid, text, jsonb, text, timestamptz) to authenticated;
grant execute on function public.log_event(uuid, text, jsonb, text, timestamptz) to service_role;

-- Update complete_occurrence to write to both occurrence_action_results and public.events
create or replace function public.complete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_action text;
  v_action_occurrence_id uuid;
  v_result jsonb;
  v_timezone text;
  v_edit_window_days integer;
  v_today date;
  v_occurrence_date date;
  v_status text;
  v_effort smallint;
  v_important boolean;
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

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  select occurrences.occurrence_date, occurrences.status, tasks.effort, tasks.important
  into v_occurrence_date, v_status, v_effort, v_important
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

  v_today := (pg_catalog.now() at time zone v_timezone)::date;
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
  set status = 'done', completed_at = pg_catalog.now(),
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
  v_level := pg_catalog.floor(pg_catalog.sqrt(v_xp_total::numeric / v_level_xp_base))::integer + 1;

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
    v_user_id, p_client_event_id, 'task_completed', v_result, 'tasks', pg_catalog.clock_timestamp()
  );

  return v_result;
end;
$function$;

-- Update uncomplete_occurrence to write to both occurrence_action_results and public.events
create or replace function public.uncomplete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_action text;
  v_action_occurrence_id uuid;
  v_result jsonb;
  v_timezone text;
  v_edit_window_days integer;
  v_today date;
  v_occurrence_date date;
  v_status text;
  v_xp_awarded integer;
  v_coins_awarded integer;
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

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  select occurrences.occurrence_date, occurrences.status,
         occurrences.xp_awarded, occurrences.coins_awarded
  into v_occurrence_date, v_status, v_xp_awarded, v_coins_awarded
  from public.task_occurrences as occurrences
  where occurrences.id = p_occurrence_id
    and occurrences.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Occurrence not found or not owned by caller' using errcode = 'P0002';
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

  v_today := (pg_catalog.now() at time zone v_timezone)::date;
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
  v_level := pg_catalog.floor(pg_catalog.sqrt(v_xp_total::numeric / v_level_xp_base))::integer + 1;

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
    v_user_id, p_client_event_id, 'task_uncompleted', v_result, 'tasks', pg_catalog.clock_timestamp()
  );

  return v_result;
end;
$function$;
