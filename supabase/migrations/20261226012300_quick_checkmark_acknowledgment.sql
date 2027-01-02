-- D5: factual, rare acknowledgement for two distinct newly created untimed
-- one-offs checked within ten seconds. A retrospective check is legitimate.
-- No reward, Trust, streak, punishment or OS notification changes.
-- A new server timestamp, not client event telemetry or an inferred creation,
-- is recorded on new canonical one-offs. No historical backfill.
alter table public.tasks add column quick_mark_created_at timestamptz, add column quick_mark_creation_batch bigint;
create function lifequest_private.capture_quick_mark_creation()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.quick_mark_created_at:=case when new.kind='one_off' and new.schedule_time is null then public._now() else null end;
 new.quick_mark_creation_batch:=case when new.quick_mark_created_at is not null then pg_catalog.txid_current() else null end;
 return new;
end;$$;
revoke all on function lifequest_private.capture_quick_mark_creation() from public,anon,authenticated,service_role;
create trigger capture_quick_mark_creation before insert on public.tasks
for each row execute function lifequest_private.capture_quick_mark_creation();

alter table public.occurrence_action_results add column quick_mark_snapshot jsonb;
create function lifequest_private.capture_quick_mark_completion()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.quick_mark_snapshot:=null;
 if new.action='complete' then
  select jsonb_build_object('created_ms',floor(extract(epoch from t.quick_mark_created_at)*1000)::bigint,
   'zone',p.timezone,'creation_batch',t.quick_mark_creation_batch,'task_revision',t.offline_revision,'occurrence_revision',o.offline_revision)
  into new.quick_mark_snapshot
  from public.task_occurrences o join public.tasks t on t.user_id=o.user_id and t.id=o.task_id
  join public.profiles p on p.user_id=o.user_id
  where o.user_id=new.user_id and o.id=new.occurrence_id and o.status='done'
   and t.kind='one_off' and t.quick_mark_created_at is not null and t.quick_mark_creation_batch is not null and t.schedule_time is null
   and o.planned_clock is null and o.scheduled_at is null
   and o.completed_at between t.quick_mark_created_at and t.quick_mark_created_at+interval '10 seconds';
 end if;
 return new;
end;$$;
revoke all on function lifequest_private.capture_quick_mark_completion() from public,anon,authenticated,service_role;
create trigger capture_quick_mark_completion before insert on public.occurrence_action_results
for each row execute function lifequest_private.capture_quick_mark_completion();

create function lifequest_private.quick_completion_target(p_owner uuid,p_day date,p_zone text,p_now timestamptz)
returns jsonb language plpgsql stable set search_path='' as $$
declare profile public.profiles%rowtype;wall timestamp;marks record;
begin
 if p_owner is null or p_day is null or not isfinite(p_day) or p_now is null or p_zone is null
 or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_zone) then return null;end if;
 wall:=p_now at time zone p_zone;
 if wall::date<>p_day or wall::time<time '04:00' or wall::time>=time '23:00' then return null;end if;
 select * into profile from public.profiles where user_id=p_owner;
 if not found or profile.onboarded_at is null or not profile.nags_enabled or profile.timezone is distinct from p_zone
  or exists(select 1 from public.user_state where user_id=p_owner and cooldown_until>p_now)
  or exists(select 1 from public.day_closures where user_id=p_owner and date=p_day) then return null;end if;
 if profile.quiet_hours_start is not null and profile.quiet_hours_end is not null and
  (case when profile.quiet_hours_start<=profile.quiet_hours_end then wall::time>=profile.quiet_hours_start and wall::time<profile.quiet_hours_end
   else wall::time>=profile.quiet_hours_start or wall::time<profile.quiet_hours_end end) then return null;end if;
 -- Exact server-owned first completion receipts, both still done and
 -- unchanged. Two distinct creation instants at least one second apart
 -- also require distinct server creation transactions (not one batch); both marks within five minutes.
 with candidates as (
  select o.id,o.task_id,a.client_event_id,o.completed_at,t.quick_mark_created_at,t.quick_mark_creation_batch
  from public.task_occurrences o join public.tasks t on t.user_id=o.user_id and t.id=o.task_id
  join public.occurrence_action_results a on a.user_id=o.user_id and a.occurrence_id=o.id and a.action='complete'
  join public.events e on e.user_id=a.user_id and e.client_event_id=a.client_event_id and e.type='task_completed'
   and e.occurred_at=o.completed_at and e.payload->>'occurrence_id'=o.id::text
  where o.user_id=p_owner and o.occurrence_date=p_day and o.status='done' and t.archived_at is null and t.kind='one_off'
   and t.quick_mark_created_at is not null and t.quick_mark_creation_batch is not null and t.schedule_time is null and o.planned_clock is null and o.scheduled_at is null
   and o.completed_at between t.quick_mark_created_at and t.quick_mark_created_at+interval '10 seconds'
   and o.completed_at<=p_now and o.completed_at>p_now-interval '420 seconds'
   and t.quick_mark_created_at>=coalesce(profile.timezone_changed_at,profile.onboarded_at)
   and (t.quick_mark_created_at at time zone p_zone)::date=p_day and (o.completed_at at time zone p_zone)::date=p_day
   and (t.quick_mark_created_at at time zone p_zone)::time>=time '04:00' and (o.completed_at at time zone p_zone)::time<time '23:00'
   and a.quick_mark_snapshot=jsonb_build_object('created_ms',floor(extract(epoch from t.quick_mark_created_at)*1000)::bigint,
     'zone',p_zone,'creation_batch',t.quick_mark_creation_batch,'task_revision',t.offline_revision,'occurrence_revision',o.offline_revision)
   and not exists(select 1 from public.occurrence_action_results old where old.user_id=o.user_id and old.occurrence_id=o.id
    and old.action='complete' and old.client_event_id<>a.client_event_id)
 ), latest as (select * from candidates where completed_at>p_now-interval '120 seconds' order by completed_at desc,id,client_event_id limit 1)
 select l.task_id,l.id,l.client_event_id,l.completed_at,l.quick_mark_created_at,
  p.task_id as prior_task_id,p.id as prior_id,p.client_event_id as prior_event_id,p.completed_at as prior_at,p.quick_mark_created_at as prior_created
 into marks from latest l cross join lateral (
  select * from candidates c where c.task_id<>l.task_id and c.id<>l.id and c.completed_at<=l.completed_at
   and c.completed_at>=l.completed_at-interval '5 minutes'
   and c.quick_mark_creation_batch<>l.quick_mark_creation_batch
   and abs(extract(epoch from c.quick_mark_created_at-l.quick_mark_created_at))>=1
  order by c.completed_at desc,c.id,c.client_event_id limit 1) p;
 if not found then return null;end if;
 if exists(select 1 from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
  where o.user_id=p_owner and o.occurrence_date=p_day and o.status='pending' and t.archived_at is null
  and ((o.planned_clock is not null and o.scheduled_at is null)
   or (o.scheduled_at<=p_now and (t.duration_min is null or t.duration_min<=0 or o.scheduled_at+make_interval(mins=>t.duration_min)>p_now))))
 then return null;end if;
 return jsonb_build_object('kind','instant_completion','task_id',marks.task_id,'occurrence_id',marks.id,'event_id',marks.client_event_id,
 'at_ms',floor(extract(epoch from marks.completed_at)*1000)::bigint,'created_ms',floor(extract(epoch from marks.quick_mark_created_at)*1000)::bigint,'mode','instant',
 'prior_task_id',marks.prior_task_id,'prior_occurrence_id',marks.prior_id,'prior_event_id',marks.prior_event_id,
 'prior_at_ms',floor(extract(epoch from marks.prior_at)*1000)::bigint,'prior_created_ms',floor(extract(epoch from marks.prior_created)*1000)::bigint);
end;$$;
revoke all on function lifequest_private.quick_completion_target(uuid,date,text,timestamptz) from public,anon,authenticated,service_role;

-- Existing scheduled modes take priority. Share their exact snapshot and
-- calendar-locked one-per-day claim; night D6 is separate and disjoint.
alter function lifequest_private.timed_completion_target(uuid,date,text,timestamptz) rename to scheduled_completion_target;
create function lifequest_private.timed_completion_target(p_owner uuid,p_day date,p_zone text,p_now timestamptz)
returns jsonb language sql stable set search_path='' as $$
 select coalesce(lifequest_private.scheduled_completion_target(p_owner,p_day,p_zone,p_now),lifequest_private.quick_completion_target(p_owner,p_day,p_zone,p_now));
$$;
revoke all on function lifequest_private.timed_completion_target(uuid,date,text,timestamptz) from public,anon,authenticated,service_role;

alter table lifequest_private.passive_nag_claims drop constraint passive_nag_claims_rule_id_check;
alter table lifequest_private.passive_nag_claims add constraint passive_nag_claims_rule_id_check
check(rule_id in ('B1_task_due_at_time','B1_task_due_unmarked','B3_evening_review','B6_morning_review','B5_repeated_move','H1_rhythm_checkin','C5_plan_checkin','D6_late_completion','D6_late_pattern','B4_task_marked_early','B6_task_marked_on_time','D5_quick_checkmarks'));
create or replace function public.timed_completion_snapshot(expected_owner uuid,expected_zone text,expected_today date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;at_now timestamptz;today date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz)
 then raise exception 'calendar_changed' using errcode='22023';end if;
 at_now:=public._now();today:=(at_now at time zone tz)::date;
 if today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'profile_day',today,'profile_timezone',tz,
 'target',lifequest_private.timed_completion_target(uid,today,tz,at_now));
end;$$;
revoke all on function public.timed_completion_snapshot(uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.timed_completion_snapshot(uuid,text,date) to authenticated;
create or replace function public.claim_timed_completion_nag(p_request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();cid uuid;day date;zone text;rule text;k text;target jsonb;actual jsonb;at_now timestamptz;response jsonb;
begin
 if uid is null or (p_request->>'owner_id')::uuid is distinct from uid then raise exception 'account_changed' using errcode='28000';end if;
 if jsonb_typeof(p_request)<>'object' or (select count(*) from jsonb_object_keys(p_request))<>7
  or not(p_request ?& array['owner_id','claim_id','day','zone','rule_id','reminder_key','target']) then raise exception 'invalid_nag_claim' using errcode='22023';end if;
 cid:=(p_request->>'claim_id')::uuid;day:=(p_request->>'day')::date;zone:=p_request->>'zone';rule:=p_request->>'rule_id';k:=p_request->>'reminder_key';target:=p_request->'target';
 if cid is null or day is null or not isfinite(day) or zone is null or length(zone)>128 or k is distinct from 'timed-completion/'||day::text
  or rule is null or rule not in ('B4_task_marked_early','B6_task_marked_on_time','D5_quick_checkmarks')
  or jsonb_typeof(target) is distinct from 'object' or target->>'mode' is distinct from (case when rule='B4_task_marked_early' then 'early' when rule='D5_quick_checkmarks' then 'instant' else 'on_time' end)
 then raise exception 'invalid_nag_claim' using errcode='22023';end if;
 response:=p_request||jsonb_build_object('outcome','ineligible');
 perform lifequest_private.lock_calendar(uid);at_now:=public._now();
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=zone)
  or not exists(select 1 from public.profiles where user_id=uid and timezone=zone) then return response;end if;
 if (at_now at time zone zone)::date<>day then return response;end if;
 if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=uid and
    (c.claim_id=cid or (c.rule_id in ('B4_task_marked_early','B6_task_marked_on_time','D5_quick_checkmarks') and c.profile_day=day))) then
   return response||jsonb_build_object('outcome','already_claimed');end if;
 actual:=lifequest_private.timed_completion_target(uid,day,zone,at_now);
 if actual is null or actual is distinct from target then return response;end if;
 insert into lifequest_private.passive_nag_claims(user_id,claim_id,rule_id,reminder_key,profile_day,claimed_at)
 values(uid,cid,rule,k,day,at_now);
 return response||jsonb_build_object('outcome','claimed');
end;$$;
revoke all on function public.claim_timed_completion_nag(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.claim_timed_completion_nag(jsonb) to authenticated;
