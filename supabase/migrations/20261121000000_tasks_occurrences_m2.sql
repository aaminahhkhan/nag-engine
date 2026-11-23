alter table public.tasks
  add column effort smallint not null default 2
  constraint tasks_effort_range_check check (effort between 1 and 5);

alter table public.task_occurrences
  add constraint task_occurrences_id_user_id_key unique (id, user_id);

insert into public.config (key, value) values
  ('xp_per_effort', '10'::jsonb),
  ('important_multiplier', '1.5'::jsonb),
  ('coins_divisor', '5'::jsonb),
  ('trivial_full_xp_per_day', '3'::jsonb),
  ('level_xp_base', '50'::jsonb),
  ('edit_window_days', '2'::jsonb)
on conflict (key) do update set value = excluded.value;

create table public.occurrence_action_results (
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

create policy occurrence_action_results_select_own on public.occurrence_action_results
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.occurrence_action_results from public, anon, authenticated;
grant select on public.occurrence_action_results to authenticated;
grant all privileges on public.occurrence_action_results to service_role;

revoke insert on public.tasks from authenticated;
revoke insert (user_id, task_id, occurrence_date, scheduled_at)
  on public.task_occurrences from authenticated;

create function public.bootstrap_user_rows()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.id is null then
    raise exception 'auth.users.id must be present for bootstrap';
  end if;

  insert into public.profiles (user_id, gender, timezone, intensity, nags_enabled)
  values (new.id, 'unset', 'UTC', 2, true)
  on conflict (user_id) do nothing;

  insert into public.user_state (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$function$;

revoke all on function public.bootstrap_user_rows() from public, anon, authenticated, service_role;

insert into public.profiles (user_id)
select users.id from auth.users as users
on conflict (user_id) do nothing;

insert into public.user_state (user_id)
select users.id from auth.users as users
on conflict (user_id) do nothing;

create trigger on_auth_user_created_bootstrap
after insert on auth.users
for each row execute function public.bootstrap_user_rows();

create function public.ensure_occurrences(p_date date)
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

create function public.create_task(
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

create function public.complete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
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

  return v_result;
end;
$function$;

create function public.uncomplete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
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

  return v_result;
end;
$function$;

revoke all on function public.ensure_occurrences(date) from public, anon, authenticated, service_role;
revoke all on function public.create_task(text, text, smallint, boolean, time, integer, jsonb, date) from public, anon, authenticated, service_role;
revoke all on function public.complete_occurrence(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.uncomplete_occurrence(uuid, uuid) from public, anon, authenticated, service_role;

grant execute on function public.ensure_occurrences(date) to authenticated;
grant execute on function public.create_task(text, text, smallint, boolean, time, integer, jsonb, date) to authenticated;
grant execute on function public.complete_occurrence(uuid, uuid) to authenticated;
grant execute on function public.uncomplete_occurrence(uuid, uuid) to authenticated;