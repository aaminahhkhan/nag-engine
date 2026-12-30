-- A read-only exact routine history, no generation of absent occurrences.
-- The repo has a migration stamped ahead of the CLI's current UTC clock;
-- keep this migration ordered after the existing saved-task search.
create function public.routine_history_snapshot(expected_owner uuid,expected_zone text,expected_today date,
 routine_id uuid,expected_revision uuid,window_days integer)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;routine public.tasks%rowtype;result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if window_days is null or window_days not in (7,14,30) or routine_id is null or expected_revision is null then raise exception 'invalid_routine_history' using errcode='22023';end if;
 select p.timezone into tz from public.profiles p where p.user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 select * into routine from public.tasks t where t.user_id=uid and t.id=routine_id and t.kind='routine' and t.archived_at is null and t.offline_revision=expected_revision;
 if not found then raise exception 'routine_changed' using errcode='22023';end if;
 with calendar as (select today-window_days+1+n as d from pg_catalog.generate_series(0,window_days-1) n)
 select jsonb_agg(jsonb_build_object('day',calendar.d,'occurrence_id',o.id,
  'status',o.status,'corrected_status',c.reported_status) order by calendar.d) into result
 from calendar
 left join public.task_occurrences o on o.user_id=uid and o.task_id=routine.id and o.occurrence_date=calendar.d
 left join lateral (select h.reported_status from public.task_history_corrections h where h.user_id=uid and h.task_id=routine.id
  and h.occurrence_id=o.id and h.source_day=calendar.d and calendar.d<today order by h.revision desc limit 1) c on true;
 return jsonb_build_object('owner_id',uid,'today',today,'zone',tz,'task_id',routine.id,'revision',routine.offline_revision,
  'title',routine.title,'window_days',window_days,'days',result);
end;$$;
revoke all on function public.routine_history_snapshot(uuid,text,date,uuid,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.routine_history_snapshot(uuid,text,date,uuid,uuid,integer) to authenticated;
