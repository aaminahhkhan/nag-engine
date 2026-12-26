-- Explicit photo-and-note record promises, not a claim to verify real-world truth.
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
  p_check_type is null or p_check_type not in ('task_linked','prayer_linked','vow','proof') or p_params is null
  or (p_check_type='vow' and p_params<>'{}'::jsonb) or (p_check_type='proof' and p_params<>jsonb_build_object('proof_goal','photo_note')) then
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

-- The owner chooses an existing on-device memory or an already-approved
-- private backup. Store only the reference and outcome, never a second copy
-- of photo/title/note. One card cannot be reused to finish multiple promises.
create table public.proof_promise_links(
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 promise_id uuid not null unique,
 result_id uuid not null unique references public.promise_results(id) on delete cascade,
 review_day date not null,
 review_zone text not null,
 source text not null check(source in ('device','backup')),
 card_id text not null check(card_id ~ '^[a-zA-Z0-9-]{1,80}$'),
 card_created_at timestamptz not null,
 backup_token uuid,
 created_at timestamptz not null,
 foreign key(promise_id,user_id) references public.promises(id,user_id) on delete cascade,
 unique(user_id,card_id),
 check((source='device' and backup_token is null) or (source='backup' and backup_token is not null))
);
alter table public.proof_promise_links enable row level security;
create policy proof_promise_links_read_own on public.proof_promise_links for select to authenticated using(auth.uid()=user_id);
revoke all on public.proof_promise_links from public,anon,authenticated;
grant select on public.proof_promise_links to authenticated;
grant all on public.proof_promise_links to service_role;

create function public.complete_proof_promise(expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid,
 request_id uuid,p_source text,p_card_id text,p_card_created_at timestamptz,p_backup_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tz text; now_at timestamptz; p public.promises%rowtype; prior public.proof_promise_links%rowtype; result_id uuid;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if request_id is null or expected_promise is null or p_source is null or p_source not in ('device','backup')
  or p_card_id is null or p_card_id !~ '^[a-zA-Z0-9-]{1,80}$' or p_card_created_at is null or not isfinite(p_card_created_at)
  or (p_source='device' and p_backup_token is not null) or (p_source='backup' and p_backup_token is null)
 then raise exception 'invalid_proof_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into prior from public.proof_promise_links l where l.user_id=uid and l.id=request_id;
 if found then
  if prior.promise_id is distinct from expected_promise or prior.review_zone is distinct from expected_zone or prior.review_day is distinct from expected_day
   or prior.source is distinct from p_source or prior.card_id is distinct from p_card_id or prior.card_created_at is distinct from p_card_created_at
   or prior.backup_token is distinct from p_backup_token then raise exception 'review_request_reused' using errcode='22023';end if;
  return to_jsonb(prior)||jsonb_build_object('replayed',true);
 end if;
 now_at:=public._now();select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or (now_at at time zone tz)::date is distinct from expected_day
 then raise exception 'calendar_changed' using errcode='22023';end if;
 select * into p from public.promises where user_id=uid and id=expected_promise and check_type='proof' and status='active';
 if not found or (p.params not in ('{}'::jsonb,jsonb_build_object('proof_goal','photo_note')))
 then raise exception 'active_proof_promise_required' using errcode='22023';end if;
 if p.ends_at is not null and now_at>p.ends_at then raise exception 'proof_promise_ended' using errcode='22023';end if;
 if p_card_created_at<p.starts_at or p_card_created_at>now_at+interval '2 minutes' then raise exception 'proof_memory_date_changed' using errcode='22023';end if;
 if exists(select 1 from public.proof_promise_links l where l.user_id=uid and l.card_id=p_card_id)
 then raise exception 'proof_already_linked' using errcode='22023';end if;
 if p_source='backup' then
  -- Serialize with backup removal/replacement, and verify only a selected
  -- existing owner's copy; no automatic upload or second photo write.
  perform pg_advisory_xact_lock(hashtextextended('achievement-backup:'||uid::text,0));
  if not exists(select 1 from lifequest_private.achievement_backups b where b.user_id=uid and b.id=p_card_id and b.token=p_backup_token
      and (b.card->>'createdAt')::timestamptz=p_card_created_at)
    then raise exception 'proof_backup_changed' using errcode='22023';end if;
 end if;
 if exists(select 1 from public.promise_results r where r.user_id=uid and r.promise_id=p.id and r.result_date=expected_day)
 then raise exception 'proof_result_already_recorded' using errcode='22023';end if;
 -- Saved proof is a submitted record (local source is self-attested).
 -- Neither source establishes that the activity itself happened, so no
 -- automatic Trust, XP or Coin effect is awarded and privacy is not penalized.
 insert into public.promise_results(user_id,promise_id,result_date,result,trust_delta)
 values(uid,p.id,expected_day,'kept',0) returning id into result_id;
 insert into public.proof_promise_links(id,user_id,promise_id,result_id,review_day,review_zone,source,card_id,card_created_at,backup_token,created_at)
 values(request_id,uid,p.id,result_id,expected_day,expected_zone,p_source,p_card_id,p_card_created_at,p_backup_token,now_at)
 returning * into prior;
 update public.promises set status='kept' where id=p.id and user_id=uid;
 return to_jsonb(prior)||jsonb_build_object('replayed',false);
end;$$;
revoke all on function public.complete_proof_promise(uuid,text,date,uuid,uuid,text,text,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function public.complete_proof_promise(uuid,text,date,uuid,uuid,text,text,timestamptz,uuid) to authenticated;
