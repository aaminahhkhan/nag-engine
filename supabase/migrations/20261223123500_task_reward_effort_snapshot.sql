-- A task's effort at completion is historical evidence, not the editable
-- current task definition. Legacy completed rows have no historical effort
-- receipt; freeze their current value once without changing awarded XP/coins.
alter table public.task_occurrences add column completion_effort smallint
  check(completion_effort between 1 and 5);
update public.task_occurrences o set completion_effort=t.effort
from public.tasks t where o.task_id=t.id and o.user_id=t.user_id and o.status='done';
-- Use the existing per-owner occurrence advisory lock before reading any
-- completion rows/counts (not only in the AFTER-row-change path). This
-- prevents two simultaneous completions claiming the same final full-E1 slot.
-- All callers which can undo with a row locked take the same lock first.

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
    pg_catalog.hashtextextended('occurrence_state:' || v_user_id::text, 0)
  );
  v_now := public._now();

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
    and coalesce(occurrences.completion_effort,tasks.effort) = 1;

  v_is_trivial := v_effort = 1 and v_trivial_count >= v_trivial_full_xp_per_day;
  v_xp_awarded := pg_catalog.floor(
    v_effort::numeric * v_xp_per_effort
    * case when v_important then v_important_multiplier else 1 end
    * case when v_is_trivial then 0.5 else 1 end
  )::integer;
  v_coins_awarded := pg_catalog.floor(v_xp_awarded::numeric / v_coins_divisor)::integer;

  update public.task_occurrences as occurrences
  set status = 'done', completed_at = v_now, completion_effort = v_effort,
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
    pg_catalog.hashtextextended('occurrence_state:' || v_user_id::text, 0)
  );
  v_now := public._now();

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
  set status = 'pending', completed_at = null, completion_effort = null, xp_awarded = 0, coins_awarded = 0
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

create or replace function public.apply_owned_toggle_lock(
  p_expected_owner uuid,p_trigger_event_id uuid,p_occurrence_id uuid,p_revert_event_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  v_now timestamptz:=public._now();
  prior public.toggle_lock_receipts%rowtype;
  v_action text;
  v_task uuid;
  v_status text;
  v_completed_at timestamptz;
  trigger_at timestamptz;
  latest_id uuid;
  flips int;
  enabled boolean;
  locked jsonb;
  result jsonb;
  reverted boolean:=false;
begin
  if uid is null or uid is distinct from p_expected_owner then
    raise exception 'Account does not own this lock request' using errcode='28000';
  end if;
  if p_trigger_event_id is null or p_occurrence_id is null or p_revert_event_id is null or p_trigger_event_id=p_revert_event_id then
    raise exception 'Invalid toggle lock request' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('occurrence_state:'||uid::text,0));
  v_now:=public._now();
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||':toggle-lock:'||p_trigger_event_id::text,0));
  select * into prior from public.toggle_lock_receipts where user_id=uid and trigger_event_id=p_trigger_event_id;
  if found then
    if prior.occurrence_id<>p_occurrence_id or prior.revert_event_id<>p_revert_event_id then
      raise exception 'Lock request was already used for another action' using errcode='22023';
    end if;
    return prior.result;
  end if;
  -- Reserve the reversal ID in the canonical action namespace before taking
  -- the occurrence row lock. A pre-existing ID must never masquerade as undo.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||':'||p_revert_event_id::text,0));
  if exists(select 1 from public.occurrence_action_results where user_id=uid and client_event_id=p_revert_event_id)
    or exists(select 1 from public.events where user_id=uid and client_event_id=p_revert_event_id) then
    raise exception 'Reversal event id already used' using errcode='23505';
  end if;
  -- Lock the exact occurrence before inspecting the trigger or applying the
  -- canonical undo. Concurrent normal task toggles also lock this row.
  select task_id,status,completed_at into v_task,v_status,v_completed_at
  from public.task_occurrences where user_id=uid and id=p_occurrence_id for update;
  if not found then raise exception 'Occurrence not owned by caller' using errcode='P0002';end if;
  select action into v_action from public.occurrence_action_results
  where user_id=uid and client_event_id=p_trigger_event_id and occurrence_id=p_occurrence_id;
  if not found then raise exception 'Confirmed trigger action not found' using errcode='P0002';end if;
  select occurred_at into trigger_at from public.events
  where user_id=uid and client_event_id=p_trigger_event_id
    and type in ('task_completed','task_uncompleted');
  if not found then raise exception 'Confirmed trigger event not found' using errcode='P0002';end if;
  select e.client_event_id into latest_id from public.events e
    join public.occurrence_action_results a on a.user_id=e.user_id
      and a.client_event_id=e.client_event_id and a.occurrence_id=p_occurrence_id
      and ((a.action='complete' and e.type='task_completed') or (a.action='uncomplete' and e.type='task_uncompleted'))
    where e.user_id=uid and e.payload->>'occurrence_id'=p_occurrence_id::text
    order by e.occurred_at desc,e.received_at desc,e.id desc limit 1;
  select count(*)::int into flips from public.events e
    join public.occurrence_action_results a on a.user_id=e.user_id
      and a.client_event_id=e.client_event_id and a.occurrence_id=p_occurrence_id
      and ((a.action='complete' and e.type='task_completed') or (a.action='uncomplete' and e.type='task_uncompleted'))
    where e.user_id=uid and e.payload->>'occurrence_id'=p_occurrence_id::text
      and coalesce(e.payload->>'reason','')<>'flip_lock_revert'
      and e.occurred_at between trigger_at-interval '60 seconds' and trigger_at;
  select nags_enabled into enabled from public.profiles where user_id=uid;
  if trigger_at>v_now or trigger_at<v_now-interval '90 seconds' then
    result:=jsonb_build_object('outcome','expired','trigger_event_id',p_trigger_event_id,'task_id',v_task);
  elsif latest_id is distinct from p_trigger_event_id or
    (v_action='complete' and (v_status<>'done' or v_completed_at is distinct from trigger_at))
    or (v_action='uncomplete' and v_status<>'pending') or flips<3 or (not coalesce(enabled,false) and flips<6) then
    result:=jsonb_build_object('outcome','changed','trigger_event_id',p_trigger_event_id,'task_id',v_task);
  elsif exists(select 1 from public.task_locks where user_id=uid and task_id=v_task and locked_until>v_now) then
    select jsonb_build_object('outcome','locked','trigger_event_id',p_trigger_event_id,'task_id',v_task,
      'locked_until',locked_until,'reverted',false) into result from public.task_locks where user_id=uid and task_id=v_task;
  else
    if v_status='done' then
      perform public.uncomplete_occurrence(p_occurrence_id,p_revert_event_id);
      update public.events set payload=payload||jsonb_build_object('reason','flip_lock_revert','task_id',v_task)
        where user_id=uid and client_event_id=p_revert_event_id;
      reverted:=true;
    end if;
    locked:=public.apply_task_lock(v_task,120,'toggle_loop');
    result:=jsonb_build_object('outcome','locked','trigger_event_id',p_trigger_event_id,'task_id',v_task,
      'locked_until',locked->>'locked_until','reverted',reverted);
  end if;
  insert into public.toggle_lock_receipts(user_id,trigger_event_id,occurrence_id,revert_event_id,result)
    values(uid,p_trigger_event_id,p_occurrence_id,p_revert_event_id,result);
  return result;
end;
$$;
