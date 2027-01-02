-- X may take a break from interacting, but the user's planner and health
-- records must remain available. One canonical shutdown receipt, one ladder,
-- and no extension or count increase while an earlier cooldown is active.
create or replace function public.apply_owned_shutdown_cooldown(
  p_expected_owner uuid,p_request_id uuid,p_reason text,p_requested_at timestamptz
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  v_now timestamptz:=public._now();
  tz text;
  enabled boolean;
  today date;
  old_until timestamptz;
  old_date date;
  old_count integer;
  next_count integer;
  duration integer;
  until_at timestamptz;
  cached public.cooldown_action_results%rowtype;
  reason text:=coalesce(nullif(pg_catalog.btrim(p_reason),''),'teasing');
  result jsonb;
  outcome text;
begin
  if uid is null or uid is distinct from p_expected_owner then
    raise exception 'Account does not own this cooldown request' using errcode='28000';
  end if;
  if p_request_id is null or p_requested_at is null or pg_catalog.length(reason)>80 then
    raise exception 'Invalid cooldown request' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||':cooldown:'||p_request_id::text,0));
  select * into cached from public.cooldown_action_results where user_id=uid and client_event_id=p_request_id;
  if found then
    if cached.reason<>reason then raise exception 'Cooldown request was already used for another reason' using errcode='22023';end if;
    return cached.result;
  end if;
  select cooldown_until,last_shutdown_date,shutdowns_today into old_until,old_date,old_count
    from public.user_state where user_id=uid for update;
  if not found then raise exception 'User state not found' using errcode='P0002';end if;
  select timezone,nags_enabled into tz,enabled from public.profiles where user_id=uid;
  if not found then raise exception 'Profile not found' using errcode='P0002';end if;
  today:=(v_now at time zone coalesce(tz,'UTC'))::date;
  next_count:=case when old_date=today then coalesce(old_count,0) else 0 end;
  until_at:=null;
  duration:=0;
  if not enabled and not (reason='dev_test' and exists(
    select 1 from public.config where key='dev_tools_enabled' and value='true'::jsonb)) then
    outcome:='disabled';
  elsif old_until>v_now then
    outcome:='active';
    until_at:=old_until;
    duration:=pg_catalog.ceil(extract(epoch from old_until-v_now))::integer;
  elsif p_requested_at<v_now-interval '90 seconds' or p_requested_at>v_now+interval '60 seconds' then
    -- A lost response to a committed request was handled by the receipt above.
    -- Never start a brand-new shutdown days later from an offline request.
    outcome:='expired';
  else
    next_count:=next_count+1;
    select (value #>> '{}')::integer into duration from public.config
      where key='cooldown_escalation_seconds_'||least(next_count,4)::text;
    duration:=greatest(10,least(1800,coalesce(duration,
      case least(next_count,4) when 1 then 30 when 2 then 120 when 3 then 600 else 1800 end)));
    until_at:=v_now+pg_catalog.make_interval(secs=>duration);
    outcome:='started';
    update public.user_state set cooldown_until=until_at,shutdowns_today=next_count,last_shutdown_date=today
      where user_id=uid;
    insert into public.events(user_id,client_event_id,type,payload,screen,occurred_at)
      values(uid,p_request_id,'shutdown_started',jsonb_build_object('reason',reason,'duration_seconds',duration,
        'shutdowns_today',next_count,'cooldown_until',until_at),'home',v_now);
  end if;
  result:=jsonb_build_object('ok',true,'outcome',outcome,'request_id',p_request_id,'reason',reason,
    'duration_seconds',duration,'shutdowns_today',next_count,'cooldown_until',until_at,'server_now',v_now);
  insert into public.cooldown_action_results(user_id,client_event_id,reason,cooldown_until,result)
    values(uid,p_request_id,reason,coalesce(until_at,v_now),result);
  return result;
end;
$$;
revoke all on function public.apply_owned_shutdown_cooldown(uuid,uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.apply_owned_shutdown_cooldown(uuid,uuid,text,timestamptz) to authenticated;

-- Existing clients share the same active guard and catalogue durations.
-- The older base-seconds parameter is retained for signature compatibility.
create or replace function public.apply_shutdown_cooldown(p_base_seconds integer default 30,p_reason text default 'teasing')
returns jsonb language sql security definer set search_path='' as $$
  select public.apply_owned_shutdown_cooldown(auth.uid(),pg_catalog.gen_random_uuid(),p_reason,public._now())
$$;
create or replace function public.start_cooldown(p_client_event_id uuid,p_reason text default 'tease_score')
returns jsonb language sql security definer set search_path='' as $$
  select public.apply_owned_shutdown_cooldown(auth.uid(),p_client_event_id,p_reason,public._now())
$$;
revoke all on function public.apply_shutdown_cooldown(integer,text) from public,anon,authenticated;
grant execute on function public.apply_shutdown_cooldown(integer,text) to authenticated,service_role;
revoke all on function public.start_cooldown(uuid,text) from public,anon,authenticated;
grant execute on function public.start_cooldown(uuid,text) to authenticated,service_role;

-- Compatibility helper used exclusively by the task create/delete/move and
-- routine editing RPCs. Keep their existing ownership checks, but don't gate
-- essential planning by X's entertainment cooldown.
create or replace function public._assert_not_in_cooldown(p_user_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_user_id then
    raise exception 'Task operation is not owned by caller' using errcode='28000';
  end if;
end;
$$;
revoke all on function public._assert_not_in_cooldown(uuid) from public,anon,authenticated,service_role;

-- Preserve canonical reward/ownership/idempotency and per-task flip locks.
-- Only the global X-interaction guard is removed from the existing actions.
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
