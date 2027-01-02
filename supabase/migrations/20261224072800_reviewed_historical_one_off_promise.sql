-- A one-off promise can have a genuine completed source on an older closed
-- date which the daily evaluator never saw. Resolve that exact positive
-- evidence only by explicit review, with zero retroactive Trust or rewards.
alter table public.promise_results add column recovery_evidence jsonb;
alter table public.promise_results add constraint promise_result_recovery_factual_only
 check(recovery_evidence is null or (result='kept' and trust_delta=0 and jsonb_typeof(recovery_evidence)='object'));

create function lifequest_private.missed_one_off_promise_candidate(uid uuid,tz text,today date,pid uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare p public.promises%rowtype; candidate public.task_occurrences%rowtype; goal text; cutoff timestamptz; matches integer;
begin
 select * into p from public.promises where user_id=uid and id=pid and status='active' and check_type='task_linked';
 if not found or p.params->>'task_kind' is distinct from 'one_off' then return null;end if;
 goal:=p.params->>'task_goal';
 if goal is null or goal not in ('selected','deadline') or coalesce(p.params->>'task_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   or coalesce(length(p.params->>'task_title'),0) not between 1 and 200 then return null;end if;
 if exists(select 1 from public.promise_results r where r.user_id=uid and r.promise_id=pid) then return null;end if;
 if goal='deadline' and (p.params->>'deadline_zone' is distinct from tz or coalesce(p.params->>'deadline_clock','') !~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$') then return null;end if;
 -- The whole exact one-off identity must have one actual completed source.
 -- Do not select between multiple historical completions, even if one is
 -- outside the review range or a different date has already been corrected.
 select count(*)::integer into matches from public.task_occurrences o where o.user_id=uid and o.task_id::text=p.params->>'task_id' and o.status='done';
 if matches<>1 then return null;end if;
 select o.* into candidate from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid and t.kind='one_off'
 where o.user_id=uid and o.task_id::text=p.params->>'task_id' and o.status='done';
 if not found or candidate.completed_at is null or candidate.completed_at<p.starts_at or (p.ends_at is not null and candidate.completed_at>p.ends_at)
   or candidate.occurrence_date not between today-30 and today-2
   or (candidate.completed_at at time zone tz)::date is distinct from candidate.occurrence_date then return null;end if;
 if not exists(select 1 from public.day_closures d where d.user_id=uid and d.date=candidate.occurrence_date and d.tasks_done>0) then return null;end if;
 if exists(select 1 from public.task_history_corrections c where c.user_id=uid and c.occurrence_id=candidate.id) then return null;end if;
 if exists(select 1 from public.promise_results r join public.promises other on other.id=r.promise_id and other.user_id=uid
   where r.user_id=uid and r.result_date=candidate.occurrence_date and other.check_type='task_linked') then return null;end if;
 if goal='deadline' then
  cutoff:=lifequest_private.task_wall_instant(candidate.occurrence_date,(p.params->>'deadline_clock')::time,tz);
  if cutoff is null or cutoff<=p.starts_at or candidate.completed_at>cutoff then return null;end if;
 end if;
 return jsonb_build_object('owner_id',uid,'promise_id',pid,'review_day',today,'zone',tz,'task_id',candidate.task_id,
   'occurrence_id',candidate.id,'source_day',candidate.occurrence_date,'completed_at',candidate.completed_at,'task_title',p.params->>'task_title','rule',goal);
end;$$;
revoke all on function lifequest_private.missed_one_off_promise_candidate(uuid,text,date,uuid) from public,anon,authenticated,service_role;

create function public.review_missed_one_off_promise(expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_day then raise exception 'calendar_changed' using errcode='22023';end if;
 if not exists(select 1 from public.promises p where p.user_id=uid and p.id=expected_promise) then raise exception 'promise_not_found' using errcode='42501';end if;
 return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'today',today,'zone',tz,
   'candidate',lifequest_private.missed_one_off_promise_candidate(uid,tz,today,expected_promise));
end;$$;
revoke all on function public.review_missed_one_off_promise(uuid,text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.review_missed_one_off_promise(uuid,text,date,uuid) to authenticated;

create function public.confirm_missed_one_off_promise(expected_owner uuid,expected_zone text,expected_day date,
 expected_promise uuid,p_request_id uuid,p_evidence jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();candidate jsonb;saved public.promise_results%rowtype;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_evidence) is distinct from 'object' then raise exception 'review_required' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 -- A lost success can be checked after a day/zone change. It may never
 -- change the original review or act on another promise or owner.
 select * into saved from public.promise_results where user_id=uid and id=p_request_id;
 if found then
  if saved.promise_id is distinct from expected_promise or saved.recovery_evidence is distinct from p_evidence
    or p_evidence->>'review_day' is distinct from expected_day::text or p_evidence->>'zone' is distinct from expected_zone
  then raise exception 'request_identity_changed' using errcode='23505';end if;
  return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'request_id',p_request_id,'outcome','saved','result',to_jsonb(saved));
 end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 candidate:=lifequest_private.missed_one_off_promise_candidate(uid,expected_zone,expected_day,expected_promise);
 if candidate is null or candidate is distinct from p_evidence then
  return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'request_id',p_request_id,'outcome','changed');end if;
 insert into public.promise_results(id,user_id,promise_id,result_date,result,trust_delta,recovery_evidence)
 values(p_request_id,uid,expected_promise,(candidate->>'source_day')::date,'kept',0,candidate) returning * into saved;
 update public.promises set status='kept' where user_id=uid and id=expected_promise and status='active';
 if not found then raise exception 'promise_changed' using errcode='40001';end if;
 return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'request_id',p_request_id,'outcome','saved','result',to_jsonb(saved));
end;$$;
revoke all on function public.confirm_missed_one_off_promise(uuid,text,date,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.confirm_missed_one_off_promise(uuid,text,date,uuid,uuid,jsonb) to authenticated;
