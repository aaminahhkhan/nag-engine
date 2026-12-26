-- Read-only continuation of actual saved one-off occurrences. Include
-- two preceding dates: an elapsed 24h interval can cross a short DST day.
-- No projections, skipped entries, archived tasks or materialization.
create function public.later_one_off_continuations(expected_owner uuid,expected_zone text,expected_today date,
 selected_day date,after_day date default null,after_id uuid default null,expected_fingerprint text default null)
returns jsonb language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare uid uuid:=auth.uid();tz text;today date;boundary timestamptz;payload jsonb;fingerprint text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select p.timezone into tz from public.profiles p where p.user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz)
 then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today or selected_day is null or not isfinite(selected_day) or selected_day not between today+7 and today+365
 then raise exception 'calendar_changed' using errcode='22023';end if;
 if (after_id is null)<>(after_day is null) or (after_id is null)<>(expected_fingerprint is null)
 or after_day is not null and after_day not between selected_day-2 and selected_day-1
 or expected_fingerprint is not null and expected_fingerprint !~ '^[0-9a-f]{32}$'
 then raise exception 'invalid_cursor' using errcode='22023';end if;
 boundary:=lifequest_private.creation_wall_instant_known_zone(selected_day,'00:00'::time,tz);
 with candidates as materialized (
  select t.id task_id,o.occurrence_date as "day",t.title,t.effort,t.important,t.duration_min minutes,
   o.id occurrence_id,o.status::text status,o.planned_clock clock,o.scheduled_at starts_at,o.clock_override
  from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid and t.kind='one_off' and t.archived_at is null
  where o.user_id=uid and o.occurrence_date between selected_day-2 and selected_day-1 and o.status::text<>'skipped'
 ), exact as materialized (
  select c.*,c.starts_at+make_interval(mins=>c.minutes) ends_at,
    (boundary is not null and c.starts_at is not null and c.minutes between 1 and 1440 and c.clock is not null
     and c.clock<'24:00'::time and (c.starts_at at time zone tz)::date=c.day and (c.starts_at at time zone tz)::time=c.clock) as verified
  from candidates c
 ), crossing as materialized (
  select * from exact e where e.verified and e.starts_at<boundary and e.ends_at>boundary
 ), info as (
  select (select count(*) from exact e where e.verified is not true) unresolved,
   (select coalesce(string_agg(to_jsonb(c)::text,E'\n' order by c.day,c.task_id),'') from crossing c) contents,
   (after_id is null or exists(select 1 from crossing c where c.day=after_day and c.task_id=after_id)) cursor_exists
 ), page as (
  select * from crossing c where after_id is null or (c.day,c.task_id)>(after_day,after_id) order by c.day,c.task_id limit 21
 ), numbered as (select p.*,row_number() over(order by p.day,p.task_id) rn from page p)
 select jsonb_build_object('owner_id',uid,'zone',tz,'today',today,'day',selected_day,'after_day',after_day,'after_id',after_id,
 'unresolved',i.unresolved,'fingerprint',md5(jsonb_build_array('one-off-continuations',uid,tz,today,selected_day,boundary,i.contents,i.unresolved)::text),'cursor_exists',i.cursor_exists,
 'has_more',(select count(*)>20 from numbered),
 'rows',(select coalesce(jsonb_agg(jsonb_build_object('task_id',p.task_id,'day',p.day,'title',p.title,'effort',p.effort,'important',p.important,'minutes',p.minutes,
 'kind',case when p.clock_override then 'exception' else 'saved' end,
 'occurrence_id',p.occurrence_id,'status',p.status,'clock',left(p.clock::text,5),'at',p.starts_at,'end_at',p.ends_at)
 order by p.day,p.task_id) filter(where p.rn<=20),'[]'::jsonb) from numbered p))
 into payload from info i;
 fingerprint:=payload->>'fingerprint';
 if not (payload->>'cursor_exists')::boolean or expected_fingerprint is not null and expected_fingerprint is distinct from fingerprint
 then raise exception 'page_changed' using errcode='40001';end if;
 return payload-'cursor_exists';
end;$$;
revoke all on function public.later_one_off_continuations(uuid,text,date,date,date,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.later_one_off_continuations(uuid,text,date,date,date,uuid,text) to authenticated;
