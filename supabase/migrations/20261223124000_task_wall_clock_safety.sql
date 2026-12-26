-- Never silently choose one of two local clock instants or normalize a
-- nonexistent clock. Supports offset changes other than 60 minutes.
create function lifequest_private.task_wall_instant(p_day date,p_clock time,p_zone text)
returns timestamptz language plpgsql stable set search_path='' as $$
declare
  wall timestamp; candidate timestamptz; alternative timestamptz; probe timestamptz;
begin
  if p_day is null or not isfinite(p_day) or p_clock is null or p_clock>='24:00'::time then return null;end if;
  if p_zone is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=p_zone) then
    raise exception 'The saved profile timezone is invalid' using errcode='22023';
  end if;
  wall:=p_day+p_clock;candidate:=pg_catalog.timezone(p_zone,wall);
  if pg_catalog.timezone(p_zone,candidate)<>wall then return null;end if;
  foreach probe in array array[candidate-interval '1 day',candidate+interval '1 day'] loop
    alternative:=pg_catalog.timezone('UTC',wall-(pg_catalog.timezone(p_zone,probe)-pg_catalog.timezone('UTC',probe)));
    if alternative<>candidate and pg_catalog.timezone(p_zone,alternative)=wall then return null;end if;
  end loop;
  return candidate;
end;$$;
revoke all on function lifequest_private.task_wall_instant(date,time,text) from public,anon,authenticated,service_role;

create or replace function public.create_task(
  p_title text,
  p_kind text,
  p_effort smallint,
  p_important boolean,
  p_schedule_time time,
  p_duration_min integer,
  p_recurrence jsonb,
  p_occurrence_date date
)
returns table (task_id uuid, occurrence_id uuid)
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_timezone text;
  v_task_id uuid;
  v_occurrence_id uuid;
  v_schedule_at timestamptz;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_not_in_cooldown(v_user_id);

  if p_title is null or pg_catalog.length(pg_catalog.btrim(p_title)) = 0 then
    raise exception 'Task title is required' using errcode = '22023';
  end if;

  if p_kind not in ('routine', 'one_off') then
    raise exception 'Task kind must be routine or one_off' using errcode = '22023';
  end if;

  if p_effort is null or p_effort not between 1 and 5 then
    raise exception 'Effort must be between 1 and 5' using errcode = '22023';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if p_kind = 'routine' then
    if p_recurrence is null
      or pg_catalog.jsonb_typeof(p_recurrence) <> 'object'
      or pg_catalog.jsonb_typeof(p_recurrence -> 'days') <> 'array'
      or pg_catalog.jsonb_array_length(p_recurrence -> 'days') = 0
      or exists (
        select 1
        from pg_catalog.jsonb_array_elements_text(p_recurrence -> 'days') as days(day_number)
        where days.day_number !~ '^[1-7]$'
      )
    then
      raise exception 'Routine recurrence must contain ISO weekdays 1 through 7' using errcode = '22023';
    end if;
  elsif p_occurrence_date is null then
    raise exception 'One-off tasks require an occurrence date' using errcode = '22023';
  end if;

  if p_schedule_time is not null and p_schedule_time>='24:00'::time then
    raise exception 'Choose a clock between 00:00 and 23:59' using errcode='22023';
  end if;
  if p_kind='one_off' then
    if not isfinite(p_occurrence_date) then raise exception 'Choose a finite task date' using errcode='22023';end if;
    if p_schedule_time is not null then
      v_schedule_at:=lifequest_private.task_wall_instant(p_occurrence_date,p_schedule_time,v_timezone);
      if v_schedule_at is null then raise exception 'That time is missing or repeated in your saved timezone. Choose another time.' using errcode='22023';end if;
    end if;
  end if;

  insert into public.tasks (user_id, title, kind, effort, important, schedule_time, duration_min, recurrence)
  values (
    v_user_id,
    pg_catalog.btrim(p_title),
    p_kind,
    p_effort,
    coalesce(p_important, false),
    p_schedule_time,
    p_duration_min,
    case when p_kind = 'routine' then p_recurrence else null end
  )
  returning id into v_task_id;

  if p_kind = 'one_off' then
    insert into public.task_occurrences (user_id, task_id, occurrence_date, scheduled_at)
    values (
      v_user_id,
      v_task_id,
      p_occurrence_date,
      v_schedule_at
    )
    returning id into v_occurrence_id;
  end if;

  return query select v_task_id, v_occurrence_id;
end;
$function$;

create or replace function public.ensure_occurrences(p_date date)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_timezone text;
  v_inserted integer := 0;
  v_rows integer;
  v_task record;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_date is null or not isfinite(p_date) then
    raise exception 'Occurrence date is required' using errcode = '22023';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if p_date < public._profile_local_date(public._now(), v_timezone) then
    return 0;
  end if;

  for v_task in
    select tasks.id, tasks.schedule_time
    from public.tasks as tasks
    where tasks.user_id = v_user_id
      and tasks.kind = 'routine'
      and tasks.archived_at is null
      and p_date >= (tasks.created_at at time zone v_timezone)::date
      and pg_catalog.jsonb_typeof(tasks.recurrence -> 'days') = 'array'
      and exists (
        select 1
        from pg_catalog.jsonb_array_elements_text(case when pg_catalog.jsonb_typeof(tasks.recurrence -> 'days')='array' then tasks.recurrence -> 'days' else '[]'::jsonb end) as days(day_number)
        where days.day_number = extract(isodow from p_date)::integer::text
      )
    order by tasks.id
    for share of tasks
  loop
    insert into public.task_occurrences (user_id, task_id, occurrence_date, scheduled_at)
    values (
      v_user_id,
      v_task.id,
      p_date,
      case
        when v_task.schedule_time is null then null
        else lifequest_private.task_wall_instant(p_date, v_task.schedule_time, v_timezone)
      end
    )
    on conflict (task_id, occurrence_date) do nothing;

    get diagnostics v_rows = row_count;
    v_inserted := v_inserted + v_rows;
  end loop;

  return v_inserted;
end;
$function$;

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
      and ((other.scheduled_at is null and other_task.schedule_time is not null)
        or (other.scheduled_at<end_at
          and other.scheduled_at + make_interval(mins=>coalesce(other_task.duration_min,1))>target_at))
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
      and (timing.starts_at is null or (timing.starts_at<end_at and timing.starts_at + make_interval(mins=>coalesce(fixed.duration_min,1))>target_at))
  ) then return jsonb_build_object('outcome','conflict'); end if;

  if jsonb_typeof(p_study_blocks) is distinct from 'array' then
    return jsonb_build_object('outcome','unavailable');
  end if;
  if jsonb_array_length(p_study_blocks)>120 then return jsonb_build_object('outcome','unavailable'); end if;
  if exists (
    select 1 from jsonb_to_recordset(p_study_blocks) as block(starts_at timestamptz, ends_at timestamptz)
    where block.starts_at<end_at and block.ends_at>target_at
  ) then return jsonb_build_object('outcome','study_conflict'); end if;

  update public.task_occurrences set scheduled_at=target_at,occurrence_date=p_target_day where id=occ.id and user_id=uid;
  update public.tasks set schedule_time=p_time where id=task.id and user_id=uid;
  return jsonb_build_object('outcome','moved','scheduled_at',target_at,'occurrence_date',p_target_day);
end;
$$;

-- Remove only invented future alarm instants; keep intended task clock and
-- date, so Home, Agenda and Timeline can surface the unresolved slot.
update public.task_occurrences o set scheduled_at=null
from public.tasks t, public.profiles p
where o.user_id=t.user_id and o.task_id=t.id and p.user_id=o.user_id
  and o.status='pending' and o.scheduled_at>public._now() and t.archived_at is null
  and t.schedule_time is not null
  and case when exists(select 1 from pg_catalog.pg_timezone_names where name=p.timezone)
    then lifequest_private.task_wall_instant(o.occurrence_date,t.schedule_time,p.timezone) is null
    else false end;
