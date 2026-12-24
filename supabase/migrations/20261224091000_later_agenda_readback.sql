-- Read the actual saved long-range one-off occurrences without seeding days,
-- routine instances, alerts or rewards. One bounded page per request.
create function public.later_agenda_snapshot(expected_owner uuid,expected_zone text,expected_today date,
 start_day date,end_day date,after_day date default null,after_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;rows jsonb;more boolean;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select p.timezone into tz from public.profiles p where p.user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
   raise exception 'calendar_changed' using errcode='22023';
 end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today or start_day is null or end_day is null or not isfinite(start_day) or not isfinite(end_day)
    or start_day not between today+7 and today+365 or end_day not between start_day and least(start_day+29,today+365)
 then raise exception 'calendar_changed' using errcode='22023';end if;
 if (after_day is null)<>(after_id is null) then raise exception 'invalid_cursor' using errcode='22023';end if;
 if after_id is not null and (after_day not between start_day and end_day or not exists(
   select 1 from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid and t.kind='one_off' and t.archived_at is null
   where o.user_id=uid and o.id=after_id and o.occurrence_date=after_day)) then raise exception 'page_changed' using errcode='40001';end if;
 with candidates as(
  select o.id,t.id task_id,o.occurrence_date as "day",t.title,t.effort,t.important,t.duration_min minutes,
   o.status::text status,left(o.planned_clock::text,5) clock,o.scheduled_at as "at"
  from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid and t.kind='one_off' and t.archived_at is null
  where o.user_id=uid and o.occurrence_date between start_day and end_day
   and (after_id is null or (o.occurrence_date,o.id)>(after_day,after_id))
  order by o.occurrence_date,o.id limit 21
 ), numbered as(select c.*,row_number() over(order by c."day",c.id) rn from candidates c)
 select coalesce(jsonb_agg(to_jsonb(n)-'rn' order by n."day",n.id) filter(where n.rn<=20),'[]'::jsonb),count(*)>20 into rows,more from numbered n;
 return jsonb_build_object('owner_id',uid,'today',today,'zone',tz,'start',start_day,'end',end_day,'after_day',after_day,'after_id',after_id,'rows',rows,'has_more',more);
end;$$;
revoke all on function public.later_agenda_snapshot(uuid,text,date,date,date,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.later_agenda_snapshot(uuid,text,date,date,date,date,uuid) to authenticated;
