-- Exact B4/B6 checkmark timing: provisional 30 minutes early / within timed
-- block, only current profile day. Neither new rewards nor claims about work.
-- Capture original timing when the server action is recorded; old receipts
-- have no evidence and later edits invalidate the snapshot.
alter table public.occurrence_action_results add column timing_snapshot jsonb;
create function lifequest_private.capture_completion_timing()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.timing_snapshot:=null;
 if new.action='complete' then
  select jsonb_build_object('start_ms',extract(epoch from o.scheduled_at)*1000,'clock',o.planned_clock,'duration',t.duration_min,
   'zone',p.timezone,'task_revision',t.offline_revision,'occurrence_revision',o.offline_revision)
  into new.timing_snapshot
  from public.task_occurrences o join public.tasks t on t.user_id=o.user_id and t.id=o.task_id
  join public.profiles p on p.user_id=o.user_id
  where o.user_id=new.user_id and o.id=new.occurrence_id and o.status='done'
   and o.scheduled_at is not null and o.planned_clock is not null and t.duration_min between 1 and 1440;
 end if;
 return new;
end;$$;
revoke all on function lifequest_private.capture_completion_timing() from public,anon,authenticated,service_role;
create trigger capture_completion_timing before insert on public.occurrence_action_results
for each row execute function lifequest_private.capture_completion_timing();

alter table lifequest_private.passive_nag_claims drop constraint passive_nag_claims_rule_id_check;
alter table lifequest_private.passive_nag_claims add constraint passive_nag_claims_rule_id_check
check(rule_id in ('B1_task_due_at_time','B1_task_due_unmarked','B3_evening_review','B6_morning_review','B5_repeated_move','H1_rhythm_checkin','C5_plan_checkin','D6_late_completion','D6_late_pattern','B4_task_marked_early','B6_task_marked_on_time'));

create function lifequest_private.timed_completion_target(p_owner uuid,p_day date,p_zone text,p_now timestamptz)
returns jsonb language plpgsql stable set search_path='' as $$
declare profile public.profiles%rowtype; wall timestamp; marked record; mode text; trust_score integer;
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
  (case when profile.quiet_hours_start<=profile.quiet_hours_end
   then wall::time>=profile.quiet_hours_start and wall::time<profile.quiet_hours_end
   else wall::time>=profile.quiet_hours_start or wall::time<profile.quiet_hours_end end) then return null;end if;
 select trust into trust_score from public.user_state where user_id=p_owner;
 select o.id,o.task_id,a.client_event_id,o.completed_at,o.scheduled_at,t.duration_min into marked
 from public.task_occurrences o join public.tasks t on t.user_id=o.user_id and t.id=o.task_id
 join public.occurrence_action_results a on a.user_id=o.user_id and a.occurrence_id=o.id and a.action='complete'
 join public.events e on e.user_id=a.user_id and e.client_event_id=a.client_event_id and e.type='task_completed'
  and e.occurred_at=o.completed_at and e.payload->>'occurrence_id'=o.id::text
 where o.user_id=p_owner and o.occurrence_date=p_day and o.status='done' and t.archived_at is null
  and o.completed_at<=p_now and o.completed_at>p_now-interval '120 seconds'
  and o.completed_at>=coalesce(profile.timezone_changed_at,profile.onboarded_at)
  and (o.completed_at at time zone p_zone)::date=p_day
  and (o.completed_at at time zone p_zone)::time>=time '04:00' and (o.completed_at at time zone p_zone)::time<time '23:00'
  and o.scheduled_at is not null and o.planned_clock is not null and t.duration_min between 1 and 1440
  and (o.scheduled_at at time zone p_zone)::date=p_day
  and (o.scheduled_at at time zone p_zone)::time=o.planned_clock
  and a.timing_snapshot=jsonb_build_object('start_ms',extract(epoch from o.scheduled_at)*1000,'clock',o.planned_clock,'duration',t.duration_min,
    'zone',p_zone,'task_revision',t.offline_revision,'occurrence_revision',o.offline_revision)
 order by o.completed_at desc,o.id,a.client_event_id limit 1;
 if not found then return null;end if;
 if marked.completed_at<=marked.scheduled_at-interval '30 minutes' then mode:='early';
 elsif trust_score>=75 and left(marked.id::text,1) in ('0','1')
  and marked.completed_at>=marked.scheduled_at and marked.completed_at<marked.scheduled_at+make_interval(mins=>marked.duration_min)
 then mode:='on_time';else return null;end if;
 -- A pending task with unresolved or underway time outranks commentary.
 if exists(select 1 from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
  where o.user_id=p_owner and o.occurrence_date=p_day and o.status='pending' and t.archived_at is null
  and ((o.planned_clock is not null and o.scheduled_at is null)
   or (o.scheduled_at<=p_now and (t.duration_min is null or t.duration_min<=0 or o.scheduled_at+make_interval(mins=>t.duration_min)>p_now))))
 then return null;end if;
 return jsonb_build_object('kind','timed_completion','task_id',marked.task_id,'occurrence_id',marked.id,
 'event_id',marked.client_event_id,'at_ms',floor(extract(epoch from marked.completed_at)*1000)::bigint,
 'start_ms',floor(extract(epoch from marked.scheduled_at)*1000)::bigint,'duration',marked.duration_min,'mode',mode);
end;$$;
revoke all on function lifequest_private.timed_completion_target(uuid,date,text,timestamptz) from public,anon,authenticated,service_role;
create function public.timed_completion_snapshot(expected_owner uuid,expected_zone text,expected_today date)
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
create function public.claim_timed_completion_nag(p_request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();cid uuid;day date;zone text;rule text;k text;target jsonb;actual jsonb;at_now timestamptz;response jsonb;
begin
 if uid is null or (p_request->>'owner_id')::uuid is distinct from uid then raise exception 'account_changed' using errcode='28000';end if;
 if jsonb_typeof(p_request)<>'object' or (select count(*) from jsonb_object_keys(p_request))<>7
  or not(p_request ?& array['owner_id','claim_id','day','zone','rule_id','reminder_key','target']) then raise exception 'invalid_nag_claim' using errcode='22023';end if;
 cid:=(p_request->>'claim_id')::uuid;day:=(p_request->>'day')::date;zone:=p_request->>'zone';rule:=p_request->>'rule_id';k:=p_request->>'reminder_key';target:=p_request->'target';
 if cid is null or day is null or not isfinite(day) or zone is null or length(zone)>128 or k is distinct from 'timed-completion/'||day::text
  or rule is null or rule not in ('B4_task_marked_early','B6_task_marked_on_time')
  or jsonb_typeof(target) is distinct from 'object' or target->>'mode' is distinct from (case when rule='B4_task_marked_early' then 'early' else 'on_time' end)
 then raise exception 'invalid_nag_claim' using errcode='22023';end if;
 response:=p_request||jsonb_build_object('outcome','ineligible');
 perform lifequest_private.lock_calendar(uid);at_now:=public._now();
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=zone)
  or not exists(select 1 from public.profiles where user_id=uid and timezone=zone) then return response;end if;
 if (at_now at time zone zone)::date<>day then return response;end if;
 if exists(select 1 from lifequest_private.passive_nag_claims c where c.user_id=uid and
    (c.claim_id=cid or (c.rule_id in ('B4_task_marked_early','B6_task_marked_on_time') and c.profile_day=day))) then
   return response||jsonb_build_object('outcome','already_claimed');end if;
 actual:=lifequest_private.timed_completion_target(uid,day,zone,at_now);
 if actual is null or actual is distinct from target then return response;end if;
 insert into lifequest_private.passive_nag_claims(user_id,claim_id,rule_id,reminder_key,profile_day,claimed_at)
 values(uid,cid,rule,k,day,at_now);
 return response||jsonb_build_object('outcome','claimed');
end;$$;
revoke all on function public.claim_timed_completion_nag(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.claim_timed_completion_nag(jsonb) to authenticated;
