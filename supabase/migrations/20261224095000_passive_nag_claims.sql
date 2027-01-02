-- Optional in-app reminders are reserved once per exact phase across devices.
-- A reservation is not a delivered dialogue event, and grants no reward/trust.
create table lifequest_private.passive_nag_claims (
 user_id uuid not null references auth.users(id) on delete cascade,
 claim_id uuid not null,
 rule_id text not null check(rule_id in ('B1_task_due_at_time','B1_task_due_unmarked','B3_evening_review','B6_morning_review')),
 reminder_key text not null check(length(reminder_key) between 1 and 256),
 profile_day date not null,
 claimed_at timestamptz not null,
 shown_event_id uuid,
 primary key(user_id,rule_id,reminder_key),
 unique(user_id,claim_id)
);
alter table lifequest_private.passive_nag_claims enable row level security;
revoke all on lifequest_private.passive_nag_claims from public,anon,authenticated,service_role;
create index passive_nag_claims_day on lifequest_private.passive_nag_claims(user_id,rule_id,claimed_at);
create index events_passive_nag_identity on public.events(user_id,(payload->>'rule_id'),(payload->>'reminder_key'),occurred_at)
 where type='nag_shown';
create function public.claim_passive_nag(p_request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); cid uuid; day date; zone text; rule text; k text; target jsonb;
 profile public.profiles%rowtype; at_now timestamptz; local_now timestamp;
 starts timestamptz; due_at timestamptz; expires timestamptz; check_at timestamptz;
 duration integer; planned time; selected_clock time; start_ms bigint; deferred boolean;
 task uuid; occurrence uuid; counts_total bigint; counts_pending bigint; cap integer; used bigint;
 response jsonb;
begin
 if uid is null or (p_request->>'owner_id')::uuid is distinct from uid then raise exception 'account_changed' using errcode='28000';end if;
 if jsonb_typeof(p_request)<>'object' or (select count(*) from jsonb_object_keys(p_request))<>7
    or not (p_request ?& array['owner_id','claim_id','day','zone','rule_id','reminder_key','target']) then
   raise exception 'invalid_nag_claim' using errcode='22023';end if;
 cid:=(p_request->>'claim_id')::uuid;day:=(p_request->>'day')::date;zone:=p_request->>'zone';rule:=p_request->>'rule_id';k:=p_request->>'reminder_key';target:=p_request->'target';
 if cid is null or day is null or not isfinite(day) or zone is null or length(zone)>128 or k is null or length(k) not between 1 and 256
    or rule is null or rule not in ('B1_task_due_at_time','B1_task_due_unmarked','B3_evening_review','B6_morning_review')
    or jsonb_typeof(target) is distinct from 'object' then raise exception 'invalid_nag_claim' using errcode='22023';end if;
 response:=p_request||jsonb_build_object('outcome','ineligible');
 perform lifequest_private.lock_calendar(uid);
 at_now:=public._now();
 select * into profile from public.profiles where user_id=uid;
 if not found or profile.onboarded_at is null or not profile.nags_enabled or profile.timezone<>zone
    or not exists(select 1 from pg_catalog.pg_timezone_names where name=zone) then return response;end if;
 local_now:=at_now at time zone zone;
 if local_now::date<>day or exists(select 1 from public.user_state where user_id=uid and cooldown_until>at_now)
   or exists(select 1 from public.day_closures d where d.user_id=uid and d.date=day) then return response;end if;
 if profile.quiet_hours_start is not null and profile.quiet_hours_end is not null and
  (case when profile.quiet_hours_start<=profile.quiet_hours_end
    then local_now::time>=profile.quiet_hours_start and local_now::time<profile.quiet_hours_end
    else local_now::time>=profile.quiet_hours_start or local_now::time<profile.quiet_hours_end end) then return response;end if;
 if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=uid and c.claim_id=cid) then
   return response||jsonb_build_object('outcome','already_claimed');end if;
 if rule in ('B1_task_due_at_time','B1_task_due_unmarked') then
   if target->>'kind' is distinct from 'task' or (select count(*) from jsonb_object_keys(target))<>5
      or not (target ?& array['kind','task_id','occurrence_id','start_ms','deferred'])
      or jsonb_typeof(target->'start_ms') is distinct from 'number' or jsonb_typeof(target->'deferred') is distinct from 'boolean' then
      raise exception 'invalid_nag_target' using errcode='22023';end if;
   task:=(target->>'task_id')::uuid;occurrence:=(target->>'occurrence_id')::uuid;
   start_ms:=(target->>'start_ms')::bigint;deferred:=(target->>'deferred')::boolean;
   if task is null or occurrence is null or start_ms is null or k<>format('["%s","%s",%s]',task,occurrence,start_ms) then return response;end if;
   select o.scheduled_at,t.duration_min,o.planned_clock into starts,duration,planned
   from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
   where o.user_id=uid and o.id=occurrence and o.task_id=task and o.status='pending' and o.occurrence_date=day and t.archived_at is null;
   if not found or starts is null or planned is null or starts is distinct from lifequest_private.task_wall_instant(day,planned,zone)
      or (extract(epoch from starts)*1000)::bigint<>start_ms then return response;end if;
   check_at:=case when duration>0 then starts+make_interval(mins=>duration)+interval '5 minutes' else null end;
   due_at:=case when rule='B1_task_due_at_time' then starts else check_at end;
   if due_at is null then return response;end if;
   expires:=case when deferred then least(due_at+interval '35 minutes',starts+make_interval(mins=>coalesce(duration,0))+interval '30 minutes') else due_at+interval '5 minutes' end;
   if at_now<due_at or at_now>=expires or (rule='B1_task_due_at_time' and check_at is not null and at_now>=check_at) then return response;end if;
   cap:=4;
 else
   if rule='B6_morning_review' then
    if target->>'kind' is distinct from 'morning' or (select count(*) from jsonb_object_keys(target))<>3
      or not (target ?& array['kind','clock','at_ms']) then raise exception 'invalid_nag_target' using errcode='22023';end if;
    selected_clock:=profile.morning_review_time;
    if k<>'morning-review/'||day::text then return response;end if;
   else
    if target->>'kind' is distinct from 'evening' or (select count(*) from jsonb_object_keys(target))<>5
      or not (target ?& array['kind','clock','at_ms','total','pending']) then raise exception 'invalid_nag_target' using errcode='22023';end if;
    selected_clock:=profile.evening_review_time;
    if k<>'evening-review/'||day::text then return response;end if;
    select count(*),count(*) filter(where o.status='pending') into counts_total,counts_pending
      from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
      where o.user_id=uid and o.occurrence_date=day and t.archived_at is null and
       (o.status='done' or (o.status='pending' and ((o.scheduled_at is null and o.planned_clock is null) or
         (o.scheduled_at is not null and t.duration_min>0 and o.scheduled_at+make_interval(mins=>t.duration_min)<=at_now))));
    if counts_total<2 or counts_pending<1 or counts_pending*2<counts_total or counts_total is distinct from (target->>'total')::bigint
       or counts_pending is distinct from (target->>'pending')::bigint then return response;end if;
   end if;
   due_at:=lifequest_private.task_wall_instant(day,selected_clock,zone);
   if selected_clock is null or target->>'clock' is distinct from substring(selected_clock::text for 5) or due_at is null
       or (extract(epoch from due_at)*1000)::bigint is distinct from (target->>'at_ms')::bigint
       or at_now<due_at or at_now>=due_at+interval '20 minutes' then return response;end if;
   cap:=1;
 end if;
 if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=uid and c.rule_id=rule and c.reminder_key=k)
    or exists(select 1 from public.events e where e.user_id=uid and e.type='nag_shown' and e.payload->>'rule_id'=rule and e.payload->>'reminder_key'=k and e.occurred_at<=at_now) then
    return response||jsonb_build_object('outcome','already_claimed');end if;
 select count(*) into used from (
   select c.reminder_key as key from lifequest_private.passive_nag_claims c where c.user_id=uid and c.rule_id=rule
     and c.claimed_at>=day::timestamp at time zone zone and c.claimed_at<(day+1)::timestamp at time zone zone and c.claimed_at<=at_now
   union
   select coalesce(e.payload->>'reminder_key',e.payload->>'sequence_id',e.id::text) from public.events e
     where e.user_id=uid and e.type='nag_shown' and e.payload->>'rule_id'=rule
       and e.occurred_at<=at_now and e.occurred_at>=day::timestamp at time zone zone
       and e.occurred_at<(day+1)::timestamp at time zone zone
 ) unique_phases;
 if used>=cap then return response||jsonb_build_object('outcome','daily_cap');end if;
 insert into lifequest_private.passive_nag_claims(user_id,claim_id,rule_id,reminder_key,profile_day,claimed_at)
 values(uid,cid,rule,k,day,at_now);
 return response||jsonb_build_object('outcome','claimed');
end;$$;
revoke all on function public.claim_passive_nag(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.claim_passive_nag(jsonb) to authenticated;

-- Validate the new token-bearing display events without invalidating older queued logs.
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
  v_claim_id uuid;
  v_claim lifequest_private.passive_nag_claims%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  if p_type is null or not (p_type = any(public.allowed_event_types())) then
    raise exception 'Invalid event type: %', p_type using errcode = '22023';
  end if;

  -- A client may report its UI activity, but must never fabricate a
  -- completion, prayer mark, promise result, reward, lock or day closure.
  -- Old queued events of server-owned types receive a terminal explicit
  -- non-recording receipt, so one legacy duplicate cannot jam offline sync.
  if p_type <> all(array['app_opened','app_closed','screen_viewed','x_poked',
    'task_created','task_edited','task_rescheduled','nag_shown','nag_dismissed']::text[]) then
    return pg_catalog.jsonb_build_object('client_event_id',p_client_event_id,'logged',false,
      'outcome','server_owned_event');
  end if;

  if pg_catalog.octet_length(v_payload::text) > 4096 then
    raise exception 'Payload size exceeds 4 KB limit' using errcode = '22023';
  end if;

  -- Claimed clients report exactly the single shown beat with the claim
  -- token as sequence. Previously queued legacy UI events with no token
  -- remain readable and retryable, and cannot create rewards.
  if v_payload ? 'passive_claim_id' then
    if p_type<>'nag_shown' or jsonb_typeof(v_payload->'passive_claim_id') is distinct from 'string'
       or coalesce(v_payload->>'passive_claim_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or v_payload->>'sequence_id' is distinct from v_payload->>'passive_claim_id'
       or v_payload->'beat_index' is distinct from '0'::jsonb then
      return jsonb_build_object('client_event_id',p_client_event_id,'logged',false,'outcome','invalid_passive_claim');
    end if;
    v_claim_id:=(v_payload->>'passive_claim_id')::uuid;
    select * into v_claim from lifequest_private.passive_nag_claims c
      where c.user_id=v_user_id and c.claim_id=v_claim_id for update;
    if not found or v_claim.rule_id is distinct from v_payload->>'rule_id'
       or v_claim.reminder_key is distinct from v_payload->>'reminder_key' then
      return jsonb_build_object('client_event_id',p_client_event_id,'logged',false,'outcome','invalid_passive_claim');
    end if;
    if v_claim.shown_event_id is not null then
      return jsonb_build_object('client_event_id',p_client_event_id,'logged',false,'outcome','passive_claim_already_logged');
    end if;
  end if;

  insert into public.events (
    user_id, client_event_id, type, payload, screen, occurred_at
  ) values (
    v_user_id,
    p_client_event_id,
    p_type,
    v_payload,
    coalesce(p_screen, 'unknown'),
    coalesce(p_occurred_at, public._now())
  )
  on conflict (user_id, client_event_id) do nothing
  returning id into v_event_id;

  if v_claim_id is not null and v_event_id is not null then
    update lifequest_private.passive_nag_claims set shown_event_id=p_client_event_id
    where user_id=v_user_id and claim_id=v_claim_id;
  end if;
  return pg_catalog.jsonb_build_object(
    'client_event_id', p_client_event_id,
    'logged', v_event_id is not null
  );
end;
$function$;
