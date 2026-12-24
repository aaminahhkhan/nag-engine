-- Older positive-only task promise recovery. The ordinary daily/weekly
-- evaluator stays authoritative for yesterday and the latest finished week.
-- This endpoint does not invent missed days, grant retroactive Trust, or
-- change the continuing contract, task, closure, or wallet.
create function lifequest_private.missed_repeating_promise_candidate(uid uuid,tz text,today date,pid uuid,period_end date)
returns jsonb language plpgsql stable set search_path='' as $$
declare
 p public.promises%rowtype; t public.tasks%rowtype; closure public.day_closures%rowtype;
 goal text; start_day date; checked_day date; expected_days jsonb; target integer;
 cutoff timestamptz; total integer; done integer; unknown integer; matched integer;
 candidate_rows jsonb:='[]'; closures jsonb:='[]'; rows_on_day jsonb; rule_details jsonb;
begin
 if period_end is null or not isfinite(period_end) or period_end not between today-30 and today-2 then return null;end if;
 select * into p from public.promises where user_id=uid and id=pid and status='active' and check_type='task_linked';
 if not found then return null;end if;
 goal:=coalesce(p.params->>'task_goal','all');
 if goal not in ('all','count','selected','deadline','weekly') then return null;end if;
 -- Do not occupy a still-eligible normal weekly evaluation.
 if goal='weekly' and (extract(isodow from period_end)::integer<>7
   or period_end>=(today-1)-(extract(isodow from today-1)::integer%7)) then return null;end if;
 if not exists(select 1 from public.day_closures where user_id=uid and date=period_end) then return null;end if;
 if exists(select 1 from public.promise_results r join public.promises other on other.id=r.promise_id and other.user_id=uid
  where r.user_id=uid and r.result_date=period_end and other.check_type='task_linked') then return null;end if;
 if p.starts_at is null or (p.starts_at at time zone tz)::date>period_end
  or (p.ends_at is not null and (p.ends_at at time zone tz)::date<=period_end) then return null;end if;
 start_day:=period_end;
 if goal in ('selected','deadline','weekly') then
  if p.params->>'task_kind' is distinct from 'routine'
    or coalesce(p.params->>'task_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or coalesce(length(btrim(p.params->>'task_title')),0) not between 1 and 200 then return null;end if;
  select * into t from public.tasks where user_id=uid and id=(p.params->>'task_id')::uuid and kind='routine' and archived_at is null;
  if not found then return null;end if;
  expected_days:=public._lifequest_routine_days(t.recurrence->'days');
  if expected_days is null then return null;end if;
  target:=1;
  if goal='weekly' then
   if p.params->>'week_zone' is distinct from tz or coalesce(p.params->>'min_tasks','') !~ '^[1-7]$'
    or coalesce(p.params->>'start_day','') !~ '^\d{4}-\d{2}-\d{2}$'
    or expected_days is distinct from public._lifequest_routine_days(p.params->'week_days') then return null;end if;
   start_day:=greatest(period_end-6,(p.params->>'start_day')::date,(p.starts_at at time zone tz)::date);
   target:=(p.params->>'min_tasks')::integer;
   if start_day>period_end or (select count(*) from generate_series(start_day::timestamp,period_end::timestamp,interval '1 day') d
     where expected_days @> jsonb_build_array(extract(isodow from d)::integer))<target then return null;end if;
  elsif not expected_days @> jsonb_build_array(extract(isodow from period_end)::integer) then return null;
  end if;
  if goal='deadline' then
   if p.params->>'deadline_zone' is distinct from tz or coalesce(p.params->>'deadline_clock','') !~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$' then return null;end if;
   cutoff:=lifequest_private.task_wall_instant(period_end,(p.params->>'deadline_clock')::time,tz);
   if cutoff is null or cutoff<=p.starts_at then return null;end if;
  end if;
  rule_details:=jsonb_build_object('task_id',t.id,'task_title',p.params->>'task_title','days',expected_days,
    'routine_start',coalesce(t.routine_start_date,(t.created_at at time zone tz)::date),
    'deadline_clock',case when goal='deadline' then p.params->>'deadline_clock' else null end,
    'weekly_start',case when goal='weekly' then p.params->>'start_day' else null end);
 elsif goal='count' then
  if coalesce(p.params->>'min_tasks','') !~ '^[0-9]{1,2}$' or (p.params->>'min_tasks')::integer not between 1 and 25 then return null;end if;
  target:=(p.params->>'min_tasks')::integer;
  rule_details:=null;
 else
  rule_details:=null;
 end if;

 for checked_day in select d::date from generate_series(start_day::timestamp,period_end::timestamp,interval '1 day') d
  where goal<>'weekly' or expected_days @> jsonb_build_array(extract(isodow from d)::integer)
 loop
  if goal in ('selected','deadline','weekly') and checked_day<coalesce(t.routine_start_date,(t.created_at at time zone tz)::date) then return null;end if;
  select * into closure from public.day_closures where user_id=uid and date=checked_day;
  if not found or (closure.created_at at time zone tz)::date<=checked_day or closure.created_at>public._now() then return null;end if;
  -- The closed total and done count must still agree. A later deletion,
  -- reconstructed occurrence or partial read cannot manufacture evidence.
  select count(*)::integer,count(*) filter(where o.status='done')::integer
    into total,done from public.task_occurrences o join public.tasks x on x.id=o.task_id and x.user_id=uid
    where o.user_id=uid and o.occurrence_date=checked_day;
  if total<>closure.tasks_total or done<>closure.tasks_done or total>100 or total<1 then return null;end if;
  -- No self-reported correction is promoted into proof. A corrected matched
  -- row makes this review unavailable, even if the current status is done.
  if exists(select 1 from public.task_history_corrections c join public.task_occurrences o on o.id=c.occurrence_id and o.user_id=uid
   where c.user_id=uid and o.occurrence_date=checked_day and (goal not in ('selected','deadline','weekly') or o.task_id=t.id)) then return null;end if;
  select count(*)::integer,count(*) filter(where o.status='done' and o.completed_at is null)::integer,
   coalesce(jsonb_agg(jsonb_build_object('occurrence_id',o.id,'task_id',o.task_id,'task_title',x.title,'day',o.occurrence_date,
     'completed_at',o.completed_at) order by o.completed_at,o.id)
    filter(where o.status='done' and o.completed_at is not null and o.completed_at>=p.starts_at
     and (p.ends_at is null or o.completed_at<=p.ends_at) and (o.completed_at at time zone tz)::date=checked_day
     and o.completed_at<=closure.created_at and (cutoff is null or o.completed_at<=cutoff)),'[]'::jsonb)
   into matched,unknown,rows_on_day
  from public.task_occurrences o join public.tasks x on x.id=o.task_id and x.user_id=uid
  where o.user_id=uid and o.occurrence_date=checked_day and (goal not in ('selected','deadline','weekly') or o.task_id=t.id);
  if unknown<>0 or (goal in ('selected','deadline','weekly') and matched<>1) then return null;end if;
  if exists(select 1 from jsonb_array_elements(rows_on_day) r where coalesce(length(btrim(r->>'task_title')),0) not between 1 and 200) then return null;end if;
  if goal='all' then
   target:=total;
   if jsonb_array_length(rows_on_day)<>target then return null;end if;
  end if;
  candidate_rows:=candidate_rows||rows_on_day;
  closures:=closures||jsonb_build_array(jsonb_build_object('day',checked_day,'total',closure.tasks_total,'done',closure.tasks_done,'closed_at',closure.created_at));
 end loop;
 if target is null or jsonb_array_length(candidate_rows)<target or jsonb_array_length(candidate_rows)>100
   or jsonb_array_length(closures)=0 then return null;end if;
 return jsonb_build_object('kind','repeating_task','owner_id',uid,'promise_id',pid,'review_day',today,'zone',tz,
  'source_start',start_day,'source_day',period_end,'rule',goal,'target',target,'completed',jsonb_array_length(candidate_rows),
  'contract_start',p.starts_at,'contract_end',p.ends_at,'rule_details',rule_details,'closures',closures,'completions',candidate_rows);
end;$$;
revoke all on function lifequest_private.missed_repeating_promise_candidate(uuid,text,date,uuid,date) from public,anon,authenticated,service_role;

create function public.list_missed_repeating_promise_dates(expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); candidate jsonb; items jsonb:='[]';source date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 if not exists(select 1 from public.promises where user_id=uid and id=expected_promise) then raise exception 'promise_not_found' using errcode='42501';end if;
 -- Only dates with an actual closed snapshot can produce a candidate.
 for source in select date from public.day_closures where user_id=uid and date between expected_day-30 and expected_day-2 order by date desc
 loop
  candidate:=lifequest_private.missed_repeating_promise_candidate(uid,expected_zone,expected_day,expected_promise,source);
  if candidate is not null then
   items:=items||jsonb_build_array(jsonb_build_object('source_start',candidate->'source_start','source_day',candidate->'source_day',
   'rule',candidate->'rule','target',candidate->'target','completed',candidate->'completed'));
  end if;
 end loop;
 return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'today',expected_day,'zone',expected_zone,'dates',items);
end;$$;
revoke all on function public.list_missed_repeating_promise_dates(uuid,text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.list_missed_repeating_promise_dates(uuid,text,date,uuid) to authenticated;

create function public.review_missed_repeating_promise(expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid,p_source_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 if not exists(select 1 from public.promises where user_id=uid and id=expected_promise) then raise exception 'promise_not_found' using errcode='42501';end if;
 return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'today',expected_day,'zone',expected_zone,
  'source_day',p_source_day,'candidate',lifequest_private.missed_repeating_promise_candidate(uid,expected_zone,expected_day,expected_promise,p_source_day));
end;$$;
revoke all on function public.review_missed_repeating_promise(uuid,text,date,uuid,date) from public,anon,authenticated,service_role;
grant execute on function public.review_missed_repeating_promise(uuid,text,date,uuid,date) to authenticated;

create function public.confirm_missed_repeating_promise(expected_owner uuid,expected_zone text,expected_day date,
 expected_promise uuid,p_request_id uuid,p_evidence jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();candidate jsonb;saved public.promise_results%rowtype;source date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_evidence) is distinct from 'object' or p_evidence->>'kind' is distinct from 'repeating_task'
   or coalesce(p_evidence->>'source_day','') !~ '^\d{4}-\d{2}-\d{2}$' or octet_length(p_evidence::text)>100000 then
  raise exception 'review_required' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into saved from public.promise_results where user_id=uid and id=p_request_id;
 if found then
  if saved.promise_id is distinct from expected_promise or saved.recovery_evidence is distinct from p_evidence
    or p_evidence->>'review_day' is distinct from expected_day::text or p_evidence->>'zone' is distinct from expected_zone
  then raise exception 'request_identity_changed' using errcode='23505';end if;
  return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'request_id',p_request_id,'outcome','saved','result',to_jsonb(saved));
 end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 source:=(p_evidence->>'source_day')::date;
 candidate:=lifequest_private.missed_repeating_promise_candidate(uid,expected_zone,expected_day,expected_promise,source);
 if candidate is null or candidate is distinct from p_evidence then
  return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'request_id',p_request_id,'outcome','changed');end if;
 insert into public.promise_results(id,user_id,promise_id,result_date,result,trust_delta,recovery_evidence)
 values(p_request_id,uid,expected_promise,source,'kept',0,candidate) returning * into saved;
 return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'request_id',p_request_id,'outcome','saved','result',to_jsonb(saved));
end;$$;
revoke all on function public.confirm_missed_repeating_promise(uuid,text,date,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.confirm_missed_repeating_promise(uuid,text,date,uuid,uuid,jsonb) to authenticated;
