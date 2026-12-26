-- Exact selected-day routine plans. This read never creates an occurrence,
-- schedules an alert or changes rewards. Saved exceptions precede predictions.
create function public.later_routine_day(expected_owner uuid,expected_zone text,expected_today date,
 selected_day date,after_id uuid default null,expected_fingerprint text default null)
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare uid uuid:=auth.uid();tz text;today date;payload jsonb;fingerprint text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select p.timezone into tz from public.profiles p where p.user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz)
 then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today or selected_day is null or not isfinite(selected_day) or selected_day not between today+7 and today+365
 then raise exception 'calendar_changed' using errcode='22023';end if;
 if (after_id is null)<>(expected_fingerprint is null) or expected_fingerprint is not null and expected_fingerprint !~ '^[0-9a-f]{32}$'
 then raise exception 'invalid_cursor' using errcode='22023';end if;
 with sources as materialized (
 select t.id task_id,t.title,t.effort,t.important,t.duration_min minutes,t.routine_start_date start_day,
  public._lifequest_routine_days(t.recurrence->'days') days,t.schedule_time base_clock,t.offline_revision revision,
  o.id occurrence_id,o.status::text status,o.planned_clock,o.scheduled_at,o.clock_override
 from public.tasks t left join public.task_occurrences o on o.user_id=uid and o.task_id=t.id and o.occurrence_date=selected_day
 where t.user_id=uid and t.kind='routine' and t.archived_at is null
 ), candidates as materialized (
 select s.task_id,s.title,s.effort,s.important,s.minutes,s.revision,s.occurrence_id,s.status,
  case when s.occurrence_id is null then s.base_clock else s.planned_clock end clock,
  s.scheduled_at,s.clock_override,s.start_day,s.days
 from sources s
 where s.occurrence_id is not null or (
  s.start_day is not null and s.start_day<=selected_day and s.days @> jsonb_build_array(extract(isodow from selected_day)::int)
  and not exists(select 1 from public.day_closures c where c.user_id=uid and c.date=selected_day)
 )
 ), info as (
 select (select count(*) from sources s where s.occurrence_id is null and (s.start_day is null or s.days is null)) unresolved,
 (select coalesce(string_agg(to_jsonb(c)::text,E'\n' order by c.task_id),'') from candidates c) contents,
 (after_id is null or exists(select 1 from candidates c where c.task_id=after_id)) cursor_exists
 ), page as (
 select * from candidates c where after_id is null or c.task_id>after_id order by c.task_id limit 21
 ), numbered as (select p.*,row_number() over(order by p.task_id) rn from page p)
 select jsonb_build_object('owner_id',uid,'zone',tz,'today',today,'day',selected_day,'after_id',after_id,
 'unresolved',i.unresolved,'fingerprint',md5(jsonb_build_array(uid,tz,today,selected_day,i.contents,i.unresolved)::text),'cursor_exists',i.cursor_exists,
 'has_more',(select count(*)>20 from numbered),
 'rows',(select coalesce(jsonb_agg(jsonb_build_object('task_id',p.task_id,'day',selected_day,'title',p.title,'effort',p.effort,'important',p.important,'minutes',p.minutes,
 'kind',case when p.occurrence_id is null then 'plan' when p.clock_override then 'exception' else 'saved' end,
 'occurrence_id',p.occurrence_id,'status',p.status,'clock',left(p.clock::text,5),
 'at',case when p.occurrence_id is not null then p.scheduled_at else lifequest_private.creation_wall_instant_known_zone(selected_day,p.clock,tz) end)
 order by p.task_id) filter(where p.rn<=20),'[]'::jsonb) from numbered p))
 into payload from info i;
 fingerprint:=payload->>'fingerprint';
 if not (payload->>'cursor_exists')::boolean or expected_fingerprint is not null and expected_fingerprint is distinct from fingerprint
 then raise exception 'page_changed' using errcode='40001';end if;
 return payload-'cursor_exists';
end;$$;
revoke all on function public.later_routine_day(uuid,text,date,date,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.later_routine_day(uuid,text,date,date,uuid,text) to authenticated;
