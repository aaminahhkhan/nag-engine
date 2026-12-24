-- Project the affected active occurrences, not every unchanged routine
-- occurrence. Preserve actual individual clock overrides and today's clock.
create function lifequest_private.routine_edit_projection(uid uuid,tz text,today date,t public.tasks,
 new_days jsonb,new_clock time,new_duration integer)
returns jsonb language sql stable security definer set search_path='' set timezone='UTC' as $$
 with boundary as (
  select greatest(today+1,coalesce(t.routine_start_date,(t.created_at at time zone tz)::date)) as first_day,
    coalesce(t.routine_start_date,(t.created_at at time zone tz)::date) as original_start
 ), dates as (
  select first_day+i as day from boundary cross join generate_series(0,364) i
  where new_days @> jsonb_build_array(extract(isodow from first_day+i)::integer)
  union all select today from boundary where new_duration is distinct from t.duration_min and original_start<=today
 ), affected as (
  select d.day,
    case when d.day=today or (o.id is not null and (o.clock_override or new_clock is not distinct from t.schedule_time or o.xp_awarded<>0 or o.coins_awarded<>0))
      then case when o.id is null then t.schedule_time else o.planned_clock end else new_clock end as clock,
    case when d.day=today or (o.id is not null and (o.clock_override or new_clock is not distinct from t.schedule_time or o.xp_awarded<>0 or o.coins_awarded<>0))
      then case when o.id is null then lifequest_private.creation_wall_instant_known_zone(d.day,t.schedule_time,tz) else o.scheduled_at end
      else lifequest_private.creation_wall_instant_known_zone(d.day,new_clock,tz) end as starts
  from dates d left join public.task_occurrences o on o.task_id=t.id and o.user_id=uid and o.occurrence_date=d.day
  where not exists(select 1 from public.day_closures c where c.user_id=uid and c.date=d.day)
    and (o.id is null or o.status='pending')
    and (d.day<>today or o.id is not null or public._lifequest_routine_days(t.recurrence->'days') @> jsonb_build_array(extract(isodow from today)::integer))
    and (new_duration is distinct from t.duration_min
      or (d.day>today and (o.id is null and not (public._lifequest_routine_days(t.recurrence->'days') @> jsonb_build_array(extract(isodow from d.day)::integer))
       or (new_clock is distinct from t.schedule_time and (o.id is null or not o.clock_override and o.xp_awarded=0 and o.coins_awarded=0)))))
 )
 select coalesce(jsonb_agg(jsonb_build_object('day',day,'clock',clock::text,'at',starts) order by day),'[]'::jsonb)
 from affected where clock is not null or starts is not null
$$;
revoke all on function lifequest_private.routine_edit_projection(uuid,text,date,public.tasks,jsonb,time,integer) from public,anon,authenticated,service_role;

create function lifequest_private.routine_edit_conflict(uid uuid,tz text,today date,tid uuid,projected jsonb,duration integer,new_days jsonb,new_clock time)
returns date language sql stable security definer set search_path='' as $$
 with proposal as materialized (
  select (p->>'day')::date as day,(p->>'at')::timestamptz as starts,(p->>'at')::timestamptz+make_interval(mins=>coalesce(duration,1)) as ends,
   (((p->>'at')::timestamptz+make_interval(mins=>coalesce(duration,1))-interval '1 microsecond') at time zone tz)::date as end_day
  from jsonb_array_elements(projected) p where p->>'at' is not null
 ), actual as materialized (
  select o.occurrence_date as day,o.scheduled_at as starts,case when t.id=tid then coalesce(duration,1) else t.duration_min end as minutes
  from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid and t.archived_at is null
  where o.user_id=uid and o.status='pending'
    and (t.id<>tid or not exists(select 1 from jsonb_array_elements(projected) q where (q->>'day')::date=o.occurrence_date)
      and (o.occurrence_date=today or o.occurrence_date>today and new_days @> jsonb_build_array(extract(isodow from o.occurrence_date)::integer)))
    and o.occurrence_date between (select min(day)-2 from proposal) and (select max(end_day) from proposal)
    and (o.planned_clock is not null or o.scheduled_at is not null)
    and not exists(select 1 from public.day_closures c where c.user_id=uid and c.date=o.occurrence_date)
 ), virtual_task as materialized (
  select t.id,case when t.id=tid then new_clock else t.schedule_time end schedule_time,
    case when t.id=tid then coalesce(duration,1) else t.duration_min end duration_min,
    case when t.id=tid then greatest(today+1,coalesce(t.routine_start_date,(t.created_at at time zone tz)::date)) else coalesce(t.routine_start_date,(t.created_at at time zone tz)::date) end as begins,
    case when t.id=tid then new_days else t.recurrence->'days' end weekdays, null::date as last_day
  from public.tasks t where t.user_id=uid and t.kind='routine' and t.archived_at is null and (case when t.id=tid then new_clock else t.schedule_time end) is not null
  union all
  select t.id,t.schedule_time,coalesce(duration,1),today,jsonb_build_array(extract(isodow from today)::integer),today
  from public.tasks t where t.id=tid and t.user_id=uid and t.archived_at is null and t.schedule_time is not null
   and coalesce(t.routine_start_date,(t.created_at at time zone tz)::date)<=today
   and public._lifequest_routine_days(t.recurrence->'days') @> jsonb_build_array(extract(isodow from today)::integer)
 ), collisions as (
  select p.day from proposal p join actual a on a.day between p.day-2 and p.end_day
   where (a.starts is null and a.day>=p.day-1) or (a.starts<p.ends and ((a.minutes is null and a.day>=p.day-1) or a.starts+make_interval(mins=>a.minutes)>p.starts))
  union all
  select p.day from proposal p cross join lateral generate_series(-2,p.end_day-p.day) i
   join virtual_task t on p.day+i>=greatest(today,t.begins) and (t.last_day is null or p.day+i<=t.last_day)
    and exists(select 1 from jsonb_array_elements_text(case when jsonb_typeof(t.weekdays)='array' then t.weekdays else '[]'::jsonb end) w(v) where w.v=extract(isodow from p.day+i)::integer::text)
   cross join lateral (select lifequest_private.creation_wall_instant_known_zone(p.day+i,t.schedule_time,tz) as starts) f
   where (t.id<>tid or not exists(select 1 from jsonb_array_elements(projected) q where (q->>'day')::date=p.day+i))
     and not exists(select 1 from public.task_occurrences o where o.user_id=uid and o.task_id=t.id and o.occurrence_date=p.day+i)
     and not exists(select 1 from public.day_closures c where c.user_id=uid and c.date=p.day+i)
     and ((f.starts is null and i>=-1) or (f.starts<p.ends and ((t.duration_min is null and i>=-1) or f.starts+make_interval(mins=>t.duration_min)>p.starts)))
  union all
  select p.day from proposal p join proposal q on q.day>p.day and p.starts<q.ends and q.starts<p.ends
 )
 select min(day) from collisions
$$;
revoke all on function lifequest_private.routine_edit_conflict(uuid,text,date,uuid,jsonb,integer,jsonb,time) from public,anon,authenticated,service_role;

-- The device can inspect only the exact affected occurrence clocks of its
-- own routine. A projection fingerprint binds the subsequent private review
-- to the same clocks; no private commitment data ever reaches this RPC.
create function public.review_routine_edit_projection(expected_owner uuid,expected_zone text,expected_today date,p_review jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();t public.tasks%rowtype;s jsonb:=p_review->'series';clock time;duration integer;days jsonb;projected jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if not exists(select 1 from public.profiles p where p.user_id=uid and p.timezone=expected_zone and
 (public._now() at time zone p.timezone)::date=expected_today) then return jsonb_build_object('outcome','calendar_changed');end if;
 select * into t from public.tasks where id=(s->>'id')::uuid and user_id=uid and kind='routine' and archived_at is null;
 if not found or s is distinct from jsonb_build_object('id',t.id,'revision',t.offline_revision,'start',t.routine_start_date,
 'title',t.title,'effort',t.effort,'important',t.important,'duration',t.duration_min,'clock',t.schedule_time::text,
 'days',public._lifequest_routine_days(t.recurrence->'days')) then return jsonb_build_object('outcome','series_changed');end if;
 days:=public._lifequest_routine_days(p_review->'days');duration:=(p_review->>'duration')::integer;
 if days is null or days is distinct from p_review->'days' or (duration is not null and duration not between 1 and 1440)
  or (p_review->'clock'<>'null'::jsonb and (jsonb_typeof(p_review->'clock') is distinct from 'string' or coalesce(p_review->>'clock','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
 then raise exception 'invalid_series_review' using errcode='22023';end if;
 clock:=case when p_review->>'clock'=left(t.schedule_time::text,5) then t.schedule_time else (p_review->>'clock')::time end;
 projected:=lifequest_private.routine_edit_projection(uid,expected_zone,expected_today,t,days,clock,duration);
 return jsonb_build_object('outcome','review','owner_id',uid,'day',expected_today,'zone',expected_zone,'task_id',t.id,
 'revision',t.offline_revision,'proposal',p_review-'projection_token'-'conflict_policy','rows',projected,'token',md5(projected::text));
end;$$;
revoke all on function public.review_routine_edit_projection(uuid,text,date,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.review_routine_edit_projection(uuid,text,date,jsonb) to authenticated;

create or replace function public.save_reviewed_task_creation(expected_owner uuid,expected_zone text,expected_today date,
 p_request_id uuid,p_review jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();identity jsonb;old public.reviewed_task_creation_receipts%rowtype;
 t public.tasks%rowtype;s jsonb;tid uuid;clock time;days jsonb;duration integer;effort smallint;outcome text;result jsonb;projected jsonb;conflict_day date;
begin
 if not coalesce(p_review?'series',false) then
  return lifequest_private._save_reviewed_task_creation_base(expected_owner,expected_zone,expected_today,p_request_id,p_review);
 end if;
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_review) is distinct from 'object' then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 identity:=jsonb_build_object('zone',expected_zone,'today',expected_today,'task',p_review);
 select * into old from public.reviewed_task_creation_receipts where user_id=uid and request_id=p_request_id;
 if found then
  if old.review is distinct from identity then raise exception 'request_identity_changed' using errcode='23505';end if;
  return old.result;
 end if;
 if not exists(select 1 from public.profiles p where p.user_id=uid and p.timezone=expected_zone and
  (public._now() at time zone p.timezone)::date=expected_today) then
  return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','calendar_changed');
 end if;
 s:=p_review->'series';
 if (select count(*) from jsonb_object_keys(p_review))<>(8+case when p_review?'projection_token' then 1 else 0 end+case when p_review?'conflict_policy' then 1 else 0 end) or not p_review?&array['series','title','kind','effort','important','duration','clock','days']
   or jsonb_typeof(s) is distinct from 'object' or not s?&array['id','revision','start','title','effort','important','duration','clock','days']
   or (select count(*) from jsonb_object_keys(s))<>9
   or (p_review?'projection_token') is distinct from (p_review?'conflict_policy')
   or (p_review?'projection_token' and (coalesce(p_review->>'projection_token','') !~ '^[0-9a-f]{32}$' or coalesce(p_review->>'conflict_policy','') not in ('check','allow')))
   or p_review->>'kind' is distinct from 'routine'
   or jsonb_typeof(p_review->'title') is distinct from 'string' or length(btrim(p_review->>'title')) not between 1 and 120
   or jsonb_typeof(p_review->'effort') is distinct from 'number' or coalesce(p_review->>'effort','') !~ '^[1-5]$'
   or jsonb_typeof(p_review->'important') is distinct from 'boolean'
   or (p_review->'duration'<>'null'::jsonb and (jsonb_typeof(p_review->'duration') is distinct from 'number' or coalesce(p_review->>'duration','') !~ '^[0-9]{1,4}$'))
   or (p_review->'clock'<>'null'::jsonb and (jsonb_typeof(p_review->'clock') is distinct from 'string' or coalesce(p_review->>'clock','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
 then raise exception 'invalid_series_review' using errcode='22023';end if;
 tid:=(s->>'id')::uuid;duration:=(p_review->>'duration')::integer;effort:=(p_review->>'effort')::smallint;
 if duration is not null and duration not between 1 and 1440 then raise exception 'invalid_duration' using errcode='22023';end if;
 days:=public._lifequest_routine_days(p_review->'days');
 if days is null or days is distinct from p_review->'days' then raise exception 'invalid_days' using errcode='22023';end if;
 select * into t from public.tasks where id=tid and user_id=uid and kind='routine' and archived_at is null for update;
 if not found or s is distinct from jsonb_build_object('id',t.id,'revision',t.offline_revision,'start',t.routine_start_date,
  'title',t.title,'effort',t.effort,'important',t.important,'duration',t.duration_min,'clock',t.schedule_time::text,
  'days',public._lifequest_routine_days(t.recurrence->'days')) then
  outcome:='series_changed';
 else
  -- Preserve seconds in legacy clocks when the displayed minute is unchanged.
  clock:=case when p_review->>'clock'=left(t.schedule_time::text,5) then t.schedule_time else (p_review->>'clock')::time end;
  if p_review?'projection_token' then
   projected:=lifequest_private.routine_edit_projection(uid,expected_zone,expected_today,t,days,clock,duration);
   if md5(projected::text) is distinct from p_review->>'projection_token' then outcome:='series_changed';
   elsif p_review->>'conflict_policy'='check' then
    conflict_day:=lifequest_private.routine_edit_conflict(uid,expected_zone,expected_today,tid,projected,duration,days,clock);
    if conflict_day is not null then outcome:='conflict';end if;
   end if;
  end if;
  if outcome is null then
  outcome:=lifequest_private._calendar_base_edit_reviewed_routine_clock(tid,
   jsonb_build_object('title',t.title,'effort',t.effort,'important',t.important,'duration_min',t.duration_min,
      'days',public._lifequest_routine_days(t.recurrence->'days'),'clock',t.schedule_time::text),
   expected_zone,expected_today,p_review->>'title',effort,(p_review->>'important')::boolean,duration,days,clock);
  if outcome='stale' then outcome:='series_changed';end if;
  end if;
 end if;
 result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome',outcome,'review',identity);
 if outcome='conflict' then result:=result||jsonb_build_object('conflict_day',conflict_day);end if;
 if outcome='saved' then
  result:=result||jsonb_build_object('task_id',tid,'occurrence_id',null);
  perform public.log_event(p_request_id,'task_edited',jsonb_build_object('task_id',tid),'agenda',null);
 end if;
 insert into public.reviewed_task_creation_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
 return result;
end;$$;
revoke all on function public.save_reviewed_task_creation(uuid,text,date,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_reviewed_task_creation(uuid,text,date,uuid,jsonb) to authenticated;
