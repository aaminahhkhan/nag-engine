-- C5: a factual planning nudge, not monitoring or a judgment of the user.
-- Provisional 16:00-17:00 profile-local window. Only people who actually
-- created reviewed one-offs on at least two of the preceding three closed
-- good days qualify. Routine materialization is not an addition.
create function lifequest_private.plan_checkin_target(p_owner uuid,p_day date,p_zone text,p_now timestamptz)
returns jsonb language plpgsql stable set search_path='' as $$
declare due_at timestamptz; begin
 if p_owner is null or p_day is null or not isfinite(p_day) or p_now is null or p_zone is null
   or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_zone)
   or (p_now at time zone p_zone)::date is distinct from p_day then return null;end if;
 if not exists(select 1 from public.profiles p join public.user_state s on s.user_id=p.user_id
   where p.user_id=p_owner and p.timezone=p_zone and p.onboarded_at is not null and p.nags_enabled
   and p.morning_review_time is null and s.streak_current>=3 and (s.cooldown_until is null or s.cooldown_until<=p_now)
   and (p.evening_review_time is null or p.evening_review_time<time '15:40' or p.evening_review_time>=time '17:00'))
   or exists(select 1 from public.day_closures c where c.user_id=p_owner and c.date=p_day)
   or (select count(*) from public.day_closures c where c.user_id=p_owner and c.date between p_day-3 and p_day-1
       and c.good_day and c.tasks_done>0 and exists(select 1 from public.task_occurrences o where o.user_id=p_owner and o.occurrence_date=c.date
       and o.status='done' and o.completed_at<=p_now and (o.completed_at at time zone p_zone)::date=c.date))<>3
   or (select count(distinct c.date) from public.day_closures c join public.reviewed_task_creation_receipts r
       on r.user_id=c.user_id and r.review->>'today'=c.date::text
       where c.user_id=p_owner and c.date between p_day-3 and p_day-1 and c.good_day and
       r.review->>'zone'=p_zone and r.review#>>'{task,kind}'='one_off' and r.result->>'outcome'='saved')<2
 then return null;end if;
 due_at:=lifequest_private.task_wall_instant(p_day,time '16:00',p_zone);
 if due_at is null or p_now>=due_at+interval '60 minutes' then return null;end if;
 -- Chosen/private morning review and H1 are mutually exclusive care cues.
 if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=p_owner and c.profile_day=p_day
   and c.rule_id in ('B6_morning_review','H1_rhythm_checkin'))
   or exists(select 1 from public.events e where e.user_id=p_owner and e.type='nag_shown'
   and e.payload->>'rule_id' in ('B6_morning_review','H1_rhythm_checkin')
   and e.occurred_at>=p_day::timestamp at time zone p_zone and e.occurred_at<=p_now
   and (e.occurred_at at time zone p_zone)::date=p_day)
   or exists(select 1 from public.reviewed_task_creation_receipts r where r.user_id=p_owner
   and r.review->>'today'=p_day::text and r.review->>'zone'=p_zone and r.result->>'outcome'='saved')
   or exists(select 1 from public.tasks t where t.user_id=p_owner and t.created_at<=p_now
   and t.created_at>=p_day::timestamp at time zone p_zone and (t.created_at at time zone p_zone)::date=p_day)
   or exists(select 1 from public.task_occurrences o where o.user_id=p_owner and o.occurrence_date=p_day and o.status='done')
   or exists(select 1 from public.events e where e.user_id=p_owner and e.type in
      ('task_completed','task_uncompleted','task_created','task_deleted','task_edited','task_rescheduled','task_move_confirmed')
      and e.occurred_at<=p_now and e.occurred_at>=p_day::timestamp at time zone p_zone
      and (e.occurred_at at time zone p_zone)::date=p_day)
   or (p_now>=due_at and exists(select 1 from public.task_occurrences o join public.tasks t
     on t.id=o.task_id and t.user_id=o.user_id where o.user_id=p_owner and o.occurrence_date=p_day
     and o.status='pending' and t.archived_at is null and ((o.planned_clock is not null and o.scheduled_at is null)
     or (o.scheduled_at<=p_now and (t.duration_min is null or t.duration_min<=0 or o.scheduled_at+make_interval(mins=>t.duration_min)>p_now)))))
 then return null;end if;
 return jsonb_build_object('kind','plan','clock','16:00','at_ms',floor(extract(epoch from due_at)*1000)::bigint);
end;$$;
revoke all on function lifequest_private.plan_checkin_target(uuid,date,text,timestamptz) from public,anon,authenticated,service_role;

create or replace function public.rhythm_checkin_snapshot(expected_owner uuid,expected_zone text,expected_today date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;now_at timestamptz;today date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz)
  then raise exception 'calendar_changed' using errcode='22023';end if;
 now_at:=public._now();today:=(now_at at time zone tz)::date;
 if today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'profile_day',today,'profile_timezone',tz,
  'target',lifequest_private.rhythm_checkin_target(uid,today,tz,now_at),
  'plan_target',lifequest_private.plan_checkin_target(uid,today,tz,now_at));
end;$$;
revoke all on function public.rhythm_checkin_snapshot(uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.rhythm_checkin_snapshot(uuid,text,date) to authenticated;


-- Extend the existing single-beat claim protocol under the calendar lock.
alter table lifequest_private.passive_nag_claims drop constraint passive_nag_claims_rule_id_check;
alter table lifequest_private.passive_nag_claims add constraint passive_nag_claims_rule_id_check
 check(rule_id in ('B1_task_due_at_time','B1_task_due_unmarked','B3_evening_review','B6_morning_review','B5_repeated_move','H1_rhythm_checkin','C5_plan_checkin'));
create or replace function public.claim_passive_nag(p_request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); cid uuid; day date; zone text; rule text; k text; target jsonb;
 profile public.profiles%rowtype; at_now timestamptz; local_now timestamp;
 starts timestamptz; due_at timestamptz; expires timestamptz; check_at timestamptz;
 duration integer; planned time; selected_clock time; start_ms bigint; deferred boolean;
 task uuid; occurrence uuid; counts_total bigint; counts_pending bigint; cap integer; used bigint;
 response jsonb;move_event public.events%rowtype;eid uuid;target_day date;event_ms bigint;
begin
 if uid is null or (p_request->>'owner_id')::uuid is distinct from uid then raise exception 'account_changed' using errcode='28000';end if;
 if jsonb_typeof(p_request)<>'object' or (select count(*) from jsonb_object_keys(p_request))<>7
    or not (p_request ?& array['owner_id','claim_id','day','zone','rule_id','reminder_key','target']) then
   raise exception 'invalid_nag_claim' using errcode='22023';end if;
 cid:=(p_request->>'claim_id')::uuid;day:=(p_request->>'day')::date;zone:=p_request->>'zone';rule:=p_request->>'rule_id';k:=p_request->>'reminder_key';target:=p_request->'target';
 if cid is null or day is null or not isfinite(day) or zone is null or length(zone)>128 or k is null or length(k) not between 1 and 256
    or rule is null or rule not in ('B1_task_due_at_time','B1_task_due_unmarked','B3_evening_review','B6_morning_review','B5_repeated_move','H1_rhythm_checkin','C5_plan_checkin')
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
 if rule='B5_repeated_move' then
   if target->>'kind' is distinct from 'move' or (select count(*) from jsonb_object_keys(target))<>7
      or not (target ?& array['kind','task_id','occurrence_id','event_id','target_day','target_ms','event_ms'])
      or jsonb_typeof(target->'target_ms') is distinct from 'number' or jsonb_typeof(target->'event_ms') is distinct from 'number'
      then raise exception 'invalid_nag_target' using errcode='22023';end if;
   task:=(target->>'task_id')::uuid;occurrence:=(target->>'occurrence_id')::uuid;eid:=(target->>'event_id')::uuid;
   target_day:=(target->>'target_day')::date;start_ms:=(target->>'target_ms')::bigint;event_ms:=(target->>'event_ms')::bigint;
   if task is null or occurrence is null or eid is null or target_day is null or not isfinite(target_day)
      or start_ms is null or event_ms is null or k<>'move/'||eid::text then return response;end if;
   select * into move_event from public.events e where e.user_id=uid and e.client_event_id=eid and e.type='task_move_confirmed';
   if not found or move_event.payload->>'task_id' is distinct from task::text
      or move_event.payload->>'occurrence_id' is distinct from occurrence::text
      or move_event.payload->>'later' is distinct from 'true'
      or coalesce(move_event.payload->>'later_count','') not in ('3','5')
      or move_event.payload->>'to_day' is distinct from target_day::text
      or move_event.payload->>'from' is null or move_event.payload->>'to' is null
      or (move_event.payload->>'to')::timestamptz<=(move_event.payload->>'from')::timestamptz
      or floor(extract(epoch from move_event.occurred_at)*1000)::bigint is distinct from event_ms
      or at_now<move_event.occurred_at or at_now>=move_event.occurred_at+interval '90 seconds'
      then return response;end if;
   select o.scheduled_at,o.planned_clock into starts,planned from public.task_occurrences o
     join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
     where o.user_id=uid and o.id=occurrence and o.task_id=task and o.status='pending'
       and o.occurrence_date=target_day and t.archived_at is null;
   if not found or starts is null or planned is null
     or starts is distinct from (move_event.payload->>'to')::timestamptz
     or starts is distinct from lifequest_private.task_wall_instant(target_day,planned,zone)
     or floor(extract(epoch from starts)*1000)::bigint is distinct from start_ms then return response;end if;
   -- A newer move (including an equal-millisecond ambiguous event), or
   -- completion since this move, makes the proposed dialogue stale.
   if exists(select 1 from public.events e where e.user_id=uid and e.type='task_move_confirmed'
     and e.payload->>'occurrence_id'=occurrence::text and e.client_event_id<>eid
     and floor(extract(epoch from e.occurred_at)*1000)::bigint>=event_ms)
     or exists(select 1 from public.occurrence_action_results a
       join public.events e on e.user_id=a.user_id and e.client_event_id=a.client_event_id and e.type='task_completed'
       where a.user_id=uid and a.occurrence_id=occurrence and a.action='complete' and e.occurred_at>=move_event.occurred_at)
     then return response;end if;
   cap:=3;
 elsif rule='C5_plan_checkin' then
   if target->>'kind' is distinct from 'plan' or k<>'plan-checkin/'||day::text then return response;end if;
   if target is distinct from lifequest_private.plan_checkin_target(uid,day,zone,at_now) then return response;end if;
   due_at:=to_timestamp((target->>'at_ms')::double precision/1000);
   if at_now<due_at or at_now>=due_at+interval '60 minutes' then return response;end if;
   cap:=1;
 elsif rule='H1_rhythm_checkin' then
   if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=uid and c.rule_id='C5_plan_checkin' and c.profile_day=day)
     or exists(select 1 from public.events e where e.user_id=uid and e.type='nag_shown' and e.payload->>'rule_id'='C5_plan_checkin'
       and e.payload->>'reminder_key'='plan-checkin/'||day::text and e.occurred_at<=at_now) then return response;end if;
   if target->>'kind' is distinct from 'rhythm' or k<>'rhythm-checkin/'||day::text then return response;end if;
   -- The exact aggregate is recomputed under the same calendar lock.
   -- A forged or stale client snapshot cannot reserve a dialogue cue.
   if target is distinct from lifequest_private.rhythm_checkin_target(uid,day,zone,at_now) then return response;end if;
   due_at:=to_timestamp((target->>'at_ms')::double precision/1000);
   if at_now<due_at or at_now>=due_at+interval '60 minutes' then return response;end if;
   cap:=1;
 elsif rule in ('B1_task_due_at_time','B1_task_due_unmarked') then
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
    if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=uid and c.rule_id in ('H1_rhythm_checkin','C5_plan_checkin') and c.profile_day=day)
      or exists(select 1 from public.events e where e.user_id=uid and e.type='nag_shown' and e.payload->>'rule_id' in ('H1_rhythm_checkin','C5_plan_checkin')
        and e.payload->>'reminder_key' in ('rhythm-checkin/'||day::text,'plan-checkin/'||day::text) and e.occurred_at<=at_now) then return response;end if;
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

