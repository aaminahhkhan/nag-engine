-- Reviewed task targets and durable promise capacity. Existing receipts are
-- immutable; task-linked Trust is settled only after the profile day ends.
create function lifequest_private.promise_slot_limit(uid uuid)
returns integer language sql stable set search_path='' as $$
 select coalesce((select (value #>> '{}')::integer from public.config where key='max_active_promises'),5)
 + case when coalesce((select title_level_reached from public.user_state where user_id=uid),1)>=20 then 3
        when coalesce((select title_level_reached from public.user_state where user_id=uid),1)>=10 then 2
        when coalesce((select title_level_reached from public.user_state where user_id=uid),1)>=5 then 1 else 0 end;
$$;
revoke all on function lifequest_private.promise_slot_limit(uuid) from public,anon,authenticated,service_role;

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
    else raise exception 'Invalid exact task promise target' using errcode='22023';end if;
  end if;
  -- Independent task/prayer/streak promises cannot multiply the same evidence.
  if (p_check_type in ('task_linked','prayer_linked','streak') and exists(
      select 1 from public.promises p where p.user_id=v_user_id and p.status='active' and p.check_type=p_check_type))
    or (p_check_type='vow' and exists(select 1 from public.promises p where p.user_id=v_user_id and p.status='active'
      and p.check_type='vow' and pg_catalog.lower(pg_catalog.btrim(p.text))=pg_catalog.lower(v_trimmed))) then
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
      and (p.starts_at at time zone coalesce(v_timezone, 'UTC'))::date <= v_yesterday
      and (p.ends_at is null or (p.ends_at at time zone coalesce(v_timezone, 'UTC'))::date >= v_yesterday)
      and not exists (
        select 1 from public.promise_results as pr
        where pr.promise_id = p.id and pr.result_date = v_yesterday
      )
    order by p.created_at asc, p.id asc
  loop
    if exists(select 1 from public.promise_results pr join public.promises confirmed on confirmed.id=pr.promise_id
      where pr.user_id=v_user_id and pr.result_date=v_yesterday and confirmed.check_type=v_promise.check_type) then continue;end if;
    v_is_broken := false;

    if v_promise.check_type = 'task_linked' then
      select pg_catalog.count(*) filter(where occ.completed_at is null or occ.completed_at>=v_promise.starts_at)::integer,
             pg_catalog.count(*) filter(where occ.status='done' and occ.completed_at>=v_promise.starts_at)::integer,
             pg_catalog.count(*) filter(where occ.status='done' and occ.completed_at is null)::integer
      into v_total_tasks,v_done_tasks,v_unknown_tasks
      from public.task_occurrences as occ
      where occ.user_id = v_user_id and occ.occurrence_date = v_yesterday;

      -- Yesterday is settled: no early Trust merely for a transient tick.
      -- Empty/unavailable task evidence is not a failure or a reward.
      if v_total_tasks=0 or v_unknown_tasks>0 then continue;end if;
      v_target_tasks:=v_total_tasks;
      if v_promise.params->>'task_goal'='count' and (v_promise.params->>'min_tasks') ~ '^[0-9]{1,2}$' then
        if (v_promise.params->>'min_tasks')::integer between 1 and 25 then v_target_tasks:=(v_promise.params->>'min_tasks')::integer;end if;
      end if;
      if v_done_tasks>=v_target_tasks then
        v_trust_res:=public.adjust_trust(v_user_id,2,'promise_kept_auto','promise',v_promise.id);
        v_delta:=coalesce((v_trust_res->>'trust_delta')::integer,0);
        v_latest_trust:=coalesce((v_trust_res->>'trust')::integer,v_latest_trust);
        insert into public.promise_results(user_id,promise_id,result_date,result,trust_delta)
        values(v_user_id,v_promise.id,v_yesterday,'kept',v_delta);
        v_total_delta:=v_total_delta+v_delta;v_kept_count:=v_kept_count+1;
        continue;
      end if;
      v_is_broken:=true;
    elsif v_promise.check_type = 'prayer_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where po.status = 'done')::integer,
             pg_catalog.max(po.window_end)
      into v_total_prayers, v_done_prayers,v_last_prayer_end
      from public.prayer_occurrences as po
      where po.user_id = v_user_id and po.occurrence_date = v_yesterday;

      -- Incomplete/unavailable evidence is never a broken promise. Isha may
      -- still be in its valid window after midnight. Finalize only when the
      -- complete original prayer day's last window has actually ended.
      if v_total_prayers<>5 or v_last_prayer_end is null or v_last_prayer_end>v_now then continue; end if;
      if v_done_prayers=5 then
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
      and p.check_type in ('prayer_linked', 'streak')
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


-- Keep a private exact receipt even if the promise is later ended. The
-- explicit review can be recovered after midnight but never written late.
create table lifequest_private.reviewed_promise_creation (
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 payload jsonb not null,
 result jsonb not null,
 primary key(user_id,request_id)
);
alter table lifequest_private.reviewed_promise_creation enable row level security;
revoke all on lifequest_private.reviewed_promise_creation from public,anon,authenticated,service_role;
create function public.create_reviewed_promise(expected_owner uuid,expected_zone text,expected_today date,
 p_request_id uuid,p_text text,p_check_type text,p_params jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); receipt lifequest_private.reviewed_promise_creation%rowtype;
 payload jsonb; result jsonb; zone text; day date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or expected_today is null or expected_zone is null or p_text is null or
  p_check_type is null or p_check_type not in ('task_linked','prayer_linked','vow') or p_params is null
  or (p_check_type in ('prayer_linked','vow') and p_params<>'{}'::jsonb) then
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
create function public.get_lifequest_promise_capacity(expected_owner uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); reached integer;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select title_level_reached into reached from public.user_state where user_id=uid;
 if not found then raise exception 'Finish onboarding first';end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'max_active',lifequest_private.promise_slot_limit(uid),
  'active_count',(select pg_catalog.count(*)::integer from public.promises where user_id=uid and status='active'),
  'next_level',case when reached<5 then 5 when reached<10 then 10 when reached<20 then 20 else null end);
end;$$;
revoke all on function public.get_lifequest_promise_capacity(uuid) from public,anon,authenticated,service_role;
grant execute on function public.get_lifequest_promise_capacity(uuid) to authenticated;
