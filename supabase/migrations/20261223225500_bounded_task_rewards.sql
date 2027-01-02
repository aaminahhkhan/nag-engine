-- Provisional game balancing, not a task-count limit. Existing earned history,
-- immutable action receipts and completed task status remain unchanged.
insert into public.config(key,value) values('task_daily_xp_budget','300'::jsonb)
on conflict(key) do nothing;

-- The owner calendar lock is already held by all canonical mutations.
-- A late checkmark must not silently rewrite a settled day, its promises or
-- its rewards. An exact prior receipt still returns through the canonical RPC.
create function lifequest_private.guard_closed_task_toggle(uid uuid, occurrence uuid, request uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.occurrence_action_results r where r.user_id=uid and r.client_event_id=request) then return;end if;
 if exists(select 1 from public.task_occurrences o join public.day_closures d
    on d.user_id=o.user_id and d.date=o.occurrence_date
    where o.user_id=uid and o.id=occurrence)
 then raise exception 'This day is already closed. Review it in Agenda; its saved history and rewards cannot be changed here.' using errcode='55000';end if;
end;$$;
revoke all on function lifequest_private.guard_closed_task_toggle(uuid,uuid,uuid) from public,anon,authenticated,service_role;

create or replace function public.complete_occurrence(p_occurrence_id uuid,p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 perform lifequest_private.lock_calendar(uid);
 if exists(select 1 from public.task_carry_forward_receipts
  where user_id=uid and source_occurrence_id=p_occurrence_id)
  and not exists(select 1 from public.occurrence_action_results
   where user_id=uid and client_event_id=p_client_event_id and occurrence_id=p_occurrence_id and action='complete')
 then raise exception 'This older task was already brought forward; complete its successor instead.' using errcode='55000';end if;
 perform lifequest_private.guard_closed_task_toggle(uid,p_occurrence_id,p_client_event_id);
 return lifequest_private._calendar_base_complete_occurrence(p_occurrence_id,p_client_event_id);
end;$$;
revoke all on function public.complete_occurrence(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.complete_occurrence(uuid,uuid) to authenticated;


create or replace function public.uncomplete_occurrence(p_occurrence_id uuid,p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 perform lifequest_private.lock_calendar(uid);
 perform lifequest_private.guard_closed_task_toggle(uid,p_occurrence_id,p_client_event_id);
 return lifequest_private._calendar_base_uncomplete_occurrence(p_occurrence_id,p_client_event_id);
end;$$;
revoke all on function public.uncomplete_occurrence(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.uncomplete_occurrence(uuid,uuid) to authenticated;

create or replace function lifequest_private._calendar_base_complete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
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
  v_daily_budget integer;
  v_occurrence_day_xp bigint;
  v_completion_day_xp bigint;
  v_uncapped_xp integer;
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
  -- Check both the planned date and the date on which credit was earned.
  -- An unsettled past-day edit is legitimate, but cannot bypass today's budget.
  -- Archived done occurrences still count. Undo restores only the credit it
  -- actually reversed; a zero-reward completion remains an ordinary done task.
  select (value #>> '{}')::integer into v_daily_budget
    from public.config where key='task_daily_xp_budget';
  if v_daily_budget is null or v_daily_budget < 0 then
    raise exception 'Task reward budget is missing or invalid' using errcode='22023';
  end if;
  select coalesce(sum(o.xp_awarded) filter(where o.occurrence_date=v_occurrence_date),0),
    coalesce(sum(o.xp_awarded) filter(where o.completed_at >= v_today::timestamp at time zone v_timezone
      and o.completed_at < (v_today+1)::timestamp at time zone v_timezone),0)
  into v_occurrence_day_xp,v_completion_day_xp
  from public.task_occurrences o where o.user_id=v_user_id and o.status='done'
    and (o.occurrence_date=v_occurrence_date or
      (o.completed_at >= v_today::timestamp at time zone v_timezone and
       o.completed_at < (v_today+1)::timestamp at time zone v_timezone));
  v_uncapped_xp:=v_xp_awarded;
  v_xp_awarded:=least(v_xp_awarded,greatest(0,v_daily_budget-greatest(v_occurrence_day_xp,v_completion_day_xp)))::integer;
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
    'daily_reward_limited', v_xp_awarded<v_uncapped_xp,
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


revoke all on function lifequest_private._calendar_base_complete_occurrence(uuid,uuid) from public,anon,authenticated,service_role;

-- A new one-off cannot be inserted into a settled day's historical task list.
-- Existing reviewed import retries return before reaching this creation path.
alter function lifequest_private._calendar_base_create_task(text,text,smallint,boolean,time,integer,jsonb,date) rename to _reward_base_create_task;
create function lifequest_private._calendar_base_create_task(p_title text,p_kind text,p_effort smallint,p_important boolean,p_schedule_time time,p_duration_min integer,p_recurrence jsonb,p_occurrence_date date)
returns table(task_id uuid,occurrence_id uuid) language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 perform lifequest_private.lock_calendar(uid);
 if p_kind='one_off' and exists(select 1 from public.day_closures where user_id=uid and date=p_occurrence_date)
 then raise exception 'This day is already closed. Choose an open day for the new task.' using errcode='55000';end if;
 return query select * from lifequest_private._reward_base_create_task(p_title,p_kind,p_effort,p_important,p_schedule_time,p_duration_min,p_recurrence,p_occurrence_date);
end;$$;
revoke all on function lifequest_private._calendar_base_create_task(text,text,smallint,boolean,time,integer,jsonb,date) from public,anon,authenticated,service_role;
revoke all on function lifequest_private._reward_base_create_task(text,text,smallint,boolean,time,integer,jsonb,date) from public,anon,authenticated,service_role;

-- Archiving an active task still removes open pending records, but cannot
-- erase a previously closed day's pending history. Done records are retained
-- as before (and therefore still count against the reward budget).
create or replace function lifequest_private._calendar_base_delete_task(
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
    and occurrences.status = 'pending'
    and not exists(select 1 from public.day_closures d where d.user_id=occurrences.user_id and d.date=occurrences.occurrence_date);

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


revoke all on function lifequest_private._calendar_base_delete_task(uuid,uuid) from public,anon,authenticated,service_role;
