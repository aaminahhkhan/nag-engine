-- A read-only date snapshot, followed by an indivisible reviewed assignment of
-- existing untimed one-off tasks. No task creation, completion, reward, or
-- private local study/health/rest material is uploaded with the batch.
create function lifequest_private.agenda_plan_rows(uid uuid,tz text,today date,target date)
returns table(id text,task_id uuid,title text,day date,clock text,"at" timestamptz,minutes integer,kind text,important boolean,locked boolean,virtual boolean)
language sql stable security definer set search_path='' as $$
 select o.id::text,t.id,t.title,o.occurrence_date,left(o.planned_clock::text,5),o.scheduled_at,t.duration_min,t.kind::text,t.important,
  exists(select 1 from public.task_locks l where l.user_id=uid and l.task_id=t.id and l.locked_until>public._now()),false
 from public.task_occurrences o join public.tasks t on t.user_id=uid and t.id=o.task_id and t.archived_at is null
 where o.user_id=uid and o.status='pending' and o.occurrence_date between target-1 and target
  and (o.occurrence_date=target or o.planned_clock is not null or o.scheduled_at is not null)
  and not exists(select 1 from public.day_closures c where c.user_id=uid and c.date=o.occurrence_date)
 union all
 select 'routine:'||t.id::text||':'||d.day::text,t.id,t.title,d.day,left(t.schedule_time::text,5),
  lifequest_private.task_wall_instant(d.day,t.schedule_time,tz),t.duration_min,t.kind::text,t.important,false,true
 from public.tasks t cross join (values(target-1),(target)) d(day)
 where t.user_id=uid and t.kind='routine' and t.archived_at is null and t.schedule_time is not null
  and d.day>=today and d.day>=coalesce(t.routine_start_date,(t.created_at at time zone tz)::date)
  and exists(select 1 from pg_catalog.jsonb_array_elements_text(case when pg_catalog.jsonb_typeof(t.recurrence->'days')='array' then t.recurrence->'days' else '[]'::jsonb end) days(n) where days.n=extract(isodow from d.day)::integer::text)
  and not exists(select 1 from public.task_occurrences o where o.user_id=uid and o.task_id=t.id and o.occurrence_date=d.day)
  and not exists(select 1 from public.day_closures c where c.user_id=uid and c.date=d.day);
$$;
revoke all on function lifequest_private.agenda_plan_rows(uuid,text,date,date) from public,anon,authenticated,service_role;

create function public.reviewed_agenda_plan_snapshot(expected_owner uuid,expected_zone text,expected_today date,target_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;n timestamptz:=public._now();items jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(n at time zone tz)::date;
 if today is distinct from expected_today or target_day is null or not isfinite(target_day) or target_day not between today and today+6 then raise exception 'calendar_changed' using errcode='22023';end if;
 if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=target_day) then raise exception 'day_closed' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(s) order by s.day,s.id),'[]'::jsonb) into items
 from (select * from lifequest_private.agenda_plan_rows(uid,tz,today,target_day) order by day,id limit 2001) s;
 if jsonb_array_length(items)>2000 then raise exception 'too_many_plan_rows' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'today',today,'day',target_day,'zone',tz,'at',n,'rows',items);
end;$$;
revoke all on function public.reviewed_agenda_plan_snapshot(uuid,text,date,date) from public,anon,authenticated,service_role;
grant execute on function public.reviewed_agenda_plan_snapshot(uuid,text,date,date) to authenticated;

-- A carried late commitment can cross midnight; settled days are historical,
-- not unknown busy blocks. Guard the existing individual task move too.
alter function lifequest_private._calendar_base_move_one_off_task(uuid,timestamptz,integer,date,date,time,jsonb) rename to _move_one_off_before_prior_guard;
create function lifequest_private._calendar_base_move_one_off_task(
 p_occurrence_id uuid,p_expected_at timestamptz,p_expected_duration integer,p_expected_day date,p_target_day date,p_time time,p_study_blocks jsonb default '[]')
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;start_at timestamptz;finish_at timestamptz;
begin
 if uid is null then raise exception 'Authentication required' using errcode='28000';end if;
 perform lifequest_private.lock_calendar(uid);
 select timezone into tz from public.profiles where user_id=uid;
 if tz is not null then
  today:=(public._now() at time zone tz)::date;
  if p_target_day between today and today+6 and p_expected_duration between 1 and 1440 and p_time is not null then
   start_at:=lifequest_private.task_wall_instant(p_target_day,p_time,tz);
   if start_at is not null then
    finish_at:=start_at+make_interval(mins=>p_expected_duration);
    if exists(select 1 from lifequest_private.agenda_plan_rows(uid,tz,today,p_target_day) f
       where f.day=p_target_day-1 and (f.clock is not null or f."at" is not null)
       and (f."at" is null or (f."at"<finish_at and (f.minutes is null or f."at"+make_interval(mins=>f.minutes)>start_at)))) then
      return jsonb_build_object('outcome','conflict');
    end if;
   end if;
  end if;
 end if;
 return lifequest_private._move_one_off_before_prior_guard(p_occurrence_id,p_expected_at,p_expected_duration,p_expected_day,p_target_day,p_time,p_study_blocks);
end;$$;
revoke all on function lifequest_private._calendar_base_move_one_off_task(uuid,timestamptz,integer,date,date,time,jsonb) from public,anon,authenticated,service_role;
revoke all on function lifequest_private._move_one_off_before_prior_guard(uuid,timestamptz,integer,date,date,time,jsonb) from public,anon,authenticated,service_role;

create table public.agenda_schedule_receipts(
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,review jsonb not null,result jsonb not null,
 created_at timestamptz not null default clock_timestamp(),primary key(user_id,request_id)
);
alter table public.agenda_schedule_receipts enable row level security;
revoke all on public.agenda_schedule_receipts from public,anon,authenticated,service_role;
create function public.reviewed_agenda_schedule_status(expected_owner uuid,p_request_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();old public.agenda_schedule_receipts%rowtype;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null then raise exception 'request_required' using errcode='22023';end if;
 select * into old from public.agenda_schedule_receipts where user_id=uid and request_id=p_request_id;
 if not found then return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','none');end if;
 return old.result;
end;$$;
revoke all on function public.reviewed_agenda_schedule_status(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.reviewed_agenda_schedule_status(uuid,uuid) to authenticated;

create function public.save_reviewed_agenda_schedule(expected_owner uuid,expected_zone text,expected_today date,p_request_id uuid,p_plan jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;target date;window_start time;window_end time;rest integer;
 window_from timestamptz;window_to timestamptz;n timestamptz;row_item jsonb;rows_to_save jsonb;review jsonb;old public.agenda_schedule_receipts%rowtype;
 oid uuid;tid uuid;mins integer;slot time;slot_at timestamptz;slot_end timestamptz;previous_end timestamptz;
 moved jsonb;saved jsonb:='[]'::jsonb;outcome jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_plan) is distinct from 'object' then raise exception 'request_required' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 review:=jsonb_build_object('zone',expected_zone,'today',expected_today,'plan',p_plan);
 select * into old from public.agenda_schedule_receipts where user_id=uid and request_id=p_request_id;
 if found then
  if old.review is distinct from review then raise exception 'request_identity_changed' using errcode='23505';end if;
  return old.result;
 end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_today);
 select timezone into tz from public.profiles where user_id=uid;
 n:=public._now();today:=(n at time zone tz)::date;
 if (select count(*) from jsonb_object_keys(p_plan))<>5 or not p_plan ?& array['day','start','end','rest','rows']
  or p_plan->>'day' !~ '^\d{4}-\d{2}-\d{2}$' or p_plan->>'start' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  or p_plan->>'end' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' or jsonb_typeof(p_plan->'rest')<>'number'
  or p_plan->>'rest' !~ '^\d{1,3}$' or jsonb_typeof(p_plan->'rows') is distinct from 'array'
  or jsonb_array_length(p_plan->'rows') not between 1 and 8 then raise exception 'invalid_review' using errcode='22023';end if;
 target:=(p_plan->>'day')::date;window_start:=(p_plan->>'start')::time;window_end:=(p_plan->>'end')::time;rest:=(p_plan->>'rest')::integer;rows_to_save:=p_plan->'rows';
 if not isfinite(target) or target not between today and today+6 or rest not between 0 and 120
   or exists(select 1 from public.day_closures where user_id=uid and date=target) then return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','changed');end if;
 window_from:=lifequest_private.task_wall_instant(target,window_start,tz);window_to:=lifequest_private.task_wall_instant(target,window_end,tz);
 if window_from is null or window_to is null or window_to<=window_from or window_from<=n
  or window_to-window_from<>window_end-window_start or window_from+make_interval(mins=>rest)>=window_to then return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','changed');end if;
 if (select count(distinct item->>'id') from jsonb_array_elements(rows_to_save) item)<>jsonb_array_length(rows_to_save) then raise exception 'duplicate_task' using errcode='22023';end if;
 -- The exception block is a real transaction savepoint. If any selected
 -- item becomes stale or conflicts, no preceding move or event survives.
 begin
  for row_item in select value from jsonb_array_elements(rows_to_save) order by value->>'time',value->>'id' loop
   if jsonb_typeof(row_item) is distinct from 'object' or (select count(*) from jsonb_object_keys(row_item))<>7
    or not row_item ?& array['id','task_id','title','minutes','time','at','end_at']
    or row_item->>'time' !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    or jsonb_typeof(row_item->'minutes')<>'number' or row_item->>'minutes' !~ '^\d{1,4}$'
    or jsonb_typeof(row_item->'title')<>'string' or length(row_item->>'title') not between 1 and 120 then raise exception 'invalid_row' using errcode='LQ001';end if;
   oid:=(row_item->>'id')::uuid;tid:=(row_item->>'task_id')::uuid;mins:=(row_item->>'minutes')::integer;slot:=(row_item->>'time')::time;
   slot_at:=lifequest_private.task_wall_instant(target,slot,tz);slot_end:=slot_at+make_interval(mins=>mins);
   if mins not between 1 and 1440 or slot_at is null or slot_at<=public._now() or slot_at<window_from+make_interval(mins=>rest) or slot_end>window_to
    or (slot_end at time zone tz)::date<>target or slot_at is distinct from (row_item->>'at')::timestamptz or slot_end is distinct from (row_item->>'end_at')::timestamptz
    or (previous_end is not null and slot_at<previous_end+interval '10 minutes') then raise exception 'time_changed' using errcode='LQ001';end if;
   if not exists(select 1 from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid
     where o.user_id=uid and o.id=oid and o.task_id=tid and o.occurrence_date=target and o.status='pending' and o.scheduled_at is null and o.planned_clock is null
       and t.kind='one_off' and t.archived_at is null and t.schedule_time is null and t.duration_min=mins and t.title=row_item->>'title') then raise exception 'task_changed' using errcode='LQ001';end if;
   -- Match the reviewed planner's gaps on both sides, including a new
   -- fixed commitment inserted between the final read and this transaction.
   if exists(select 1 from lifequest_private.agenda_plan_rows(uid,tz,today,target) f
    where f.id<>oid::text and (f.clock is not null or f."at" is not null)
    and (f."at" is null or (f."at"<slot_end+interval '10 minutes' and
      (f.minutes is null or f.minutes>1440 or f."at"+make_interval(mins=>f.minutes)+interval '10 minutes'>slot_at))))
    then raise exception 'buffer_changed' using errcode='LQ001';end if;
   moved:=lifequest_private._calendar_base_move_one_off_task(oid,null,mins,target,target,slot,'[]'::jsonb);
   if moved->>'outcome' is distinct from 'moved' or (moved->>'scheduled_at')::timestamptz is distinct from slot_at then raise exception 'commitment_changed' using errcode='LQ001';end if;
   saved:=saved||jsonb_build_array(jsonb_build_object('id',oid,'task_id',tid,'at',slot_at,'end_at',slot_end));
   previous_end:=slot_end;
  end loop;
 exception when sqlstate 'LQ001' then
  return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','changed');
 end;
 outcome:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','saved','review',review,'rows',saved);
 insert into public.agenda_schedule_receipts(user_id,request_id,review,result) values(uid,p_request_id,review,outcome);
 return outcome;
end;$$;
revoke all on function public.save_reviewed_agenda_schedule(uuid,text,date,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_reviewed_agenda_schedule(uuid,text,date,uuid,jsonb) to authenticated;

-- Reuse the same fixed commitments in study/prayer review, excluding settled history.
-- One read-only statement snapshot of owner-visible pending commitments.
-- Local study slots are written only to the current device after explicit review.
create or replace function public.study_slot_snapshot(expected_owner uuid, expected_zone text, expected_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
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
 from (select id,day,clock,"at",minutes from lifequest_private.agenda_plan_rows(uid,tz,today,today)
       where clock is not null or "at" is not null order by id limit 1001) s;
 if jsonb_array_length(saved_rows)>1000 then raise exception 'too_many_commitments' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'day',today,'zone',tz,'at',now_at,'tasks',saved_rows);
end;$$;
revoke all on function public.study_slot_snapshot(uuid,text,date) from public,anon,authenticated;
grant execute on function public.study_slot_snapshot(uuid,text,date) to authenticated;

-- Reuse the same fixed commitments in study/prayer review, excluding settled history.
-- Explicit future-day view, with virtual routine commitments rather than
-- materializing occurrences or changing reward-bearing task history.
create or replace function public.future_study_slot_snapshot(expected_owner uuid, expected_zone text, expected_day date,target_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); tz text; today date; now_at timestamptz:=public._now(); saved_rows jsonb;
begin
 if uid is null or uid is distinct from expected_owner then
  raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
  raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(now_at at time zone tz)::date;
 if today is distinct from expected_day or target_day is null or not isfinite(target_day) or target_day<=today or target_day>today+6 then
  raise exception 'calendar_changed' using errcode='22023';end if;
 if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=target_day) then
  raise exception 'day_closed' using errcode='22023';end if;
 select coalesce(jsonb_agg(to_jsonb(s) order by s.id),'[]'::jsonb) into saved_rows
 from (select id,day,clock,"at",minutes from lifequest_private.agenda_plan_rows(uid,tz,today,target_day)
       where clock is not null or "at" is not null order by id limit 1001) s;
 if jsonb_array_length(saved_rows)>1000 then raise exception 'too_many_commitments' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'today',today,'day',target_day,'zone',tz,'at',now_at,'tasks',saved_rows);
end;$$;
revoke all on function public.future_study_slot_snapshot(uuid,text,date,date) from public,anon,authenticated;
grant execute on function public.future_study_slot_snapshot(uuid,text,date,date) to authenticated;

-- A repaired routine clock must respect the same genuine cross-midnight
-- commitment; the existing routine-specific checks remain authoritative.
alter function lifequest_private._calendar_base_repair_routine_occurrence_clock(uuid,time,integer,date,text,time,jsonb) rename to _repair_routine_before_prior_guard;
create function lifequest_private._calendar_base_repair_routine_occurrence_clock(
 p_occurrence_id uuid,p_expected_clock time,p_expected_duration integer,p_expected_day date,p_expected_timezone text,p_time time,p_study_blocks jsonb default '[]')
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;start_at timestamptz;finish_at timestamptz;
begin
 if uid is null then raise exception 'Authentication required' using errcode='28000';end if;
 perform lifequest_private.lock_calendar(uid);
 select timezone into tz from public.profiles where user_id=uid;
 if tz is not null and tz is not distinct from p_expected_timezone then
  today:=(public._now() at time zone tz)::date;
  if p_expected_day between today and today+6 and p_expected_duration between 1 and 1440 and p_time is not null then
   start_at:=lifequest_private.task_wall_instant(p_expected_day,p_time,tz);
   if start_at is not null then
    finish_at:=start_at+make_interval(mins=>p_expected_duration);
    if exists(select 1 from lifequest_private.agenda_plan_rows(uid,tz,today,p_expected_day) f
       where f.day=p_expected_day-1 and (f.clock is not null or f."at" is not null)
       and (f."at" is null or (f."at"<finish_at and (f.minutes is null or f."at"+make_interval(mins=>f.minutes)>start_at)))) then
      return jsonb_build_object('outcome','conflict');
    end if;
   end if;
  end if;
 end if;
 return lifequest_private._repair_routine_before_prior_guard(p_occurrence_id,p_expected_clock,p_expected_duration,p_expected_day,p_expected_timezone,p_time,p_study_blocks);
end;$$;
revoke all on function lifequest_private._calendar_base_repair_routine_occurrence_clock(uuid,time,integer,date,text,time,jsonb) from public,anon,authenticated,service_role;
revoke all on function lifequest_private._repair_routine_before_prior_guard(uuid,time,integer,date,text,time,jsonb) from public,anon,authenticated,service_role;
