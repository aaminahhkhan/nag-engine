-- Change a one-off occurrence within the open seven-day Agenda window in place. Do not touch completion, XP, or routines.
create function public.move_one_off_task(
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
  target_at := local_at at time zone tz;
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
      and other.scheduled_at<end_at
      and other.scheduled_at + make_interval(mins=>coalesce(other_task.duration_min,1))>target_at
  ) then return jsonb_build_object('outcome','conflict'); end if;
  -- Check fixed routines on a future day even if their rows have not been generated yet.
  if exists (
    select 1 from public.tasks fixed
    cross join lateral (select (p_target_day+fixed.schedule_time) at time zone tz as starts_at) timing
    where fixed.user_id=uid and fixed.kind='routine' and fixed.archived_at is null
      and fixed.schedule_time is not null and (fixed.created_at at time zone tz)::date<=p_target_day
      and exists(select 1 from jsonb_array_elements_text(
        case when jsonb_typeof(fixed.recurrence->'days')='array' then fixed.recurrence->'days' else '[]'::jsonb end
      ) weekdays(day_number) where weekdays.day_number=extract(isodow from p_target_day)::int::text)
      and not exists (select 1 from public.task_occurrences scheduled
        where scheduled.user_id=uid and scheduled.task_id=fixed.id and scheduled.occurrence_date=p_target_day)
      and timing.starts_at<end_at and timing.starts_at + make_interval(mins=>coalesce(fixed.duration_min,1))>target_at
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
revoke all on function public.move_one_off_task(uuid,timestamptz,integer,date,date,time,jsonb) from public,anon,authenticated;
grant execute on function public.move_one_off_task(uuid,timestamptz,integer,date,date,time,jsonb) to authenticated;
