-- Milestone 8: Persistent X Brain (nag_log), server-enforced task flip locks (task_locks),
-- escalating shutdown cooldowns (user_state.cooldown_until / shutdowns_today),
-- and server lock checks inside complete_occurrence / uncomplete_occurrence.

-- 1. nag_log table (persists rule_history, cooldowns, daily caps, repetition suppression)
create table public.nag_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  rule_id text not null,
  line_id text,
  line_text text,
  task_id uuid,
  delivered_via text not null default 'bubble' check (delivered_via in ('bubble', 'notification', 'both')),
  shown_at timestamptz not null default now(),
  dismissed_at timestamptz,
  created_at timestamptz not null default now()
);

create index nag_log_user_shown_at_idx
  on public.nag_log (user_id, shown_at desc);

alter table public.nag_log enable row level security;

create policy nag_log_select_own on public.nag_log
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.nag_log from public, anon, authenticated;
grant select on public.nag_log to authenticated;
grant all privileges on public.nag_log to service_role;

-- 2. task_locks table (server-authoritative flip locks that survive page reloads)
create table public.task_locks (
  user_id uuid not null references auth.users (id) on delete cascade,
  task_id uuid not null,
  locked_until timestamptz not null,
  reason text not null default 'toggle_loop',
  created_at timestamptz not null default now(),
  primary key (user_id, task_id),
  constraint task_locks_task_owner_fkey
    foreign key (task_id, user_id)
    references public.tasks (id, user_id) on delete cascade
);

create index task_locks_user_until_idx
  on public.task_locks (user_id, locked_until);

alter table public.task_locks enable row level security;

create policy task_locks_select_own on public.task_locks
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.task_locks from public, anon, authenticated;
grant select on public.task_locks to authenticated;
grant all privileges on public.task_locks to service_role;

-- 3. Track last shutdown date on user_state so shutdowns_today resets cleanly each day
alter table public.user_state
  add column if not exists last_shutdown_date date;

-- 4. record_nag RPC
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
  v_shown_at timestamptz := pg_catalog.now();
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

revoke all on function public.record_nag(text, text, text, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.record_nag(text, text, text, uuid, text) to authenticated;
grant execute on function public.record_nag(text, text, text, uuid, text) to service_role;

-- 5. dismiss_nag RPC
create or replace function public.dismiss_nag(p_nag_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_dismissed_at timestamptz := pg_catalog.now();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  update public.nag_log as nl
  set dismissed_at = v_dismissed_at
  where nl.id = p_nag_id
    and nl.user_id = v_user_id
    and nl.dismissed_at is null;

  return pg_catalog.jsonb_build_object(
    'id', p_nag_id,
    'dismissed_at', v_dismissed_at
  );
end;
$function$;

revoke all on function public.dismiss_nag(uuid) from public, anon, authenticated, service_role;
grant execute on function public.dismiss_nag(uuid) to authenticated;
grant execute on function public.dismiss_nag(uuid) to service_role;

-- 6. apply_task_lock RPC
-- Persists a server-enforced task lock (default 120s, clamped 10s..1800s).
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
  v_now timestamptz := pg_catalog.now();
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

revoke all on function public.apply_task_lock(uuid, integer, text) from public, anon, authenticated, service_role;
grant execute on function public.apply_task_lock(uuid, integer, text) to authenticated;
grant execute on function public.apply_task_lock(uuid, integer, text) to service_role;

-- 7. apply_shutdown_cooldown RPC
-- Escalates shutdowns_today (30s -> 60s -> 120s -> max 300s), sets user_state.cooldown_until,
-- and logs an app_closed (reason='shutdown') event.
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
  v_now timestamptz := pg_catalog.now();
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

  -- Escalate: 1st = base (30s), 2nd = 60s, 3rd = 120s, capped at 300s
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
    gen_random_uuid(),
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

revoke all on function public.apply_shutdown_cooldown(integer, text) from public, anon, authenticated, service_role;
grant execute on function public.apply_shutdown_cooldown(integer, text) to authenticated;
grant execute on function public.apply_shutdown_cooldown(integer, text) to service_role;

-- 8. Server-enforced lock guard inside complete_occurrence & uncomplete_occurrence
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

  if v_cooldown_until is not null and v_cooldown_until > pg_catalog.now() then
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
    and tl.locked_until > pg_catalog.now();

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
    v_user_id, p_client_event_id, 'task_completed', v_result, 'tasks', pg_catalog.clock_timestamp()
  );

  return v_result;
end;
$function$;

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

  if v_cooldown_until is not null and v_cooldown_until > pg_catalog.now() then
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
    and tl.locked_until > pg_catalog.now();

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
    v_user_id, p_client_event_id, 'task_uncompleted', v_result, 'tasks', pg_catalog.clock_timestamp()
  );

  return v_result;
end;
$function$;
