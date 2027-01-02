-- Explicit future-day view, with virtual routine commitments rather than
-- materializing occurrences or changing reward-bearing task history.
create function public.future_study_slot_snapshot(expected_owner uuid, expected_zone text, expected_day date,target_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); tz text; today date; now_at timestamptz:=public._now(); saved_rows jsonb;
begin
 if uid is null or uid is distinct from expected_owner then
  raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
  raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(now_at at time zone tz)::date;
 if today is distinct from expected_day or target_day is null or not isfinite(target_day) or target_day<=today or target_day>today+6 then
  raise exception 'calendar_changed' using errcode='22023';end if;
 if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=target_day) then
  raise exception 'day_closed' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(s) order by s.id),'[]'::jsonb) into saved_rows
 from (
  select o.id::text as id, o.occurrence_date as day,left(o.planned_clock::text,5) as clock,o.scheduled_at as at,t.duration_min as minutes
  from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid and t.archived_at is null
  where o.user_id=uid and o.status='pending' and o.occurrence_date between target_day-1 and target_day
    and (o.planned_clock is not null or o.scheduled_at is not null)
  union all
  select 'routine:'||t.id::text||':'||d.day::text,d.day,left(t.schedule_time::text,5),lifequest_private.task_wall_instant(d.day,t.schedule_time,tz),t.duration_min
  from public.tasks t cross join (values(target_day-1),(target_day)) d(day)
  where t.user_id=uid and t.kind='routine' and t.archived_at is null and t.schedule_time is not null
   and d.day>=today and d.day>=coalesce(t.routine_start_date,(t.created_at at time zone tz)::date)
   and exists(select 1 from pg_catalog.jsonb_array_elements_text(case when pg_catalog.jsonb_typeof(t.recurrence->'days')='array' then t.recurrence->'days' else '[]'::jsonb end) days(n) where days.n=extract(isodow from d.day)::integer::text)
   and not exists(select 1 from public.task_occurrences o where o.user_id=uid and o.task_id=t.id and o.occurrence_date=d.day)
   and not exists(select 1 from public.day_closures c where c.user_id=uid and c.date=d.day)
  order by id limit 1001
 ) s;
 if jsonb_array_length(saved_rows)>1000 then raise exception 'too_many_commitments' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'today',today,'day',target_day,'zone',tz,'at',now_at,'tasks',saved_rows);
end;$$;
revoke all on function public.future_study_slot_snapshot(uuid,text,date,date) from public,anon,authenticated;
grant execute on function public.future_study_slot_snapshot(uuid,text,date,date) to authenticated;
