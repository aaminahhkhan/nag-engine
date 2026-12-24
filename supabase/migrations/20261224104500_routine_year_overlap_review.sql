-- One-year bounded overlap review. The outer canonical function already
-- authenticated the actor and validated the exact IANA zone and first clock.
-- Avoid re-enumerating pg_timezone_names for every virtual clock.
create function lifequest_private.creation_wall_instant_known_zone(p_day date,p_clock time,p_zone text)
returns timestamptz language plpgsql stable set search_path='' as $$
declare wall timestamp;candidate timestamptz;alternative timestamptz;probe timestamptz;
begin
 if p_day is null or not isfinite(p_day) or p_clock is null or p_clock>='24:00'::time then return null;end if;
 wall:=p_day+p_clock;candidate:=pg_catalog.timezone(p_zone,wall);
 if pg_catalog.timezone(p_zone,candidate)<>wall then return null;end if;
 foreach probe in array array[candidate-interval '1 day',candidate+interval '1 day'] loop
  alternative:=pg_catalog.timezone('UTC',wall-(pg_catalog.timezone(p_zone,probe)-pg_catalog.timezone('UTC',probe)));
  if alternative<>candidate and pg_catalog.timezone(p_zone,alternative)=wall then return null;end if;
 end loop;
 return candidate;
end;$$;
revoke all on function lifequest_private.creation_wall_instant_known_zone(date,time,text) from public,anon,authenticated,service_role;

create function lifequest_private.routine_year_conflict(uid uuid,tz text,today date,target date,days jsonb,clock time,duration integer)
returns boolean language sql stable security definer set search_path='' as $$
 with candidate as materialized (
  select target+i as day,lifequest_private.creation_wall_instant_known_zone(target+i,clock,tz) as starts
  from generate_series(0,364) i
  where exists(select 1 from jsonb_array_elements_text(days) w(v) where w.v=extract(isodow from target+i)::integer::text)
 ), proposed as materialized (
  select day,starts,starts+make_interval(mins=>coalesce(duration,1)) as ends,
    ((starts+make_interval(mins=>coalesce(duration,1))-interval '1 microsecond') at time zone tz)::date as end_day
  from candidate where starts is not null
 ), actual as materialized (
  select o.occurrence_date as day,o.scheduled_at as starts,t.duration_min as minutes
  from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid and t.archived_at is null
  where o.user_id=uid and o.status='pending' and o.occurrence_date between target-2 and target+366
    and (o.planned_clock is not null or o.scheduled_at is not null)
    and not exists(select 1 from public.day_closures c where c.user_id=uid and c.date=o.occurrence_date)
 ), virtual_task as materialized (
  select t.id,t.schedule_time,t.duration_min,coalesce(t.routine_start_date,(t.created_at at time zone tz)::date) as begins,
    t.recurrence->'days' as weekdays
  from public.tasks t where t.user_id=uid and t.kind='routine' and t.archived_at is null and t.schedule_time is not null
    and coalesce(t.routine_start_date,(t.created_at at time zone tz)::date)<=target+366
 )
 select exists(
    select 1 from proposed p join actual a on a.day between p.day-2 and p.end_day
    where (a.starts is null and a.day>=p.day-1)
       or (a.starts<p.ends and ((a.minutes is null and a.day>=p.day-1) or a.starts+make_interval(mins=>a.minutes)>p.starts))
  ) or exists(
   select 1 from proposed p
   cross join lateral generate_series(-2,p.end_day-p.day) i
   join virtual_task t on p.day+i>=greatest(today,t.begins)
    and exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(t.weekdays)='array' then t.weekdays else '[]'::jsonb end) w(v)
      where w.v=extract(isodow from p.day+i)::integer::text)
   cross join lateral (select lifequest_private.creation_wall_instant_known_zone(p.day+i,t.schedule_time,tz) as starts) f
   where not exists(select 1 from public.task_occurrences o where o.user_id=uid and o.task_id=t.id and o.occurrence_date=p.day+i)
    and not exists(select 1 from public.day_closures c where c.user_id=uid and c.date=p.day+i)
    and ((f.starts is null and i>=-1)
       or (f.starts<p.ends and ((t.duration_min is null and i>=-1) or f.starts+make_interval(mins=>t.duration_min)>p.starts)))
  )
$$;
revoke all on function lifequest_private.routine_year_conflict(uuid,text,date,date,jsonb,time,integer) from public,anon,authenticated,service_role;

create or replace function public.save_reviewed_task_creation(expected_owner uuid,expected_zone text,expected_today date,
 p_request_id uuid,p_review jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); old public.reviewed_task_creation_receipts%rowtype;
 identity jsonb; result jsonb; title text; kind text; effort smallint; important boolean;
 duration integer; clock time; target date; days jsonb; first_day date; instant timestamptz;
 tid uuid; oid uuid; n timestamptz; review_day date; starts_at timestamptz; ends_at timestamptz; policy text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_review) is distinct from 'object' then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 identity:=jsonb_build_object('zone',expected_zone,'today',expected_today,'task',p_review);
 select * into old from public.reviewed_task_creation_receipts r where r.user_id=uid and r.request_id=p_request_id;
 if found then
   if old.review is distinct from identity then raise exception 'request_identity_changed' using errcode='23505';end if;
   return old.result;
 end if;
 -- Check the receipt first: midnight, travel and elapsed reminders must not
 -- hide a committed task from a client recovering its original request.
 if not exists(select 1 from public.profiles p where p.user_id=uid and p.timezone=expected_zone
   and (public._now() at time zone p.timezone)::date=expected_today) then
   return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','calendar_changed');
 end if;
 if (select count(*) from jsonb_object_keys(p_review))<>(7+case when p_review ? 'target_day' then 1 else 0 end+case when p_review ? 'conflict_policy' then 1 else 0 end) or not p_review ?& array['title','kind','effort','important','duration','clock','days']
   or (p_review ? 'conflict_policy' and (jsonb_typeof(p_review->'conflict_policy') is distinct from 'string' or coalesce(p_review->>'conflict_policy','') not in ('check','allow')))
   or jsonb_typeof(p_review->'title') is distinct from 'string'
   or length(btrim(p_review->>'title')) not between 1 and 120
   or coalesce(p_review->>'kind','') not in ('one_off','routine')
   or jsonb_typeof(p_review->'effort') is distinct from 'number' or coalesce(p_review->>'effort','') !~ '^[1-5]$'
   or jsonb_typeof(p_review->'important') is distinct from 'boolean'
   or (p_review->'duration'<>'null'::jsonb and (jsonb_typeof(p_review->'duration') is distinct from 'number' or coalesce(p_review->>'duration','') !~ '^[0-9]{1,4}$'))
   or (p_review->'clock'<>'null'::jsonb and (jsonb_typeof(p_review->'clock') is distinct from 'string' or coalesce(p_review->>'clock','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
 then raise exception 'invalid_review' using errcode='22023';end if;
 title:=btrim(p_review->>'title');kind:=p_review->>'kind';effort:=(p_review->>'effort')::smallint;
 important:=(p_review->>'important')::boolean;duration:=(p_review->>'duration')::integer;clock:=(p_review->>'clock')::time;
 if duration is not null and duration not between 1 and 1440 then raise exception 'invalid_duration' using errcode='22023';end if;
 n:=public._now();policy:=p_review->>'conflict_policy';
 target:=expected_today;
 if p_review ? 'target_day' then
   if jsonb_typeof(p_review->'target_day') is distinct from 'string' or coalesce(p_review->>'target_day','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'invalid_target_date' using errcode='22023';end if;
   target:=(p_review->>'target_day')::date;
   if not isfinite(target) or target not between expected_today and expected_today+365 then
    return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','date_unavailable');
   end if;
 end if;
 if kind='one_off' then
   if p_review->'days'<>'null'::jsonb then raise exception 'invalid_recurrence' using errcode='22023';end if;
   if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=target) then
      return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','day_closed');
   end if;
   first_day:=target;
 else
   days:=p_review->'days';
   if jsonb_typeof(days) is distinct from 'array' then raise exception 'invalid_recurrence' using errcode='22023';end if;
   if jsonb_array_length(days) not between 1 and 7 or exists(select 1 from jsonb_array_elements(days) d(v) where jsonb_typeof(d.v)<>'number' or d.v::text !~ '^[1-7]$')
     or (select count(distinct v) from jsonb_array_elements(days) d(v))<>jsonb_array_length(days) then raise exception 'invalid_recurrence' using errcode='22023';end if;
   select min(target+i) into first_day from generate_series(0,6) i
    where exists(select 1 from jsonb_array_elements_text(days) d(v) where d.v=extract(isodow from target+i)::integer::text);
 end if;
 if clock is not null then
   instant:=lifequest_private.task_wall_instant(first_day,clock,expected_zone);
   if instant is null or instant<=n then
      return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','clock_unavailable');
   end if;
   -- Reject an ambiguous or nonexistent wall time in the first reviewed
   -- week; future DST changes remain handled by the routine clock safeguards.
   if kind='routine' and exists(select 1 from generate_series(0,6) i
      where exists(select 1 from jsonb_array_elements_text(days) d(v) where d.v=extract(isodow from target+i)::integer::text)
        and lifequest_private.task_wall_instant(target+i,clock,expected_zone) is null) then
      return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','clock_unavailable');
   end if;
 end if;
 -- Current interactive callers opt into explicit overlap review. Legacy
 -- seven/eight-field requests remain valid for exact pre-existing clients.
 if clock is not null and policy='check' and kind='one_off' then
  for review_day in select target
  loop
   starts_at:=lifequest_private.task_wall_instant(review_day,clock,expected_zone);
   ends_at:=starts_at+make_interval(mins=>coalesce(duration,1));
   if exists(select 1 from lifequest_private.agenda_plan_rows(uid,expected_zone,expected_today,review_day) f
      where (f.clock is not null or f."at" is not null) and (f."at" is null or (f."at"<ends_at and (f.minutes is null or f."at"+make_interval(mins=>f.minutes)>starts_at))))
     or (((ends_at-interval '1 microsecond') at time zone expected_zone)::date>review_day and exists(
      select 1 from lifequest_private.agenda_plan_rows(uid,expected_zone,expected_today,review_day+1) f
      where f.day=review_day+1 and (f.clock is not null or f."at" is not null) and (f."at" is null or (f."at"<ends_at and (f.minutes is null or f."at"+make_interval(mins=>f.minutes)>starts_at)))))
   then
    result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','conflict','review',identity);
    insert into public.reviewed_task_creation_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
    return result;
   end if;
  end loop;
 end if;
 -- After the original first-week wall-clock guard, compare all exact
 -- valid projected starts to actual/virtual busy intervals. A later invalid
 -- proposed DST clock is still handled by per-occurrence clock review.
 if kind='routine' and clock is not null and policy='check' and
    lifequest_private.routine_year_conflict(uid,expected_zone,expected_today,target,days,clock,duration) then
   result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','conflict','review',identity);
   insert into public.reviewed_task_creation_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
   return result;
 end if;
 select c.task_id,c.occurrence_id into tid,oid from lifequest_private._calendar_base_create_task(title,kind,effort,important,clock,duration,
    case when kind='routine' then jsonb_build_object('days',days) else null end,case when kind='one_off' then target else null end) c;
 if kind='routine' and p_review ? 'target_day' then
  update public.tasks set routine_start_date=target where id=tid and user_id=uid;
 end if;
 result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','saved','task_id',tid,'occurrence_id',oid,'review',identity);
 insert into public.reviewed_task_creation_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
 return result;
end;$$;

