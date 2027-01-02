-- B2 is a foreground advisory, not a missed-work verdict. Use the same
-- private exact-delivery ledger and calendar lock as the other passive cues.
alter table lifequest_private.passive_nag_claims drop constraint passive_nag_claims_rule_id_check;
alter table lifequest_private.passive_nag_claims add constraint passive_nag_claims_rule_id_check
 check(rule_id in ('B1_task_due_at_time','B1_task_due_unmarked','B3_evening_review','B6_morning_review','B5_repeated_move','H1_rhythm_checkin','C5_plan_checkin','D6_late_completion','D6_late_pattern','B4_task_marked_early','B6_task_marked_on_time','D5_quick_checkmarks','F4_back_and_calm','B2_tasks_piling_up'));

create function lifequest_private.overdue_checkin_target(p_owner uuid,p_day date,p_zone text,p_now timestamptz)
returns jsonb language plpgsql stable set search_path='' as $$
declare picked record; wall timestamp;
begin
 if p_owner is null or p_day is null or p_now is null or not isfinite(p_day) or not isfinite(p_now)
 or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_zone) then return null;end if;
 wall:=p_now at time zone p_zone;
 if wall::date<>p_day or wall::time<time '04:00' or wall::time>=time '23:00' then return null;end if;
 -- Never infer a block end from an unknown duration; a pending active known
 -- block or a missing/ambiguous wall-clock instant holds the cue.
 if exists(select 1 from public.task_occurrences o join public.tasks t on t.user_id=o.user_id and t.id=o.task_id
 where o.user_id=p_owner and o.occurrence_date=p_day and o.status='pending' and t.archived_at is null
 and ((o.planned_clock is not null and o.scheduled_at is distinct from lifequest_private.task_wall_instant(p_day,o.planned_clock,p_zone))
 or (o.planned_clock is not null and o.scheduled_at is null)
 or (o.scheduled_at is not null and (o.planned_clock is null or (o.scheduled_at at time zone p_zone)::date<>p_day))
 or (o.scheduled_at<=p_now and t.duration_min between 1 and 1440 and o.scheduled_at+make_interval(mins=>t.duration_min)>p_now)))
 then return null;end if;
 if exists(select 1 from public.task_occurrences o join public.tasks t on t.user_id=o.user_id and t.id=o.task_id
 where o.user_id=p_owner and o.occurrence_date=p_day-1 and o.status='pending' and t.archived_at is null
 and o.scheduled_at<=p_now and t.duration_min between 1 and 1440 and o.scheduled_at+make_interval(mins=>t.duration_min)>p_now) then return null;end if;
 with overdue as (
  select o.id,o.task_id,o.scheduled_at,t.duration_min,t.important,t.offline_revision as task_revision,o.offline_revision as occurrence_revision,
   p_now-o.scheduled_at-make_interval(mins=>t.duration_min) as late
  from public.task_occurrences o join public.tasks t on t.user_id=o.user_id and t.id=o.task_id
  where o.user_id=p_owner and o.occurrence_date=p_day and o.status='pending' and t.archived_at is null
   and o.scheduled_at is not null and t.duration_min between 1 and 1440
   and o.scheduled_at+make_interval(mins=>t.duration_min)+interval '30 minutes'<=p_now
 )
 select *,count(*) over() as n into picked from overdue order by important desc,late desc,task_id,id limit 1;
 if not found or (picked.n=1 and picked.late<case when picked.important then interval '60 minutes' else interval '90 minutes' end) then return null;end if;
 return jsonb_build_object('kind','overdue','task_id',picked.task_id,'occurrence_id',picked.id,
 'task_revision',picked.task_revision,'occurrence_revision',picked.occurrence_revision,
 'start_ms',floor(extract(epoch from picked.scheduled_at)*1000)::bigint,'duration',picked.duration_min,
 'important',picked.important,'count',picked.n,'bucket',floor(extract(epoch from p_now)/2700)::bigint);
end;$$;
revoke all on function lifequest_private.overdue_checkin_target(uuid,date,text,timestamptz) from public,anon,authenticated,service_role;

create function public.claim_overdue_nag(p_request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();cid uuid;day date;zone text;rule text;k text;target jsonb;actual jsonb;at_now timestamptz;wall timestamp;response jsonb;profile public.profiles%rowtype;used bigint;
begin
 if uid is null or (p_request->>'owner_id')::uuid is distinct from uid then raise exception 'account_changed' using errcode='28000';end if;
 if jsonb_typeof(p_request)<>'object' or (select count(*) from jsonb_object_keys(p_request))<>7
  or not(p_request ?& array['owner_id','claim_id','day','zone','rule_id','reminder_key','target']) then raise exception 'invalid_nag_claim' using errcode='22023';end if;
 cid:=(p_request->>'claim_id')::uuid;day:=(p_request->>'day')::date;zone:=p_request->>'zone';rule:=p_request->>'rule_id';k:=p_request->>'reminder_key';target:=p_request->'target';
 if cid is null or day is null or not isfinite(day) or zone is null or length(zone)>128 or rule is distinct from 'B2_tasks_piling_up'
  or jsonb_typeof(target) is distinct from 'object' or target->>'kind' is distinct from 'overdue'
  or k is null or length(k)>256 or k is distinct from 'overdue/'||day::text||'/'||(target->>'bucket')
  then raise exception 'invalid_nag_claim' using errcode='22023';end if;
 response:=p_request||jsonb_build_object('outcome','ineligible');
 perform lifequest_private.lock_calendar(uid);
 perform 1 from public.user_state where user_id=uid for update;
 at_now:=public._now();
 select * into profile from public.profiles where user_id=uid;
 if not found or profile.onboarded_at is null or not profile.nags_enabled or profile.timezone is distinct from zone
 or not exists(select 1 from pg_catalog.pg_timezone_names where name=zone) then return response;end if;
 wall:=at_now at time zone zone;
 if wall::date<>day or wall::time<time '04:00' or wall::time>=time '23:00'
 or exists(select 1 from public.user_state where user_id=uid and cooldown_until>at_now)
 or exists(select 1 from public.day_closures where user_id=uid and date=day) then return response;end if;
 if profile.quiet_hours_start is not null and profile.quiet_hours_end is not null and
  (case when profile.quiet_hours_start<=profile.quiet_hours_end
   then wall::time>=profile.quiet_hours_start and wall::time<profile.quiet_hours_end
   else wall::time>=profile.quiet_hours_start or wall::time<profile.quiet_hours_end end) then return response;end if;
 if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=uid and
   (c.claim_id=cid or (c.rule_id=rule and c.reminder_key=k))) then return response||jsonb_build_object('outcome','already_claimed');end if;
 -- Do not pile a B2 cue onto a recently reserved B3 evening review, even
 -- if its client has not yet logged the displayed beat.
 if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=uid and c.rule_id='B3_evening_review'
  and c.profile_day=day and c.claimed_at>at_now-interval '20 minutes' and c.claimed_at<=at_now) then return response;end if;
 select count(*) into used from lifequest_private.passive_nag_claims c where c.user_id=uid and c.rule_id=rule and c.profile_day=day;
 if used>=4 then return response||jsonb_build_object('outcome','daily_cap');end if;
 if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=uid and c.rule_id=rule and c.profile_day=day
  and c.claimed_at>at_now-interval '45 minutes' and c.claimed_at<=at_now) then return response;end if;
 actual:=lifequest_private.overdue_checkin_target(uid,day,zone,at_now);
 if actual is null or actual is distinct from target then return response;end if;
 insert into lifequest_private.passive_nag_claims(user_id,claim_id,rule_id,reminder_key,profile_day,claimed_at)
 values(uid,cid,rule,k,day,at_now);
 return response||jsonb_build_object('outcome','claimed');
end;$$;
revoke all on function public.claim_overdue_nag(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.claim_overdue_nag(jsonb) to authenticated;
