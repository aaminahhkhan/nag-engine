-- Preserve the actual intended clock per occurrence. A series edit must
-- never relabel today's unchanged alarm, a settled row or a repaired day.
alter table public.task_occurrences
  add column planned_clock time,
  add column clock_override boolean not null default false;
update public.task_occurrences o
set planned_clock=case
  when o.scheduled_at is not null and exists(select 1 from pg_catalog.pg_timezone_names n where n.name=p.timezone)
    then (o.scheduled_at at time zone p.timezone)::time
  else t.schedule_time end
from public.tasks t, public.profiles p
where o.task_id=t.id and o.user_id=t.user_id and p.user_id=o.user_id;

create function lifequest_private.capture_occurrence_clock()
returns trigger language plpgsql security definer set search_path='' as $$
declare clock time; zone text;
begin
  if new.planned_clock is not null then return new; end if;
  select t.schedule_time,p.timezone into clock,zone
  from public.tasks t join public.profiles p on p.user_id=t.user_id
  where t.id=new.task_id and t.user_id=new.user_id;
  new.planned_clock:=case
    when new.scheduled_at is not null and exists(select 1 from pg_catalog.pg_timezone_names n where n.name=zone)
      then (new.scheduled_at at time zone zone)::time
    else clock end;
  return new;
end;
$$;
revoke all on function lifequest_private.capture_occurrence_clock() from public,anon,authenticated,service_role;
create trigger capture_occurrence_clock before insert on public.task_occurrences
for each row execute function lifequest_private.capture_occurrence_clock();

-- Existing clients may still edit metadata/weekday selections through the
-- older RPC. New clients include the reviewed series clock and profile day.
create function public.edit_reviewed_routine_clock(
  p_task_id uuid,p_expected jsonb,p_expected_timezone text,p_expected_day date,
  p_title text,p_effort smallint,p_important boolean,p_duration_min integer,
  p_days jsonb,p_clock time
) returns text language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();tz text;today date;
  current_task public.tasks%rowtype;
  days jsonb:=public._lifequest_routine_days(p_days);
  expected_clock time;
begin
  if uid is null then raise exception 'Authentication required' using errcode='28000';end if;
  if days is null or p_title is null or length(btrim(p_title)) not between 1 and 120
    or p_effort is null or p_effort not between 1 and 5 or p_important is null
    or (p_duration_min is not null and p_duration_min not between 1 and 1440)
    or (p_clock is not null and p_clock>='24:00'::time)
    or p_expected is null or not (p_expected?'clock') then
    raise exception 'Invalid reviewed routine details' using errcode='22023';
  end if;
  expected_clock:=(p_expected->>'clock')::time;
  if p_clock is distinct from expected_clock and p_clock is not null and extract(second from p_clock)<>0 then
    raise exception 'Choose a clock to the minute' using errcode='22023';end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('occurrence_state:'||uid::text,0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||':task-time-move',0));
  select timezone into tz from public.profiles where user_id=uid;
  if not found then return 'stale';end if;
  today:=public._profile_local_date(public._now(),tz);
  if tz is distinct from p_expected_timezone or today is distinct from p_expected_day then return 'stale';end if;
  select * into current_task from public.tasks where id=p_task_id and user_id=uid and kind='routine' and archived_at is null for update;
  if not found or expected_clock is distinct from current_task.schedule_time
    or p_expected-'clock' is distinct from jsonb_build_object(
      'title',current_task.title,'effort',current_task.effort,'important',current_task.important,
      'duration_min',current_task.duration_min,'days',public._lifequest_routine_days(current_task.recurrence->'days'))
  then return 'stale';end if;
  -- If the day's old occurrence wasn't materialized yet, preserve the
  -- original definition for today. The edited schedule starts tomorrow.
  if (current_task.created_at at time zone tz)::date <= today
    and public._lifequest_routine_days(current_task.recurrence->'days') @> jsonb_build_array(extract(isodow from today)::integer)
    and not exists(select 1 from public.day_closures where user_id=uid and date=today) then
    insert into public.task_occurrences(user_id,task_id,occurrence_date,scheduled_at,planned_clock)
    values(uid,p_task_id,today,lifequest_private.task_wall_instant(today,current_task.schedule_time,tz),current_task.schedule_time)
    on conflict(task_id,occurrence_date) do nothing;
  end if;
  update public.tasks set title=btrim(p_title),effort=p_effort,important=p_important,
    duration_min=p_duration_min,recurrence=jsonb_build_object('days',days),schedule_time=p_clock
    where id=p_task_id and user_id=uid;
  -- Do not erase completed/skipped or already elapsed dates; no wallet change.
  delete from public.task_occurrences where task_id=p_task_id and user_id=uid
    and occurrence_date>today and status='pending' and xp_awarded=0 and coins_awarded=0
    and not (days @> jsonb_build_array(extract(isodow from occurrence_date)::integer));
  if p_clock is distinct from current_task.schedule_time then
    update public.task_occurrences set planned_clock=p_clock,
      scheduled_at=lifequest_private.task_wall_instant(occurrence_date,p_clock,tz)
      where task_id=p_task_id and user_id=uid and occurrence_date>today
        and status='pending' and xp_awarded=0 and coins_awarded=0 and not clock_override;
  end if;
  return 'saved';
end;
$$;
revoke all on function public.edit_reviewed_routine_clock(uuid,jsonb,text,date,text,smallint,boolean,integer,jsonb,time) from public,anon,authenticated,service_role;
grant execute on function public.edit_reviewed_routine_clock(uuid,jsonb,text,date,text,smallint,boolean,integer,jsonb,time) to authenticated;

-- Move one-offs with their per-occurrence clock snapshot.
create or replace function public.move_one_off_task(
  p_occurrence_id uuid, p_expected_at timestamptz, p_expected_duration integer,
  p_expected_day date, p_target_day date, p_time time, p_study_blocks jsonb default '[]'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  tz text;
  today date;
  last_day date;
  now_at timestamptz;
  occ public.task_occurrences%rowtype;
  task public.tasks%rowtype;
  local_at timestamp;
  target_at timestamptz;
  end_at timestamptz;
begin
  if uid is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('occurrence_state:'||uid::text,0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text || ':task-time-move',0));
  perform public._assert_not_in_cooldown(uid);
  now_at := clock_timestamp();
  select timezone into tz from public.profiles where user_id=uid;
  if not found then return jsonb_build_object('outcome','unavailable'); end if;
  today := (now_at at time zone tz)::date;
  last_day := today + 6;
  if p_target_day is null or p_target_day not between today and last_day then
    return jsonb_build_object('outcome','day');
  end if;
  select * into occ from public.task_occurrences where id=p_occurrence_id and user_id=uid;
  if not found then return jsonb_build_object('outcome','unavailable'); end if;
  select * into task from public.tasks where id=occ.task_id and user_id=uid and archived_at is null for update;
  if not found or task.kind <> 'one_off' then return jsonb_build_object('outcome','unavailable'); end if;
  select * into occ from public.task_occurrences where id=p_occurrence_id and user_id=uid for update;
  if not found or occ.status <> 'pending' or occ.occurrence_date not between today and last_day then
    return jsonb_build_object('outcome','unavailable');
  end if;
  if exists(select 1 from public.day_closures where user_id=uid and date in (occ.occurrence_date,p_target_day)) then
    return jsonb_build_object('outcome','closed');
  end if;
  if exists(select 1 from public.task_locks where user_id=uid and task_id=task.id and locked_until>now_at) then
    return jsonb_build_object('outcome','locked');
  end if;
  if task.duration_min is null then return jsonb_build_object('outcome','duration'); end if;
  if p_time is null or p_time >= '24:00'::time or extract(second from p_time) <> 0 then
    return jsonb_build_object('outcome','time');
  end if;
  local_at := p_target_day + p_time;
  target_at := lifequest_private.task_wall_instant(p_target_day,p_time,tz);
  if target_at is null then return jsonb_build_object('outcome','time');end if;
  end_at := target_at + make_interval(mins=>task.duration_min);
  if target_at <= now_at or (target_at at time zone tz) <> local_at
     or (end_at at time zone tz)::date <> p_target_day then
    return jsonb_build_object('outcome','time');
  end if;
  if task.duration_min is distinct from p_expected_duration then
    return jsonb_build_object('outcome','stale');
  end if;
  if occ.occurrence_date=p_target_day and occ.scheduled_at=target_at then
    return jsonb_build_object('outcome','unchanged','scheduled_at',target_at,'occurrence_date',p_target_day);
  end if;
  if occ.occurrence_date is distinct from p_expected_day or occ.scheduled_at is distinct from p_expected_at then
    return jsonb_build_object('outcome','stale');
  end if;
  if exists(select 1 from public.task_occurrences duplicate
      where duplicate.task_id=task.id and duplicate.user_id=uid and duplicate.id<>occ.id and duplicate.occurrence_date=p_target_day) then
    return jsonb_build_object('outcome','stale');
  end if;

  if exists (
    select 1 from public.task_occurrences other
    join public.tasks other_task on other.task_id=other_task.id and other.user_id=other_task.user_id
    where other.user_id=uid and other.id<>occ.id and other.occurrence_date=p_target_day
      and other.status='pending' and other_task.archived_at is null
      and ((other.scheduled_at is null and other.planned_clock is not null)
        or (other.scheduled_at<end_at
          and (other_task.duration_min is null or other.scheduled_at + make_interval(mins=>other_task.duration_min)>target_at)))
  ) then return jsonb_build_object('outcome','conflict'); end if;
  -- Check fixed routines on a future day even if their rows have not been generated yet.
  if exists (
    select 1 from public.tasks fixed
    cross join lateral (select lifequest_private.task_wall_instant(p_target_day,fixed.schedule_time,tz) as starts_at) timing
    where fixed.user_id=uid and fixed.kind='routine' and fixed.archived_at is null
      and fixed.schedule_time is not null and (fixed.created_at at time zone tz)::date<=p_target_day
      and exists(select 1 from jsonb_array_elements_text(
        case when jsonb_typeof(fixed.recurrence->'days')='array' then fixed.recurrence->'days' else '[]'::jsonb end
      ) weekdays(day_number) where weekdays.day_number=extract(isodow from p_target_day)::int::text)
      and not exists (select 1 from public.task_occurrences scheduled
        where scheduled.user_id=uid and scheduled.task_id=fixed.id and scheduled.occurrence_date=p_target_day)
      and (timing.starts_at is null or (timing.starts_at<end_at and (fixed.duration_min is null or timing.starts_at + make_interval(mins=>fixed.duration_min)>target_at)))
  ) then return jsonb_build_object('outcome','conflict'); end if;

  if jsonb_typeof(p_study_blocks) is distinct from 'array' then
    return jsonb_build_object('outcome','unavailable');
  end if;
  if jsonb_array_length(p_study_blocks)>120 then return jsonb_build_object('outcome','unavailable'); end if;
  if exists (
    select 1 from jsonb_to_recordset(p_study_blocks) as block(starts_at timestamptz, ends_at timestamptz)
    where block.starts_at<end_at and block.ends_at>target_at
  ) then return jsonb_build_object('outcome','study_conflict'); end if;

  update public.task_occurrences set scheduled_at=target_at,occurrence_date=p_target_day,planned_clock=p_time where id=occ.id and user_id=uid;
  update public.tasks set schedule_time=p_time where id=task.id and user_id=uid;
  return jsonb_build_object('outcome','moved','scheduled_at',target_at,'occurrence_date',p_target_day);
end;
$$;

-- Explicit one-day repair: never retime the rest of the recurring series.
create function public.repair_routine_occurrence_clock(
  p_occurrence_id uuid,p_expected_clock time,p_expected_duration integer,
  p_expected_day date,p_expected_timezone text,p_time time,p_study_blocks jsonb default '[]'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  tz text;
  today date;
  last_day date;
  now_at timestamptz;
  occ public.task_occurrences%rowtype;
  task public.tasks%rowtype;
  local_at timestamp;
  target_at timestamptz;
  p_target_day date:=p_expected_day;
  end_at timestamptz;
begin
  if uid is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('occurrence_state:'||uid::text,0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text || ':task-time-move',0));
  perform public._assert_not_in_cooldown(uid);
  now_at := clock_timestamp();
  select timezone into tz from public.profiles where user_id=uid;
  if not found or tz is distinct from p_expected_timezone then return jsonb_build_object('outcome','stale'); end if;
  today := (now_at at time zone tz)::date;
  last_day := today + 6;
  if p_target_day is null or p_target_day not between today and last_day then
    return jsonb_build_object('outcome','day');
  end if;
  select * into occ from public.task_occurrences where id=p_occurrence_id and user_id=uid;
  if not found then return jsonb_build_object('outcome','unavailable'); end if;
  select * into task from public.tasks where id=occ.task_id and user_id=uid and archived_at is null for update;
  if not found or task.kind <> 'routine' then return jsonb_build_object('outcome','unavailable'); end if;
  select * into occ from public.task_occurrences where id=p_occurrence_id and user_id=uid for update;
  if not found or occ.status <> 'pending' or occ.occurrence_date not between today and last_day then
    return jsonb_build_object('outcome','unavailable');
  end if;
  if occ.occurrence_date is distinct from p_expected_day or occ.planned_clock is distinct from p_expected_clock
    or occ.planned_clock is null or occ.scheduled_at is not null then return jsonb_build_object('outcome','stale');end if;
  if exists(select 1 from public.day_closures where user_id=uid and date in (occ.occurrence_date,p_target_day)) then
    return jsonb_build_object('outcome','closed');
  end if;
  if exists(select 1 from public.task_locks where user_id=uid and task_id=task.id and locked_until>now_at) then
    return jsonb_build_object('outcome','locked');
  end if;
  if task.duration_min is null then return jsonb_build_object('outcome','duration'); end if;
  if p_time is null or p_time >= '24:00'::time or extract(second from p_time) <> 0 then
    return jsonb_build_object('outcome','time');
  end if;
  local_at := p_target_day + p_time;
  target_at := lifequest_private.task_wall_instant(p_target_day,p_time,tz);
  if target_at is null then return jsonb_build_object('outcome','time');end if;
  end_at := target_at + make_interval(mins=>task.duration_min);
  if target_at <= now_at or (target_at at time zone tz) <> local_at
     or (end_at at time zone tz)::date <> p_target_day then
    return jsonb_build_object('outcome','time');
  end if;
  if task.duration_min is distinct from p_expected_duration then
    return jsonb_build_object('outcome','stale');
  end if;
  if exists(select 1 from public.task_occurrences duplicate
      where duplicate.task_id=task.id and duplicate.user_id=uid and duplicate.id<>occ.id and duplicate.occurrence_date=p_target_day) then
    return jsonb_build_object('outcome','stale');
  end if;

  if exists (
    select 1 from public.task_occurrences other
    join public.tasks other_task on other.task_id=other_task.id and other.user_id=other_task.user_id
    where other.user_id=uid and other.id<>occ.id and other.occurrence_date=p_target_day
      and other.status='pending' and other_task.archived_at is null
      and ((other.scheduled_at is null and other.planned_clock is not null)
        or (other.scheduled_at<end_at
          and (other_task.duration_min is null or other.scheduled_at + make_interval(mins=>other_task.duration_min)>target_at)))
  ) then return jsonb_build_object('outcome','conflict'); end if;
  -- Check fixed routines on a future day even if their rows have not been generated yet.
  if exists (
    select 1 from public.tasks fixed
    cross join lateral (select lifequest_private.task_wall_instant(p_target_day,fixed.schedule_time,tz) as starts_at) timing
    where fixed.user_id=uid and fixed.kind='routine' and fixed.archived_at is null
      and fixed.schedule_time is not null and (fixed.created_at at time zone tz)::date<=p_target_day
      and exists(select 1 from jsonb_array_elements_text(
        case when jsonb_typeof(fixed.recurrence->'days')='array' then fixed.recurrence->'days' else '[]'::jsonb end
      ) weekdays(day_number) where weekdays.day_number=extract(isodow from p_target_day)::int::text)
      and not exists (select 1 from public.task_occurrences scheduled
        where scheduled.user_id=uid and scheduled.task_id=fixed.id and scheduled.occurrence_date=p_target_day)
      and (timing.starts_at is null or (timing.starts_at<end_at and (fixed.duration_min is null or timing.starts_at + make_interval(mins=>fixed.duration_min)>target_at)))
  ) then return jsonb_build_object('outcome','conflict'); end if;

  if jsonb_typeof(p_study_blocks) is distinct from 'array' then
    return jsonb_build_object('outcome','unavailable');
  end if;
  if jsonb_array_length(p_study_blocks)>120 then return jsonb_build_object('outcome','unavailable'); end if;
  if exists (
    select 1 from jsonb_to_recordset(p_study_blocks) as block(starts_at timestamptz, ends_at timestamptz)
    where block.starts_at<end_at and block.ends_at>target_at
  ) then return jsonb_build_object('outcome','study_conflict'); end if;

  update public.task_occurrences set scheduled_at=target_at,planned_clock=p_time,clock_override=true where id=occ.id and user_id=uid;
  return jsonb_build_object('outcome','moved','scheduled_at',target_at,'occurrence_date',p_target_day);
end;
$$;
revoke all on function public.repair_routine_occurrence_clock(uuid,time,integer,date,text,time,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.repair_routine_occurrence_clock(uuid,time,integer,date,text,time,jsonb) to authenticated;

-- Include individually retimed routine entries in the fixed-instant review.
-- Read-only owner timezone impact review. This is deliberately not a mutation
-- RPC: calendar/ledger transitions need a separate transaction and review.
create or replace function public.review_profile_timezone(p_target_zone text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare
  uid uuid := auth.uid();
  saved public.profiles%rowtype;
  checked_at timestamptz;
  old_day date;
  target_day date;
  earliest_day date;
  pending_rows jsonb;
  routine_rows jsonb;
  pending_count integer;
  routine_count integer;
  settled_count integer;
  saved_prayers integer;
  result jsonb;
begin
  if uid is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_target_zone is null or length(p_target_zone)>100 or not exists(
    select 1 from pg_catalog.pg_timezone_names where name=p_target_zone
  ) then raise exception 'Choose a valid timezone' using errcode='22023'; end if;
  select * into saved from public.profiles where user_id=uid;
  if not found or saved.onboarded_at is null then raise exception 'Complete your profile first' using errcode='22023'; end if;
  if not exists(select 1 from pg_catalog.pg_timezone_names where name=saved.timezone) then
    raise exception 'The saved profile timezone is invalid' using errcode='22023';
  end if;
  checked_at:=public._now();
  old_day:=pg_catalog.timezone(saved.timezone,checked_at)::date;
  target_day:=pg_catalog.timezone(p_target_zone,checked_at)::date;
  earliest_day:=least(old_day,target_day);
  -- Every relevant saved pending one-off is considered, not only the seven
  -- days shown in the Agenda. Return a clear completeness flag at the cap.
  with eligible as materialized (
    select o.id, o.task_id,
      case when t.kind='routine' then t.title||' (individual routine entry)' else t.title end as title,
      o.occurrence_date,o.scheduled_at,t.duration_min,o.planned_clock,(t.kind='routine') as routine_override
    from public.task_occurrences o
    join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
    where o.user_id=uid and o.status='pending' and (t.kind='one_off' or (t.kind='routine' and (o.clock_override or o.planned_clock is distinct from t.schedule_time))) and t.archived_at is null
      and (o.occurrence_date>=earliest_day or o.scheduled_at>=checked_at)
  ), capped as (
    select * from eligible order by occurrence_date,scheduled_at nulls last,id limit 500
  )
  select (select count(*)::integer from eligible),
    coalesce((select jsonb_agg(jsonb_build_object('id',id,'taskId',task_id,'title',title,
      'day',occurrence_date,'scheduledAt',scheduled_at,'minutes',duration_min,'plannedClock',planned_clock::text,'routineOverride',routine_override)
      order by occurrence_date,scheduled_at nulls last,id) from capped),'[]'::jsonb)
  into pending_count,pending_rows;
  with eligible as materialized (
    select id,title,schedule_time,duration_min,recurrence,created_at
    from public.tasks where user_id=uid and kind='routine' and archived_at is null
  ), capped as (select * from eligible order by id limit 500)
  select (select count(*)::integer from eligible),
    coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'clock',
      case when schedule_time is null then null else schedule_time::text end,
      'minutes',duration_min,'days',recurrence->'days','createdAt',created_at) order by id) from capped),'[]'::jsonb)
  into routine_count,routine_rows;
  select count(*)::integer into settled_count from public.task_occurrences
    where user_id=uid and status in ('done','skipped');
  select count(*)::integer into saved_prayers from public.prayer_occurrences
    where user_id=uid and occurrence_date>=earliest_day;
  result:=jsonb_build_object(
    'owner',uid,'profileZone',saved.timezone,'targetZone',p_target_zone,'checkedAt',checked_at,
    'oldDay',old_day,'targetDay',target_day,'pendingCount',pending_count,'routineCount',routine_count,
    'settledCount',settled_count,'savedPrayerCount',saved_prayers,
    'prayersEnabled',coalesce(saved.prayer_location->>'enabled','true')='true',
    'prayerLocationConfigured',saved.prayer_location->>'lat' is not null and saved.prayer_location->>'lng' is not null,
    'quietStart',case when saved.quiet_hours_start is null then null else substring(saved.quiet_hours_start::text for 5) end,
    'quietEnd',case when saved.quiet_hours_end is null then null else substring(saved.quiet_hours_end::text for 5) end,
    'complete',pending_count<=500 and routine_count<=500,'pending',pending_rows,'routines',routine_rows
  );
  return result || jsonb_build_object('reviewRevision',md5((result-'checkedAt')::text));
end; $$;
revoke all on function public.review_profile_timezone(text) from public,anon,authenticated,service_role;
grant execute on function public.review_profile_timezone(text) to authenticated;
