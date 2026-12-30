-- Bounded read-only future routine calendar. Saved occurrences (including
-- individual clock overrides) take precedence over the current repeat plan.
-- No occurrence generation, corrections, alerts, rewards or grants to rows.
create function public.routine_schedule_snapshot(expected_owner uuid,expected_zone text,expected_today date,
 routine_id uuid,expected_revision uuid,window_days integer)
returns jsonb language plpgsql stable security invoker set search_path='' set timezone='UTC' as $$
declare uid uuid:=auth.uid();tz text;today date;routine public.tasks%rowtype;result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if window_days is null or window_days not in (7,14,30) or routine_id is null or expected_revision is null then raise exception 'invalid_routine_schedule' using errcode='22023';end if;
 select p.timezone into tz from public.profiles p where p.user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 select * into routine from public.tasks t where t.user_id=uid and t.id=routine_id and t.kind='routine' and t.archived_at is null and t.offline_revision=expected_revision;
 if not found then raise exception 'routine_changed' using errcode='22023';end if;
 with calendar as (select today+n as d from pg_catalog.generate_series(0,window_days-1) n)
 select jsonb_agg(jsonb_build_object('day',calendar.d,'closed',exists(select 1 from public.day_closures c where c.user_id=uid and c.date=calendar.d),
  'occurrence_id',o.id,'status',o.status,'planned_clock',o.planned_clock::text,'scheduled_at',o.scheduled_at,'clock_override',o.clock_override) order by calendar.d) into result
 from calendar
 left join public.task_occurrences o on o.user_id=uid and o.task_id=routine.id and o.occurrence_date=calendar.d;
 return jsonb_build_object('owner_id',uid,'today',today,'zone',tz,'task_id',routine.id,'revision',routine.offline_revision,
  'title',routine.title,'window_days',window_days,'start_day',routine.routine_start_date,'repeat_days',routine.recurrence->'days',
  'base_clock',routine.schedule_time::text,'minutes',routine.duration_min,'days',result);
end;$$;
revoke all on function public.routine_schedule_snapshot(uuid,text,date,uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.routine_schedule_snapshot(uuid,text,date,uuid,uuid,integer) to authenticated;
