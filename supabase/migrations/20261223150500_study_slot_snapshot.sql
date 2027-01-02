-- One read-only statement snapshot of owner-visible pending commitments.
-- Local study slots are written only to the current device after explicit review.
create function public.study_slot_snapshot(expected_owner uuid, expected_zone text, expected_day date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
 uid uuid:=auth.uid(); tz text; today date; now_at timestamptz:=public._now(); saved_rows jsonb;
begin
 if uid is null or uid is distinct from expected_owner then
  raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
  raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(now_at at time zone tz)::date;
 if today is distinct from expected_day then raise exception 'calendar_changed' using errcode='22023';end if;
 if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=today) then
  raise exception 'day_closed' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(s) order by s.id),'[]'::jsonb) into saved_rows
 from (
  select o.id, o.occurrence_date as day, left(o.planned_clock::text,5) as clock, o.scheduled_at as at, t.duration_min as minutes
  from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid and t.archived_at is null
  where o.user_id=uid and o.status='pending' and o.occurrence_date between today-1 and today
    and (o.planned_clock is not null or o.scheduled_at is not null)
  order by o.id limit 1001
 ) s;
 if jsonb_array_length(saved_rows)>1000 then raise exception 'too_many_commitments' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'day',today,'zone',tz,'at',now_at,'tasks',saved_rows);
end;$$;
revoke all on function public.study_slot_snapshot(uuid,text,date) from public,anon,authenticated;
grant execute on function public.study_slot_snapshot(uuid,text,date) to authenticated;
