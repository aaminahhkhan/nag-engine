-- One bounded, read-only aggregate for the 23 later dates in X's 30-day
-- overview. Daily routine pages remain the exact detailed source. Counts
-- distinguish projected starts, saved occurrences and unresolved series;
-- nothing is generated, marked, scheduled, or rewarded.
create function public.month_routine_summary(expected_owner uuid,expected_zone text,expected_today date)
returns jsonb language plpgsql stable security invoker set search_path='' set timezone='UTC' as $$
declare uid uuid:=auth.uid();tz text;today date;result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select p.timezone into tz from public.profiles p where p.user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz)
 then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;

 -- Match the existing later_routine_day validity rules, including malformed
 -- legacy days. Keep the revoked normalization helper private: the invoker
 -- uses only its own RLS-visible task/occurrence/closure records.
 with routines as materialized (
  select t.id,t.routine_start_date start_day,
   case when pg_catalog.jsonb_typeof(t.recurrence->'days')='array' then
    case when pg_catalog.jsonb_array_length(t.recurrence->'days') between 1 and 7
      and not exists(select 1 from pg_catalog.jsonb_array_elements(t.recurrence->'days') v(day)
         where pg_catalog.jsonb_typeof(v.day)<>'number' or v.day::text !~ '^[1-7]$')
    then t.recurrence->'days' end
   end days
  from public.tasks t
  where t.user_id=uid and t.kind='routine' and t.archived_at is null
 ), calendar as materialized (
  select today+n as plan_day,exists(select 1 from public.day_closures c where c.user_id=uid and c.date=today+n) closed
  from pg_catalog.generate_series(7,29) n
 ), counts as (
  select d.plan_day,
   count(*) filter(where r.id is not null and o.id is null and r.start_day is not null and r.start_day<=d.plan_day
      and r.days @> jsonb_build_array(extract(isodow from d.plan_day)::int) and not d.closed) planned,
   count(o.id) saved,
   count(o.id) filter(where o.clock_override) exceptions,
   count(*) filter(where r.id is not null and o.id is null and (r.start_day is null or r.days is null)) unresolved
  from calendar d left join routines r on true
  left join public.task_occurrences o on o.user_id=uid and o.task_id=r.id and o.occurrence_date=d.plan_day
  group by d.plan_day
 )
 select jsonb_build_object('owner_id',uid,'zone',tz,'today',today,
   'start_day',today+7,'end_day',today+29,
   'days',jsonb_agg(jsonb_build_object('day',c.plan_day,'planned',c.planned,'saved',c.saved,'exceptions',c.exceptions,'unresolved',c.unresolved) order by c.plan_day))
 into result from counts c;
 return result;
end;$$;
revoke all on function public.month_routine_summary(uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.month_routine_summary(uuid,text,date) to authenticated;
