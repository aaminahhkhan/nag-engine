-- Compare an immutable saved result with the CURRENT retained task records
-- and latest personal reports, without evaluating or changing the promise.
-- Personal history corrections are not canonical reward-bearing evidence.
create function public.review_saved_task_promise_records(
 expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid,
 expected_result_id uuid,expected_result text,expected_delta integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); p public.promises%rowtype; r public.promise_results%rowtype;
 goal text; first_day date; cutoff timestamptz; routine_days jsonb; target integer;
 scope_status text:='available'; evidence jsonb:='[]'; source_task uuid;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 select * into p from public.promises where user_id=uid and id=expected_promise and check_type='task_linked';
 if not found then raise exception 'task_promise_required' using errcode='42501';end if;
 select * into r from public.promise_results where user_id=uid and promise_id=p.id and id=expected_result_id;
 if not found or r.result is distinct from expected_result or r.trust_delta is distinct from expected_delta
  or r.result_date>=expected_day then raise exception 'result_changed' using errcode='22023';end if;
 first_day:=r.result_date;
 goal:=coalesce(p.params->>'task_goal','all');
 if goal not in ('all','count','selected','deadline','weekly') or p.starts_at is null then scope_status:='rule_unavailable';end if;
 if goal in ('selected','deadline','weekly') then
  if coalesce(p.params->>'task_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then scope_status:='rule_unavailable';else source_task:=(p.params->>'task_id')::uuid;end if;
  target:=1;
 end if;
 if goal='count' then
  if coalesce(p.params->>'min_tasks','') !~ '^[0-9]{1,2}$' then scope_status:='rule_unavailable';
  else target:=(p.params->>'min_tasks')::integer;if target not between 1 and 25 then scope_status:='rule_unavailable';target:=null;end if;end if;
 elsif goal='weekly' then
  routine_days:=public._lifequest_routine_days(p.params->'week_days');
  if p.params->>'week_zone' is distinct from expected_zone or routine_days is null
    or extract(isodow from r.result_date)::integer<>7
    or coalesce(p.params->>'start_day','') !~ '^\d{4}-\d{2}-\d{2}$'
    or coalesce(p.params->>'min_tasks','') !~ '^[1-7]$'
  then scope_status:='rule_unavailable';
  else
   begin first_day:=greatest(r.result_date-6,(p.params->>'start_day')::date); exception when datetime_field_overflow or invalid_datetime_format then scope_status:='rule_unavailable';end;
   target:=(p.params->>'min_tasks')::integer;
   if first_day>r.result_date then scope_status:='rule_unavailable';first_day:=r.result_date;end if;
  end if;
 elsif goal='deadline' then
  if p.params->>'deadline_zone' is distinct from expected_zone or coalesce(p.params->>'deadline_clock','') !~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$'
  then scope_status:='rule_unavailable';
  else cutoff:=lifequest_private.task_wall_instant(r.result_date,(p.params->>'deadline_clock')::time,expected_zone);
   if cutoff is null or cutoff<=p.starts_at then scope_status:='rule_unavailable';end if;
  end if;
 end if;
 if scope_status='available' then
  -- Limit the combined exact identities before returning any data. Include
  -- retained correction rows even if the underlying task has since vanished.
  with ids as (
   select o.id from public.task_occurrences o where o.user_id=uid and o.occurrence_date between first_day and r.result_date
    and (source_task is null or o.task_id=source_task)
    and (goal<>'weekly' or routine_days @> jsonb_build_array(extract(isodow from o.occurrence_date)::integer))
   union
   select c.occurrence_id from public.task_history_corrections c where c.user_id=uid and c.source_day between first_day and r.result_date
    and (source_task is null or c.task_id=source_task)
    and (goal<>'weekly' or routine_days @> jsonb_build_array(extract(isodow from c.source_day)::integer))
   limit 101
  ), compared as (
   select coalesce(o.occurrence_date,c.source_day) as day,ids.id,
    jsonb_build_object('occurrence_id',ids.id,'task_id',coalesce(o.task_id,c.task_id),'day',coalesce(o.occurrence_date,c.source_day),
     'title',coalesce(t.title,c.reviewed_title),'title_source',case when t.title is not null then 'current' when c.reviewed_title is not null then 'personal_report' else 'unavailable' end,
     'canonical_status',o.status,'completed_at',o.completed_at,
     'evidence',case when o.id is null then 'source_unavailable' when o.status<>'done' then 'not_completed' when o.completed_at is null then 'unknown_time'
      when o.completed_at<p.starts_at then 'before_promise' when cutoff is not null and o.completed_at>cutoff then 'after_cutoff'
      else 'saved_completion' end,
     'personal_report',case when c.id is null then null else jsonb_build_object('revision',c.revision,'recorded_at',c.created_at,
       'reviewed_title',c.reviewed_title,'original_status',c.original_status,'reported_status',c.reported_status) end) as row
   from ids left join public.task_occurrences o on o.user_id=uid and o.id=ids.id
    and o.occurrence_date between first_day and r.result_date and (source_task is null or o.task_id=source_task)
    and (goal<>'weekly' or routine_days @> jsonb_build_array(extract(isodow from o.occurrence_date)::integer))
   left join public.tasks t on t.user_id=uid and t.id=o.task_id
   left join lateral(select x.* from public.task_history_corrections x where x.user_id=uid and x.occurrence_id=ids.id
    and x.source_day between first_day and r.result_date and (source_task is null or x.task_id=source_task)
    and (o.id is null or (x.task_id=o.task_id and x.source_day=o.occurrence_date))
    order by x.revision desc limit 1) c on true
  ) select coalesce(jsonb_agg(row order by day,id),'[]') into evidence from compared;
  if jsonb_array_length(evidence)>100 then scope_status:='too_many';evidence:='[]';
  elsif jsonb_array_length(evidence)=0 then scope_status:='no_records';end if;
 end if;
 return jsonb_build_object('owner_id',uid,'promise_id',p.id,'result_id',r.id,'result_date',r.result_date,
  'original_result',r.result,'original_delta',r.trust_delta,'review_day',expected_day,'zone',expected_zone,
  'rule',case when goal in ('all','count','selected','deadline','weekly') then goal else 'unknown' end,'start_day',first_day,'end_day',r.result_date,'scope_status',scope_status,'target',target,
  'cutoff',cutoff,'source_task_id',source_task,'contract_start',p.starts_at,'rows',evidence);
end;$$;
revoke all on function public.review_saved_task_promise_records(uuid,text,date,uuid,uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.review_saved_task_promise_records(uuid,text,date,uuid,uuid,text,integer) to authenticated;
