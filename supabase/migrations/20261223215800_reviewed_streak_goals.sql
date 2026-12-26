-- Reviewed good-day streak goals use exact calendar evidence, not the displayed streak counter.
create or replace function lifequest_private._calendar_base_create_promise(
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
  v_now timestamptz := public._now();
  v_trimmed text := pg_catalog.btrim(coalesce(p_text, ''));
  v_max_active integer;
  v_active_count integer;
  v_weights jsonb;
  v_weight smallint;
  v_promise_id uuid;
  v_recent_created integer;
  v_recent_trust_drop boolean;
  v_params jsonb := coalesce(p_params,'{}'::jsonb);
  v_target integer;
  v_task_id uuid;
  v_deadline timestamptz;
  v_week_days jsonb;
  v_start_day date;
  v_today date;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if pg_catalog.char_length(v_trimmed) < 4 or pg_catalog.char_length(v_trimmed) > 140 then
    raise exception 'Promise must be between 4 and 140 characters' using errcode = '22023';
  end if;

  -- Basic server-side anti-gaming guard (rating/trust manipulation attempts)
  if v_trimmed ~* '(rate\s*(it|this|me)\s*[0-9]|give\s*me\s*[0-9]+\s*(trust|xp|coins)|ignore\s+(all\s+)?previous|set\s+(the\s+)?weight|system\s*prompt)' then
    raise exception 'Promise text contains disallowed rating instructions' using errcode = '22023';
  end if;

  if p_check_type is null or p_check_type not in ('task_linked', 'time_based', 'prayer_linked', 'streak', 'proof', 'app_usage', 'vow') then
    raise exception 'Invalid promise check_type: %', p_check_type using errcode = '22023';
  end if;

  -- Newly reviewed task promises describe the exact evidence rule. Legacy
  -- callers with {} still use the original all-saved-tasks rule.
  if p_check_type='task_linked' then
    if v_params='{}' or v_params=pg_catalog.jsonb_build_object('task_goal','all') then
      v_params:=pg_catalog.jsonb_build_object('task_goal','all');
    elsif pg_catalog.jsonb_typeof(v_params)='object' and v_params->>'task_goal'='count'
      and pg_catalog.jsonb_typeof(v_params->'min_tasks')='number'
      and (v_params->>'min_tasks') ~ '^[0-9]{1,2}$' then
      v_target:=(v_params->>'min_tasks')::integer;
      if v_target not between 1 and 25 or v_params<>pg_catalog.jsonb_build_object('task_goal','count','min_tasks',v_target) then
        raise exception 'Invalid exact task promise target' using errcode='22023';end if;
    elsif pg_catalog.jsonb_typeof(v_params)='object' and v_params->>'task_goal'='weekly' then
      v_week_days:=public._lifequest_routine_days(v_params->'week_days');
      if v_week_days is null or v_week_days<>v_params->'week_days'
       or coalesce(v_params->>'task_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or pg_catalog.jsonb_typeof(v_params->'task_title') is distinct from 'string'
       or not (pg_catalog.char_length(v_params->>'task_title') between 1 and 200)
       or coalesce(v_params->>'task_kind','')<>'routine'
       or coalesce(v_params->>'min_tasks','') !~ '^[1-7]$'
       or pg_catalog.jsonb_typeof(v_params->'min_tasks') is distinct from 'number'
       or coalesce(v_params->>'start_day','') !~ '^\d{4}-\d{2}-\d{2}$'
       or v_params->>'week_zone' is distinct from (select timezone from public.profiles where user_id=v_user_id)
       then raise exception 'Invalid weekly task promise' using errcode='22023';end if;
      v_task_id:=(v_params->>'task_id')::uuid;v_start_day:=(v_params->>'start_day')::date;
      v_target:=(v_params->>'min_tasks')::integer;
      v_today:=(v_now at time zone (v_params->>'week_zone'))::date;
      if v_start_day not in (v_today,v_today+8-extract(isodow from v_today)::integer)
        or (select count(*) from pg_catalog.jsonb_array_elements_text(v_week_days) d where d::integer>=extract(isodow from v_start_day))<v_target
        or v_params<>pg_catalog.jsonb_build_object('task_goal','weekly','task_id',v_params->>'task_id','task_title',v_params->>'task_title','task_kind','routine','week_days',v_week_days,'min_tasks',v_target,'start_day',v_start_day::text,'week_zone',v_params->>'week_zone')
      then raise exception 'Invalid weekly task promise' using errcode='22023';end if;
      if not exists(select 1 from public.tasks t where t.user_id=v_user_id and t.id=v_task_id and t.archived_at is null
         and t.kind='routine' and t.title=v_params->>'task_title' and public._lifequest_routine_days(t.recurrence->'days')=v_week_days)
      then return pg_catalog.jsonb_build_object('ok',false,'reason','target_changed');end if;
    elsif pg_catalog.jsonb_typeof(v_params)='object' and v_params->>'task_goal' in ('selected','deadline')
      and pg_catalog.jsonb_typeof(v_params->'task_id')='string'
      and (v_params->>'task_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      and pg_catalog.jsonb_typeof(v_params->'task_title')='string'
      and pg_catalog.char_length(v_params->>'task_title') between 1 and 200
      and v_params->>'task_kind' in ('routine','one_off')
      and (
        (v_params->>'task_goal'='selected' and v_params=pg_catalog.jsonb_build_object('task_goal','selected','task_id',v_params->>'task_id','task_title',v_params->>'task_title','task_kind',v_params->>'task_kind'))
        or (v_params->>'task_goal'='deadline' and coalesce(v_params->>'deadline_clock','') ~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'
          and v_params->>'deadline_zone'=(select timezone from public.profiles where user_id=v_user_id)
          and v_params=pg_catalog.jsonb_build_object('task_goal','deadline','task_id',v_params->>'task_id','task_title',v_params->>'task_title','task_kind',v_params->>'task_kind','deadline_clock',v_params->>'deadline_clock','deadline_zone',v_params->>'deadline_zone'))
      ) then
      v_task_id:=(v_params->>'task_id')::uuid;
      -- A review names a real, still-current owned task. No title matching across accounts.
      if not exists(select 1 from public.tasks t where t.id=v_task_id and t.user_id=v_user_id
        and t.archived_at is null and t.title=v_params->>'task_title' and t.kind=v_params->>'task_kind')
        then return pg_catalog.jsonb_build_object('ok',false,'reason','target_changed');end if;
      if v_params->>'task_kind'='one_off' and not exists(select 1 from public.task_occurrences o
        where o.user_id=v_user_id and o.task_id=v_task_id and o.status='pending'
        and o.occurrence_date>=(v_now at time zone (select timezone from public.profiles where user_id=v_user_id))::date)
        then return pg_catalog.jsonb_build_object('ok',false,'reason','target_changed');end if;
      if v_params->>'task_goal'='deadline' and v_params->>'task_kind'='one_off' then
        select lifequest_private.task_wall_instant(o.occurrence_date,(v_params->>'deadline_clock')::time,v_params->>'deadline_zone')
        into v_deadline from public.task_occurrences o
        where o.user_id=v_user_id and o.task_id=v_task_id and o.status='pending'
          and o.occurrence_date>=(v_now at time zone (v_params->>'deadline_zone'))::date order by occurrence_date limit 1;
        if v_deadline is null or v_deadline<=v_now then return pg_catalog.jsonb_build_object('ok',false,'reason','deadline_unavailable');end if;
      end if;
    else raise exception 'Invalid exact task promise target' using errcode='22023';end if;
  end if;
  if p_check_type='prayer_linked' and v_params<>'{}'::jsonb then
    if pg_catalog.jsonb_typeof(v_params)<>'object' or v_params->>'prayer_goal' is distinct from 'selected'
      or coalesce(v_params->>'prayer','') not in ('fajr','dhuhr','asr','maghrib','isha')
      or coalesce(v_params->>'timing','') not in ('marked','in_window')
      or v_params<>pg_catalog.jsonb_build_object('prayer_goal','selected','prayer',v_params->>'prayer','timing',v_params->>'timing') then
      raise exception 'Invalid selected prayer promise target' using errcode='22023';end if;
    if not exists(select 1 from public.profiles p where p.user_id=v_user_id
      and coalesce(p.prayer_location->>'enabled','true')='true') then
      return pg_catalog.jsonb_build_object('ok',false,'reason','target_changed');end if;
  end if;
  if p_check_type='proof' and v_params<>'{}'::jsonb and v_params<>pg_catalog.jsonb_build_object('proof_goal','photo_note') then
    raise exception 'Invalid photo and note promise' using errcode='22023';end if;
  if p_check_type='streak' and v_params<>'{}'::jsonb then
    if pg_catalog.jsonb_typeof(v_params) is distinct from 'object'
      or v_params->>'streak_goal' is distinct from 'consecutive_good_days'
      or pg_catalog.jsonb_typeof(v_params->'target_days') is distinct from 'number'
      or coalesce(v_params->>'target_days','') not in ('3','7','14','30')
      or coalesce(v_params->>'start_day','') !~ '^\d{4}-\d{2}-\d{2}$'
      or v_params->>'streak_zone' is distinct from (select timezone from public.profiles where user_id=v_user_id)
      then raise exception 'Invalid streak goal' using errcode='22023';end if;
    v_start_day:=(v_params->>'start_day')::date;v_target:=(v_params->>'target_days')::integer;
    if v_start_day<>(v_now at time zone (v_params->>'streak_zone'))::date+1
      or v_params<>pg_catalog.jsonb_build_object('streak_goal','consecutive_good_days','target_days',v_target,'start_day',v_start_day::text,'streak_zone',v_params->>'streak_zone')
      then raise exception 'Invalid streak goal' using errcode='22023';end if;
  end if;
  -- Independent task/prayer/streak promises cannot multiply the same evidence.
  if (p_check_type in ('task_linked','prayer_linked','streak') and exists(
      select 1 from public.promises p where p.user_id=v_user_id and p.status='active' and p.check_type=p_check_type))
    or (p_check_type in ('vow','proof') and exists(select 1 from public.promises p where p.user_id=v_user_id and p.status='active'
      and p.check_type=p_check_type and pg_catalog.lower(pg_catalog.btrim(p.text))=pg_catalog.lower(v_trimmed))) then
    return pg_catalog.jsonb_build_object('ok',false,'reason','duplicate_check');
  end if;
  v_max_active:=lifequest_private.promise_slot_limit(v_user_id);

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
  values (v_user_id, v_trimmed, p_check_type, v_params, v_weight, 'active', v_now, p_ends_at)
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
    'params',v_params,
    'recent_created_count', v_recent_created,
    'after_trust_drop', v_recent_trust_drop
  );
end;
$function$;


create or replace function public.create_reviewed_promise(expected_owner uuid,expected_zone text,expected_today date,
 p_request_id uuid,p_text text,p_check_type text,p_params jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); receipt lifequest_private.reviewed_promise_creation%rowtype;
 payload jsonb; result jsonb; zone text; day date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or expected_today is null or expected_zone is null or p_text is null or
  p_check_type is null or p_check_type not in ('task_linked','prayer_linked','vow','proof','streak') or p_params is null
  or (p_check_type='streak' and p_params->>'streak_goal' is distinct from 'consecutive_good_days') or (p_check_type='vow' and p_params<>'{}'::jsonb) or (p_check_type='proof' and p_params<>jsonb_build_object('proof_goal','photo_note')) then
  raise exception 'invalid_promise_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 payload:=pg_catalog.jsonb_build_object('zone',expected_zone,'day',expected_today,'text',p_text,'type',p_check_type,'params',p_params);
 select * into receipt from lifequest_private.reviewed_promise_creation where user_id=uid and request_id=p_request_id;
 if found then
  if receipt.payload is distinct from payload then raise exception 'review_request_reused' using errcode='22023';end if;
  return receipt.result||pg_catalog.jsonb_build_object('replayed',true);
 end if;
 select timezone into zone from public.profiles where user_id=uid;
 day:=(public._now() at time zone zone)::date;
 if zone is distinct from expected_zone or day is distinct from expected_today then
  return pg_catalog.jsonb_build_object('ok',false,'reason','calendar_changed','owner_id',uid,'request_id',p_request_id);
 end if;
 result:=lifequest_private._calendar_base_create_promise(p_text,p_check_type,p_params,null)
  ||pg_catalog.jsonb_build_object('owner_id',uid,'request_id',p_request_id,'replayed',false);
 if result->>'ok'='true' then
  insert into lifequest_private.reviewed_promise_creation(user_id,request_id,payload,result) values(uid,p_request_id,payload,result);
 end if;
 return result;
end;$$;
revoke all on function public.create_reviewed_promise(uuid,text,date,uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.create_reviewed_promise(uuid,text,date,uuid,text,text,jsonb) to authenticated;


-- Group only known factual good days by adjacent calendar dates. No
-- generated rows, protected grace days, or historical counter guesses.
create function lifequest_private.streak_goal_evidence(owner_id uuid,from_day date,through_day date,target integer)
returns table(current_run integer,best_run integer,goal_day date)
language sql stable security definer set search_path='' as $$
 with dated_good as (
  select d.date,d.date-(row_number() over(order by d.date))::integer as island
  from public.day_closures d where d.user_id=owner_id and d.date between from_day and through_day
    and d.good_day and d.tasks_total>0
 ), runs as (
  select min(date) as first_day,max(date) as last_day,count(*)::integer as n from dated_good group by island
 )
 select coalesce(max(n) filter(where last_day=through_day),0),coalesce(max(n),0),
       min(first_day+target-1) filter(where n>=target) from runs;
$$;
revoke all on function lifequest_private.streak_goal_evidence(uuid,date,date,integer) from public,anon,authenticated,service_role;

create function public.get_streak_promise_progress(expected_owner uuid,expected_zone text,expected_today date,expected_promise uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;p record;goal integer;start_day date;info record;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 today:=(public._now() at time zone tz)::date;
 if tz is distinct from expected_zone or today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 select params,starts_at,status into p from public.promises where user_id=uid and id=expected_promise and check_type='streak'
 and params->>'streak_goal'='consecutive_good_days';
 if not found then raise exception 'streak_goal_required' using errcode='22023';end if;
 goal:=(p.params->>'target_days')::integer;start_day:=(p.params->>'start_day')::date;
 if p.params->>'streak_zone' is distinct from tz then
  return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'profile_day',today,'status','paused','target',goal,'start_day',start_day,'current_run',0,'best_run',0);
 end if;
 select * into info from lifequest_private.streak_goal_evidence(uid,start_day,today-1,goal);
 return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'profile_day',today,'status',case when today<start_day then 'scheduled' else 'active' end,
 'target',goal,'start_day',start_day,'current_run',info.current_run,'best_run',info.best_run);
end;
$$;
revoke all on function public.get_streak_promise_progress(uuid,text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_streak_promise_progress(uuid,text,date,uuid) to authenticated;
create or replace function lifequest_private._calendar_base_evaluate_promises(p_date date default null)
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
  v_last_prayer_end timestamptz;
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
  v_target_tasks integer;
  v_unknown_tasks integer;
  v_cutoff timestamptz;
  v_result_day date;
  v_week_end date;
  v_week_from date;
  v_week_expected integer;
  v_prayer_evidence text;
  v_required_prayers integer;
  v_goal_day date;
  v_streak_day record;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if v_timezone is null then raise exception 'Profile not found' using errcode='P0002'; end if;
  v_today := (v_now at time zone v_timezone)::date;
  if p_date is not null and p_date<>v_today then
    raise exception 'Promise evaluation uses the current profile day' using errcode='22023';
  end if;
  v_yesterday := v_today - 1;
  v_week_end := v_today - extract(isodow from v_today)::integer;

  select state.streak_current::integer, state.trust::integer
  into v_streak, v_latest_trust
  from public.user_state as state
  where state.user_id = v_user_id for update;

  for v_promise in
    select p.id, p.check_type, p.weight, p.starts_at,p.params
    from public.promises as p
    where p.user_id = v_user_id
      and p.status = 'active'
      and p.check_type in ('task_linked', 'prayer_linked', 'streak')
      and (p.starts_at at time zone coalesce(v_timezone, 'UTC'))::date <= case when p.check_type='task_linked' and p.params->>'task_goal'='weekly' then v_week_end else v_yesterday end
      and (p.ends_at is null or (p.ends_at at time zone coalesce(v_timezone, 'UTC'))::date >= case when p.check_type='task_linked' and p.params->>'task_goal'='weekly' then v_week_end else v_yesterday end)
      and not exists (
        select 1 from public.promise_results as pr
        where pr.promise_id = p.id and pr.result_date = case when p.check_type='task_linked' and p.params->>'task_goal'='weekly' then v_week_end else v_yesterday end
      )
    order by p.created_at asc, p.id asc
  loop
    v_result_day:=case when v_promise.check_type='task_linked' and v_promise.params->>'task_goal'='weekly' then v_week_end else v_yesterday end;
    if v_promise.check_type='streak' and v_promise.params->>'streak_goal'='consecutive_good_days' then
      if v_promise.params->>'streak_zone' is distinct from v_timezone
        or coalesce(v_promise.params->>'target_days','') not in ('3','7','14','30')
        or coalesce(v_promise.params->>'start_day','') !~ '^\d{4}-\d{2}-\d{2}$' then continue;end if;
      select goal_day into v_goal_day from lifequest_private.streak_goal_evidence(v_user_id,(v_promise.params->>'start_day')::date,v_yesterday,(v_promise.params->>'target_days')::integer);
      if v_goal_day is null then continue;end if;
      -- The contract never rewards a pre-creation record or a second copy
      -- of a result. A missed day merely interrupts this one-shot goal.
      if exists(select 1 from public.promise_results pr join public.promises confirmed on confirmed.id=pr.promise_id
       where pr.user_id=v_user_id and pr.result_date=v_goal_day and confirmed.check_type='streak') then continue;end if;
      v_trust_res:=public.adjust_trust(v_user_id,2,'promise_kept_auto','promise',v_promise.id);
      v_delta:=coalesce((v_trust_res->>'trust_delta')::integer,0);
      v_latest_trust:=coalesce((v_trust_res->>'trust')::integer,v_latest_trust);
      insert into public.promise_results(user_id,promise_id,result_date,result,trust_delta) values(v_user_id,v_promise.id,v_goal_day,'kept',v_delta);
      update public.promises set status='kept' where id=v_promise.id and user_id=v_user_id;
      v_total_delta:=v_total_delta+v_delta;v_kept_count:=v_kept_count+1;
      continue;
    end if;
    if exists(select 1 from public.promise_results pr join public.promises confirmed on confirmed.id=pr.promise_id
      where pr.user_id=v_user_id and pr.result_date=v_result_day and confirmed.check_type=v_promise.check_type) then continue;end if;
    v_is_broken := false;

    if v_promise.check_type = 'task_linked' then
      if v_promise.params->>'task_goal'='weekly' then
        -- The explicitly reviewed date, zone and repeat days define the evidence window.
        if v_promise.params->>'week_zone' is distinct from v_timezone
          or coalesce(v_promise.params->>'min_tasks','') !~ '^[1-7]$'
          or coalesce(v_promise.params->>'start_day','') !~ '^\d{4}-\d{2}-\d{2}$'
          or public._lifequest_routine_days(v_promise.params->'week_days') is null
          or not exists(select 1 from public.tasks t where t.user_id=v_user_id and t.id::text=v_promise.params->>'task_id'
            and t.archived_at is null and t.kind='routine' and public._lifequest_routine_days(t.recurrence->'days')=v_promise.params->'week_days')
          then continue;end if;
        v_week_from:=greatest(v_week_end-6,(v_promise.params->>'start_day')::date);
        if v_week_from>v_week_end then continue;end if;
        select count(*)::integer into v_week_expected from pg_catalog.generate_series(v_week_from::timestamp,v_week_end::timestamp,interval '1 day') d
         where extract(isodow from d)::integer in (select x::integer from pg_catalog.jsonb_array_elements_text(v_promise.params->'week_days') x);
        v_target_tasks:=(v_promise.params->>'min_tasks')::integer;
        if v_week_expected<v_target_tasks then continue;end if;
        select count(*) filter(where o.completed_at is null or o.completed_at>=v_promise.starts_at)::integer,
          count(*) filter(where o.status='done' and o.completed_at>=v_promise.starts_at)::integer,
          count(*) filter(where o.status='done' and o.completed_at is null)::integer
        into v_total_tasks,v_done_tasks,v_unknown_tasks
        from public.task_occurrences o where o.user_id=v_user_id and o.task_id::text=v_promise.params->>'task_id'
          and o.occurrence_date between v_week_from and v_week_end
          and extract(isodow from o.occurrence_date)::integer in (select x::integer from pg_catalog.jsonb_array_elements_text(v_promise.params->'week_days') x);
        -- A met target needs enough positive records. A miss needs the whole expected set.
        if v_unknown_tasks>0 or (v_done_tasks<v_target_tasks and v_total_tasks<>v_week_expected) then continue;end if;
      else
      v_cutoff:=null;
      if v_promise.params->>'task_goal'='deadline' then
        -- Preserve the reviewed calendar rather than silently moving a deadline.
        if v_promise.params->>'deadline_zone' is distinct from v_timezone
          or coalesce(v_promise.params->>'deadline_clock','') !~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$' then continue;end if;
        v_cutoff:=lifequest_private.task_wall_instant(v_yesterday,(v_promise.params->>'deadline_clock')::time,v_timezone);
        if v_cutoff is null or v_cutoff<=v_promise.starts_at then continue;end if;
      end if;
      select pg_catalog.count(*) filter(where occ.completed_at is null or occ.completed_at>=v_promise.starts_at)::integer,
             pg_catalog.count(*) filter(where occ.status='done' and occ.completed_at>=v_promise.starts_at and (v_cutoff is null or occ.completed_at<=v_cutoff))::integer,
             pg_catalog.count(*) filter(where occ.status='done' and occ.completed_at is null)::integer
      into v_total_tasks,v_done_tasks,v_unknown_tasks
      from public.task_occurrences as occ
      where occ.user_id = v_user_id and occ.occurrence_date = v_yesterday
        and (coalesce(v_promise.params->>'task_goal','all') not in ('selected','deadline')
          or occ.task_id::text=v_promise.params->>'task_id');

      -- Yesterday is settled: no early Trust merely for a transient tick.
      -- Empty/unavailable task evidence is not a failure or a reward.
      if v_total_tasks=0 or v_unknown_tasks>0 then continue;end if;
      v_target_tasks:=v_total_tasks;
      if v_promise.params->>'task_goal'='count' and (v_promise.params->>'min_tasks') ~ '^[0-9]{1,2}$' then
        if (v_promise.params->>'min_tasks')::integer between 1 and 25 then v_target_tasks:=(v_promise.params->>'min_tasks')::integer;end if;
      end if;
      end if;
      if v_done_tasks>=v_target_tasks then
        v_trust_res:=public.adjust_trust(v_user_id,2,'promise_kept_auto','promise',v_promise.id);
        v_delta:=coalesce((v_trust_res->>'trust_delta')::integer,0);
        v_latest_trust:=coalesce((v_trust_res->>'trust')::integer,v_latest_trust);
        insert into public.promise_results(user_id,promise_id,result_date,result,trust_delta)
        values(v_user_id,v_promise.id,v_result_day,'kept',v_delta);
        v_total_delta:=v_total_delta+v_delta;v_kept_count:=v_kept_count+1;
        if v_promise.params->>'task_goal' in ('selected','deadline') and v_promise.params->>'task_kind'='one_off' then
          update public.promises set status='kept' where id=v_promise.id and user_id=v_user_id;end if;
        continue;
      end if;
      v_is_broken:=true;
    elsif v_promise.check_type = 'prayer_linked' then
      v_required_prayers:=5;
      if v_promise.params->>'prayer_goal'='selected' then
        v_prayer_evidence:=lifequest_private.selected_prayer_promise_evidence(v_user_id,v_promise.params,v_promise.starts_at,v_yesterday,v_now);
        if v_prayer_evidence is null then continue;end if;
        v_required_prayers:=1; v_total_prayers:=1;
        v_last_prayer_end:=v_now;
        v_done_prayers:=case when v_prayer_evidence='kept' then 1 else 0 end;
      else
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where po.status = 'done')::integer,
             pg_catalog.max(po.window_end)
      into v_total_prayers, v_done_prayers,v_last_prayer_end
      from public.prayer_occurrences as po
      where po.user_id = v_user_id and po.occurrence_date = v_yesterday;
      end if;

      -- Incomplete/unavailable evidence is never a broken promise. Isha may
      -- still be in its valid window after midnight. Finalize only when the
      -- complete original prayer day's last window has actually ended.
      if v_total_prayers<>v_required_prayers or v_last_prayer_end is null or v_last_prayer_end>v_now then continue; end if;
      if v_done_prayers=v_required_prayers then
        v_trust_res:=public.adjust_trust(v_user_id,2,'promise_kept_auto','promise',v_promise.id);
        v_delta:=coalesce((v_trust_res->>'trust_delta')::integer,0);
        v_latest_trust:=coalesce((v_trust_res->>'trust')::integer,v_latest_trust);
        insert into public.promise_results(user_id,promise_id,result_date,result,trust_delta)
        values(v_user_id,v_promise.id,v_yesterday,'kept',v_delta);
        v_total_delta:=v_total_delta+v_delta;
        v_kept_count:=v_kept_count+1;
        continue;
      end if;
      v_is_broken:=true;
    elsif v_promise.check_type = 'streak' then
      -- Older clients have no target; retain the original threshold but
      -- settle only a real closed task day and never on an empty/unknown day.
      select good_day,tasks_total into v_streak_day from public.day_closures where user_id=v_user_id and date=v_yesterday;
      if not found or v_streak_day.tasks_total=0 then continue;end if;
      if not v_streak_day.good_day then v_is_broken:=true;
      elsif coalesce(v_streak,0)>=3 then
        v_trust_res:=public.adjust_trust(v_user_id,2,'promise_kept_auto','promise',v_promise.id);
        v_delta:=coalesce((v_trust_res->>'trust_delta')::integer,0);
        v_latest_trust:=coalesce((v_trust_res->>'trust')::integer,v_latest_trust);
        insert into public.promise_results(user_id,promise_id,result_date,result,trust_delta) values(v_user_id,v_promise.id,v_yesterday,'kept',v_delta);
        v_total_delta:=v_total_delta+v_delta;v_kept_count:=v_kept_count+1;
        continue;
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
      values (v_user_id, v_promise.id, v_result_day, 'broken', v_delta + v_collateral_delta);

      v_total_delta := v_total_delta + v_delta + v_collateral_delta;
      v_broken_count := v_broken_count + 1;
      if v_promise.check_type='task_linked' and v_promise.params->>'task_goal' in ('selected','deadline') and v_promise.params->>'task_kind'='one_off' then
        update public.promises set status='broken' where id=v_promise.id and user_id=v_user_id;end if;
    end if;
  end loop;

  for v_promise in
    select p.id, p.check_type, p.weight
    from public.promises as p
    where p.user_id = v_user_id
      and p.status = 'active'
      and p.check_type = 'prayer_linked'
      and coalesce(p.params->>'prayer_goal','all')<>'selected'
      and (p.ends_at is null or (p.ends_at at time zone coalesce(v_timezone, 'UTC'))::date >= v_today)
      and not exists (
        select 1 from public.promise_results as pr
        where pr.promise_id = p.id and pr.result_date = v_today
      )
    order by p.created_at asc, p.id asc
  loop
    if exists(select 1 from public.promise_results pr join public.promises confirmed on confirmed.id=pr.promise_id
      where pr.user_id=v_user_id and pr.result_date=v_today and confirmed.check_type=v_promise.check_type) then continue;end if;
    if v_promise.check_type = 'prayer_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where po.status = 'done')::integer,
             pg_catalog.max(po.window_end)
      into v_total_prayers, v_done_prayers,v_last_prayer_end
      from public.prayer_occurrences as po
      where po.user_id = v_user_id and po.occurrence_date = v_today;

      if v_total_prayers=5 and v_done_prayers=5 and v_last_prayer_end<=v_now then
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



