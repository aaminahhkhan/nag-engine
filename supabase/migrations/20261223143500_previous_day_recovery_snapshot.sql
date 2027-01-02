-- Recovery reads only already-saved task occurrences. It does not backfill,
-- evaluate, close days, alter streaks or change task status. Use invoker RLS.
create function public.recovery_day_snapshot(expected_owner uuid, expected_zone text, requested_day date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
 uid uuid:=auth.uid();
 tz text;
 today date;
 saved_rows jsonb;
 closed boolean;
begin
 if uid is null then raise exception 'authentication_required' using errcode='42501';end if;
 if uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
  raise exception 'calendar_changed' using errcode='22023';
 end if;
 today:=(public._now() at time zone tz)::date;
 if requested_day is null or requested_day not between today-7 and today-1 then
  raise exception 'day_outside_recovery' using errcode='22023';
 end if;
 select coalesce(jsonb_agg(to_jsonb(s) order by s.id),'[]'::jsonb) into saved_rows
 from (
  select o.id,o.task_id,o.status::text as status,t.title,t.kind::text as kind,
    (t.id is null or t.archived_at is not null) as unavailable
  from public.task_occurrences o
  left join public.tasks t on t.id=o.task_id and t.user_id=uid
  where o.user_id=uid and o.occurrence_date=requested_day
  order by o.id limit 1001
 ) s;
 if jsonb_array_length(saved_rows)>1000 then raise exception 'recovery_too_many_records' using errcode='22023';end if;
 select exists(select 1 from public.day_closures c where c.user_id=uid and c.date=requested_day) into closed;
 return jsonb_build_object('owner_id',uid,'profile_day',today,'profile_timezone',tz,'day',requested_day,'closed',closed,'rows',saved_rows);
end;$$;
revoke all on function public.recovery_day_snapshot(uuid,text,date) from public,anon,authenticated;
grant execute on function public.recovery_day_snapshot(uuid,text,date) to authenticated;
