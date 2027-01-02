-- Factual review of unrecorded past dates. This read never runs the promise
-- evaluator, applies Trust retroactively, or writes a promise result.
create function public.review_promise_recent_evidence(
 expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); tz text; today date; checked_at timestamptz:=public._now();
 p public.promises%rowtype; goal text; mode text; first_day date; last_day date;
 period_end date; period_start date; boundary date; step integer; n integer; i integer;
 rows jsonb:='[]'; kind text; observed integer; completed integer; unknown_count integer; target integer;
 cutoff timestamptz; latest_window_end timestamptz; routine_days jsonb; expected_slots integer;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(checked_at at time zone tz)::date;
 if today is distinct from expected_day then raise exception 'calendar_changed' using errcode='22023';end if;
 select * into p from public.promises where user_id=uid and id=expected_promise;
 if not found then raise exception 'promise_not_found' using errcode='42501';end if;
 goal:=coalesce(p.params->>'task_goal','all');
 mode:=case when p.check_type='task_linked' and goal='weekly' then 'weekly'
            when p.check_type in ('task_linked','prayer_linked','vow') then 'daily' else 'none' end;
 first_day:=(p.starts_at at time zone tz)::date;
 -- A partial ending date is not an unrecorded full period after ending.
 last_day:=least(today-1,coalesce((p.ends_at at time zone tz)::date-1,today-1));
 if p.status in ('kept','broken') then
  select max(result_date) into boundary from public.promise_results where user_id=uid and promise_id=p.id;
  if boundary is null then mode:='none';else last_day:=least(last_day,boundary);end if;
 end if;
 if mode='weekly' then
  if coalesce(p.params->>'start_day','') !~ '^\d{4}-\d{2}-\d{2}$' then mode:='none';
  else first_day:=greatest(first_day,(p.params->>'start_day')::date);end if;
  -- Sunday is eligible only after the full date has passed.
  last_day:=last_day-(extract(isodow from last_day)::integer%7);
 end if;
 if mode<>'none' then
  n:=case when mode='weekly' then 4 else 14 end;
  step:=case when mode='weekly' then 7 else 1 end;
  for i in 0..n-1 loop
   period_end:=last_day-i*step;
   if period_end<first_day then exit;end if;
   period_start:=greatest(first_day,period_end-step+1);
   if exists(select 1 from public.promise_results r where r.user_id=uid and r.promise_id=p.id and r.result_date=period_end) then continue;end if;
   observed:=null;completed:=null;unknown_count:=null;target:=null;expected_slots:=null;cutoff:=null;kind:='not_available';
   if p.check_type='vow' then
    kind:='voluntary';
   elsif p.check_type='task_linked' then
    if goal='weekly' then
     routine_days:=public._lifequest_routine_days(p.params->'week_days');
     if p.params->>'week_zone' is distinct from tz or routine_days is null
       or coalesce(p.params->>'min_tasks','') !~ '^[1-7]$'
       or not exists(select 1 from public.tasks t where t.user_id=uid and t.id::text=p.params->>'task_id'
         and t.archived_at is null and t.kind='routine' and public._lifequest_routine_days(t.recurrence->'days')=routine_days)
     then kind:='rule_changed';
     else
      target:=(p.params->>'min_tasks')::integer;
      select count(*)::integer into expected_slots from pg_catalog.generate_series(period_start::timestamp,period_end::timestamp,interval '1 day') d
      where extract(isodow from d)::integer in (select x::integer from pg_catalog.jsonb_array_elements_text(routine_days) x);
      if expected_slots<target then kind:='not_due';target:=null;expected_slots:=null;
      else kind:='task_records';end if;
     end if;
    elsif goal='deadline' then
     if p.params->>'deadline_zone' is distinct from tz or coalesce(p.params->>'deadline_clock','') !~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9]$' then kind:='rule_changed';
     else
      cutoff:=lifequest_private.task_wall_instant(period_end,(p.params->>'deadline_clock')::time,tz);
      if cutoff is null then kind:='rule_changed';
      elsif cutoff<=p.starts_at then kind:='not_due';
      else kind:='task_records';target:=1;end if;
     end if;
    elsif goal='selected' then kind:='task_records';target:=1;
    elsif goal='count' and coalesce(p.params->>'min_tasks','') ~ '^[0-9]{1,2}$' and (p.params->>'min_tasks')::integer between 1 and 25 then
     kind:='task_records';target:=(p.params->>'min_tasks')::integer;
    elsif goal='all' then kind:='task_records';
    else kind:='rule_changed';end if;
    if kind='task_records' then
     select count(*)::integer,
       count(*) filter(where o.status='done' and o.completed_at is not null and o.completed_at>=p.starts_at and (cutoff is null or o.completed_at<=cutoff))::integer,
       count(*) filter(where o.status='done' and o.completed_at is null)::integer
     into observed,completed,unknown_count
     from public.task_occurrences o
     where o.user_id=uid and o.occurrence_date between period_start and period_end
       and (o.completed_at is null or o.completed_at>=p.starts_at)
       and (goal not in ('selected','deadline','weekly') or o.task_id::text=p.params->>'task_id')
       and (goal<>'weekly' or extract(isodow from o.occurrence_date)::integer in (select x::integer from pg_catalog.jsonb_array_elements_text(routine_days) x));
     -- Zero matching saved records is not evidence that anything was due.
     if observed=0 then kind:='no_records';target:=null;expected_slots:=null;observed:=null;completed:=null;unknown_count:=null;end if;
    end if;
   elsif p.check_type='prayer_linked' then
    if coalesce(p.params->>'prayer_goal','all') not in ('all','selected')
       or (p.params->>'prayer_goal'='selected' and (coalesce(p.params->>'prayer','') not in ('fajr','dhuhr','asr','maghrib','isha') or coalesce(p.params->>'timing','') not in ('marked','in_window'))) then
     kind:='rule_changed';
    else
     target:=case when p.params->>'prayer_goal'='selected' then 1 else 5 end;
     select count(*)::integer,
       count(*) filter(where po.status='done' and po.marked_at is not null and po.marked_at>=po.window_start
         and po.marked_at<=checked_at and (coalesce(p.params->>'timing','marked')<>'in_window' or (po.within_window=true and po.marked_at<=po.window_end)))::integer,
       count(*) filter(where po.status='done' and (po.marked_at is null or po.marked_at<po.window_start or po.marked_at>checked_at or (p.params->>'timing'='in_window' and po.within_window is distinct from (po.marked_at<=po.window_end))))::integer,
       max(po.window_end)
     into observed,completed,unknown_count,latest_window_end
     from public.prayer_occurrences po
     where po.user_id=uid and po.occurrence_date=period_end and po.window_start>=p.starts_at
       and (coalesce(p.params->>'prayer_goal','all')<>'selected' or po.prayer=p.params->>'prayer');
     if observed=0 then kind:='no_records';target:=null;observed:=null;completed:=null;unknown_count:=null;
     elsif latest_window_end>checked_at then kind:='window_open';target:=null;observed:=null;completed:=null;unknown_count:=null;
     else kind:='prayer_records';end if;
    end if;
   end if;
   rows:=rows||jsonb_build_array(jsonb_build_object('start_day',period_start,'end_day',period_end,'kind',kind,
      'observed',observed,'completed',completed,'unknown',unknown_count,'target',target,'expected_slots',expected_slots));
  end loop;
 end if;
 return jsonb_build_object('owner_id',uid,'promise_id',p.id,'today',today,'zone',tz,'mode',mode,'rows',rows);
end;$$;
revoke all on function public.review_promise_recent_evidence(uuid,text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.review_promise_recent_evidence(uuid,text,date,uuid) to authenticated;
