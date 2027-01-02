-- Record immutable calendar anchors before a legitimate profile clock change.
alter table public.profiles add column legacy_medication_zone text,
  add column timezone_changed_at timestamptz;
alter table public.tasks add column routine_start_date date;
update public.tasks t set routine_start_date=(t.created_at at time zone p.timezone)::date
from public.profiles p where t.user_id=p.user_id and t.kind='routine'
  and exists(select 1 from pg_catalog.pg_timezone_names where name=p.timezone);
create function lifequest_private.capture_routine_start_date()
returns trigger language plpgsql security definer set search_path='' as $$
declare zone text;
begin
  if new.kind='routine' and new.routine_start_date is null then
    select timezone into zone from public.profiles where user_id=new.user_id;
    if zone is not null then new.routine_start_date:=(new.created_at at time zone zone)::date;end if;
  end if;
  return new;
end;
$$;
revoke all on function lifequest_private.capture_routine_start_date() from public,anon,authenticated,service_role;
create trigger capture_routine_start_date before insert on public.tasks
for each row execute function lifequest_private.capture_routine_start_date();

-- Clients may still set their original onboarding/profile preferences. They
-- cannot edit the server's anchors or creation date via REST.
revoke update on public.profiles from public,anon,authenticated;
grant update(display_name,gender,timezone,onboarded_at,prayer_location,intensity,quiet_hours_start,quiet_hours_end,nags_enabled)
  on public.profiles to authenticated;

create function lifequest_private.guard_prayer_timezone_review()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('authenticated','anon') and coalesce(old.prayer_location->>'timezone_review_required','false')='true'
    and (coalesce(new.prayer_location->>'timezone_review_required','false')<>'true'
       or coalesce(new.prayer_location->>'enabled','true')<>'false') then
    raise exception 'Review the prayer location for the new timezone before enabling prayer reminders.' using errcode='55000';
  end if;
  return new;
end;
$$;
revoke all on function lifequest_private.guard_prayer_timezone_review() from public,anon,authenticated,service_role;
create trigger guard_prayer_timezone_review before update of prayer_location on public.profiles
for each row execute function lifequest_private.guard_prayer_timezone_review();

-- Private idempotent receipt, deleted with the authenticated account.
create table lifequest_private.profile_timezone_changes(
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  reviewed_revision text not null,
  old_zone text not null,
  new_zone text not null,
  applied_at timestamptz not null,
  result jsonb not null,
  primary key(user_id,request_id)
);
alter table lifequest_private.profile_timezone_changes enable row level security;
revoke all on lifequest_private.profile_timezone_changes from public,anon,authenticated,service_role;

-- Date-sensitive accounting and actual alarm transforms must be checked
-- under the same lock as apply. This read-only helper is never exposed.
create function lifequest_private.timezone_change_blockers(uid uuid,target text,checked timestamptz)
returns text[] language plpgsql stable security definer set search_path='' as $$
declare
  p public.profiles%rowtype; old_day date; new_day date; blockers text[]:=array[]::text[];
  n int; old_zone text;
begin
  select * into p from public.profiles where user_id=uid;
  if not found or p.onboarded_at is null then return array['profile'];end if;
  old_zone:=p.timezone;
  if target=old_zone then return array['same-zone'];end if;
  old_day:=(checked at time zone old_zone)::date;new_day:=(checked at time zone target)::date;
  if exists(select 1 from public.config where key='dev_tools_enabled' and value='true'::jsonb) then blockers:=array_append(blockers,'developer-mode');end if;
  if old_day<>new_day then blockers:=array_append(blockers,'day-boundary');end if;
  if p.timezone_changed_at is not null and checked<p.timezone_changed_at+interval '24 hours' then blockers:=array_append(blockers,'recent-change');end if;
  if exists(select 1 from public.task_occurrences where user_id=uid and status<>'pending' and occurrence_date>=least(old_day,new_day))
    or exists(select 1 from public.day_closures where user_id=uid and date>=least(old_day,new_day))
    or exists(select 1 from public.promise_results where user_id=uid and result_date>=least(old_day,new_day))
    or exists(select 1 from public.xp_ledger where user_id=uid and
      ((created_at at time zone old_zone)::date=old_day or (created_at at time zone target)::date=new_day))
    or exists(select 1 from public.coin_ledger where user_id=uid and
      ((created_at at time zone old_zone)::date=old_day or (created_at at time zone target)::date=new_day))
    or exists(select 1 from public.trust_ledger where user_id=uid and reason<>'initial_trust' and
      ((created_at at time zone old_zone)::date=old_day or (created_at at time zone target)::date=new_day))
    then blockers:=array_append(blockers,'day-history');end if;
  -- Existing prayer windows and their associated promises are never erased.
  if exists(select 1 from public.prayer_occurrences where user_id=uid and
    (occurrence_date>=least(old_day,new_day) or window_end>checked)) then blockers:=array_append(blockers,'prayer-window');end if;
  if exists(select 1 from public.promises where user_id=uid and status='active' and
    check_type in ('task_linked','prayer_linked','time_based','streak'))
    then blockers:=array_append(blockers,'active-promise');end if;
  if exists(select 1 from public.user_state where user_id=uid and cooldown_until>checked)
    or exists(select 1 from public.task_locks where user_id=uid and locked_until>checked)
    then blockers:=array_append(blockers,'active-lock');end if;
  if exists(select 1 from public.focus_reward_sessions where user_id=uid and status='active')
    then blockers:=array_append(blockers,'active-focus');end if;
  select count(*)::int into n from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
    where o.user_id=uid and o.status='pending' and t.archived_at is null and (o.occurrence_date>=least(old_day,new_day) or o.scheduled_at>=checked);
  if n>5000 or (select count(*) from public.tasks where user_id=uid and kind='routine' and archived_at is null)>500 then
    blockers:=array_append(blockers,'scope');end if;
  -- A timed task that is already due, has an inconsistent saved date or
  -- lacks a verified instant must be resolved before any clock change.
  if exists(select 1 from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
    where o.user_id=uid and o.status='pending' and t.archived_at is null
      and (o.occurrence_date>=least(old_day,new_day) or o.scheduled_at>=checked)
      and ((o.planned_clock is not null and o.scheduled_at is null) or
        (o.scheduled_at is not null and (o.scheduled_at<=checked or (o.scheduled_at at time zone old_zone)::date<>o.occurrence_date))))
    then blockers:=array_append(blockers,'unresolved-task');end if;
  -- Fixed routine exceptions must stay on their original scheduled day.
  -- Moving one across a date could create a second automatic occurrence.
  if exists(select 1 from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
    where o.user_id=uid and o.status='pending' and t.archived_at is null and t.kind='routine'
      and (o.clock_override or o.planned_clock is distinct from t.schedule_time)
      and o.scheduled_at>checked and (o.scheduled_at at time zone target)::date<>o.occurrence_date)
    then blockers:=array_append(blockers,'routine-cross-date');end if;
  -- Legacy malformed multi-occurrence one-offs cannot be safely reassigned.
  if exists(select 1 from public.tasks t where t.user_id=uid and t.kind='one_off' and t.archived_at is null
    and (select count(*) from public.task_occurrences o where o.task_id=t.id and o.user_id=uid)>1)
    then blockers:=array_append(blockers,'legacy-occurrence');end if;
  if n<=5000 and exists(select 1 from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
    where o.user_id=uid and o.status='pending' and o.occurrence_date>=old_day and t.archived_at is null
      and t.kind='routine' and not o.clock_override and o.planned_clock is not distinct from t.schedule_time
      and o.planned_clock is not null and (lifequest_private.task_wall_instant(o.occurrence_date,o.planned_clock,target) is null
        or lifequest_private.task_wall_instant(o.occurrence_date,o.planned_clock,target)<=checked))
    then blockers:=array_append(blockers,'routine-clock');end if;
  -- Prospective recurring clocks, including rows not seeded yet, must have a
  -- unique instant throughout the reviewed horizon. Future distant DST is
  -- still checked when an occurrence is generated.
  if exists(select 1 from public.tasks t where t.user_id=uid and t.kind='routine' and t.archived_at is null
    and (t.routine_start_date is null or public._lifequest_routine_days(t.recurrence->'days') is null))
    then blockers:=array_append(blockers,'routine-definition');end if;
  if not ('scope'=any(blockers)) and exists(select 1 from public.tasks t
    cross join lateral generate_series(old_day::timestamp,(old_day+13)::timestamp,interval '1 day') d(day)
    where t.user_id=uid and t.kind='routine' and t.archived_at is null and t.schedule_time is not null
      and d.day::date>=t.routine_start_date
      and public._lifequest_routine_days(t.recurrence->'days') @> jsonb_build_array(extract(isodow from d.day)::int)
      and not exists(select 1 from public.task_occurrences o where o.user_id=uid and o.task_id=t.id and o.occurrence_date=d.day::date
         and (o.clock_override or o.planned_clock is distinct from t.schedule_time))
      and (lifequest_private.task_wall_instant(d.day::date,t.schedule_time,target) is null
        or (d.day::date=old_day and lifequest_private.task_wall_instant(d.day::date,t.schedule_time,target)<=checked)))
    then blockers:=array_append(blockers,'routine-horizon');end if;
  return blockers;
end;
$$;
revoke all on function lifequest_private.timezone_change_blockers(uuid,text,timestamptz) from public,anon,authenticated,service_role;

create or replace function lifequest_private._calendar_base_ensure_occurrences(p_date date)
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
      and p_date >= coalesce(tasks.routine_start_date,(tasks.created_at at time zone v_timezone)::date)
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

create or replace function lifequest_private._calendar_base_edit_reviewed_routine_clock(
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
  if coalesce(current_task.routine_start_date,(current_task.created_at at time zone tz)::date) <= today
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

create or replace function lifequest_private._calendar_base_move_one_off_task(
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
      and fixed.schedule_time is not null and coalesce(fixed.routine_start_date,(fixed.created_at at time zone tz)::date)<=p_target_day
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

create or replace function lifequest_private._calendar_base_repair_routine_occurrence_clock(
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
      and fixed.schedule_time is not null and coalesce(fixed.routine_start_date,(fixed.created_at at time zone tz)::date)<=p_target_day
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

create or replace function public.review_profile_timezone(p_target_zone text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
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
  blockers text[];
  occurrence_digest text;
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
    select id,title,schedule_time,duration_min,recurrence,created_at,routine_start_date
    from public.tasks where user_id=uid and kind='routine' and archived_at is null
  ), capped as (select * from eligible order by id limit 500)
  select (select count(*)::integer from eligible),
    coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',title,'clock',
      case when schedule_time is null then null else schedule_time::text end,
      'minutes',duration_min,'days',recurrence->'days','createdAt',created_at,'startDay',routine_start_date) order by id) from capped),'[]'::jsonb)
  into routine_count,routine_rows;
  select count(*)::integer into settled_count from public.task_occurrences
    where user_id=uid and status in ('done','skipped');
  select count(*)::integer into saved_prayers from public.prayer_occurrences
    where user_id=uid and occurrence_date>=earliest_day;
  blockers:=lifequest_private.timezone_change_blockers(uid,p_target_zone,checked_at);
  if pending_count>500 or routine_count>500 then
    if not ('scope'=any(blockers)) then blockers:=array_append(blockers,'scope');end if;
  end if;
  -- Bind review to all materialized pending rows, not just displayed one-offs.
  -- The digest does not expose private history or row contents.
  if not ('scope'=any(blockers)) then
    select md5(coalesce(jsonb_agg(jsonb_build_array(o.id,o.task_id,o.occurrence_date,o.scheduled_at,
      o.planned_clock,o.clock_override,o.status) order by o.id),'[]'::jsonb)::text) into occurrence_digest
    from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
    where o.user_id=uid and o.status='pending' and t.archived_at is null
      and (o.occurrence_date>=earliest_day or o.scheduled_at>=checked_at);
  end if;
  result:=jsonb_build_object(
    'owner',uid,'profileZone',saved.timezone,'targetZone',p_target_zone,'checkedAt',checked_at,
    'oldDay',old_day,'targetDay',target_day,'pendingCount',pending_count,'routineCount',routine_count,
    'settledCount',settled_count,'savedPrayerCount',saved_prayers,
    'prayersEnabled',coalesce(saved.prayer_location->>'enabled','true')='true',
    'prayerLocationConfigured',saved.prayer_location->>'lat' is not null and saved.prayer_location->>'lng' is not null,
    'quietStart',case when saved.quiet_hours_start is null then null else substring(saved.quiet_hours_start::text for 5) end,
    'quietEnd',case when saved.quiet_hours_end is null then null else substring(saved.quiet_hours_end::text for 5) end,
    'complete',pending_count<=500 and routine_count<=500,'pending',pending_rows,'routines',routine_rows,
    'applyAllowed',cardinality(blockers)=0,'applyBlockers',to_jsonb(blockers),'occurrenceDigest',occurrence_digest,
    'prayerLocationDigest',md5(coalesce(saved.prayer_location::text,'null'))
  );
  return result || jsonb_build_object('reviewRevision',md5((result-'checkedAt')::text));
end; $$;
revoke all on function public.review_profile_timezone(text) from public,anon,authenticated,service_role;
grant execute on function public.review_profile_timezone(text) to authenticated;

-- Exact reviewed transaction. No raw profile PATCH is accepted. Only future
-- pending instants change; earned history and elapsed/new-day accounting do not.
create function public.apply_reviewed_profile_timezone(
  p_expected_owner uuid,p_request_id uuid,p_expected_revision text,p_target_zone text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();p public.profiles%rowtype;prior lifequest_private.profile_timezone_changes%rowtype;
  review jsonb;checked timestamptz;today date;local_location jsonb;result jsonb;
  fixed_count int:=0;routine_count int:=0;
begin
  if uid is null or uid is distinct from p_expected_owner then raise exception 'Authentication required for this review' using errcode='28000';end if;
  if p_request_id is null or p_expected_revision is null or p_expected_revision !~ '^[0-9a-f]{32}$'
    or p_target_zone is null or length(p_target_zone)>100 then raise exception 'A valid reviewed timezone request is required' using errcode='22023';end if;
  perform lifequest_private.lock_calendar(uid);
  select * into prior from lifequest_private.profile_timezone_changes where user_id=uid and request_id=p_request_id;
  if found then
    if prior.reviewed_revision<>p_expected_revision or prior.new_zone<>p_target_zone then
      raise exception 'This request belongs to a different timezone review' using errcode='22023';
    end if;
    return prior.result;
  end if;
  select * into p from public.profiles where user_id=uid for update;
  if not found or p.onboarded_at is null then return jsonb_build_object('outcome','stale');end if;
  -- All canonical calendar writers hold the same owner lock, and direct
  -- task/profile edits must take its try-lock before committing.
  review:=public.review_profile_timezone(p_target_zone);
  if review->>'reviewRevision' is distinct from p_expected_revision then return jsonb_build_object('outcome','stale');end if;
  if not coalesce((review->>'applyAllowed')::boolean,false) then
    return jsonb_build_object('outcome','blocked','blockers',review->'applyBlockers');
  end if;
  checked:=public._now();today:=(checked at time zone p.timezone)::date;
  -- Re-evaluate the exact temporal boundary immediately before the writes.
  if cardinality(lifequest_private.timezone_change_blockers(uid,p_target_zone,checked))<>0 then return jsonb_build_object('outcome','stale');end if;

  -- Fixed timed one-offs retain their genuine instant and adopt its date/clock.
  update public.tasks t set schedule_time=(o.scheduled_at at time zone p_target_zone)::time
  from public.task_occurrences o where o.user_id=uid and t.user_id=uid and t.id=o.task_id
    and t.kind='one_off' and t.archived_at is null and o.status='pending' and o.scheduled_at>checked;
  update public.task_occurrences o set occurrence_date=(o.scheduled_at at time zone p_target_zone)::date,
    planned_clock=(o.scheduled_at at time zone p_target_zone)::time
  from public.tasks t where t.user_id=uid and t.id=o.task_id and o.user_id=uid and t.kind='one_off'
    and t.archived_at is null and o.status='pending' and o.scheduled_at>checked;
  get diagnostics fixed_count=row_count;

  -- Individually fixed routine entries retain their instant and date. Mark
  -- them explicit exceptions, even if originally just today's retained clock.
  update public.task_occurrences o set planned_clock=(o.scheduled_at at time zone p_target_zone)::time,clock_override=true
  from public.tasks t where t.user_id=uid and t.id=o.task_id and o.user_id=uid and t.kind='routine'
    and t.archived_at is null and o.status='pending' and o.scheduled_at>checked
    and (o.clock_override or o.planned_clock is distinct from t.schedule_time);
  get diagnostics routine_count=row_count;
  fixed_count:=fixed_count+routine_count;
  -- Ordinary routines retain the intended local date and wall-clock time.
  update public.task_occurrences o set scheduled_at=lifequest_private.task_wall_instant(o.occurrence_date,o.planned_clock,p_target_zone)
  from public.tasks t where t.user_id=uid and t.id=o.task_id and o.user_id=uid and t.kind='routine'
    and t.archived_at is null and o.status='pending' and o.occurrence_date>=today and o.planned_clock is not null
    and not o.clock_override and o.planned_clock is not distinct from t.schedule_time;
  get diagnostics routine_count=row_count;

  -- Preserve the existing daily-gift clock for old earned gift history.
  update public.x_rewards set gift_timezone=p.timezone
    where user_id=uid and last_gift_date is not null and gift_timezone is null;
  -- Existing prayer history is untouched. The old location is kept as a
  -- review draft, but no prayer alarms may start until a fresh location review.
  local_location:=coalesce(p.prayer_location,'{}'::jsonb)||jsonb_build_object('enabled',false,'timezone_review_required',true);
  update public.profiles set timezone=p_target_zone,timezone_changed_at=checked,
    legacy_medication_zone=coalesce(legacy_medication_zone,p.timezone),prayer_location=local_location
    where user_id=uid;
  result:=jsonb_build_object('outcome','applied','owner',uid,'requestId',p_request_id,'reviewRevision',p_expected_revision,
    'oldZone',p.timezone,'newZone',p_target_zone,'appliedAt',checked,'fixedEntries',fixed_count,
    'routineEntries',routine_count,'prayerReviewRequired',true);
  insert into lifequest_private.profile_timezone_changes(user_id,request_id,reviewed_revision,old_zone,new_zone,applied_at,result)
    values(uid,p_request_id,p_expected_revision,p.timezone,p_target_zone,checked,result);
  return result;
end;
$$;
revoke all on function public.apply_reviewed_profile_timezone(uuid,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.apply_reviewed_profile_timezone(uuid,uuid,text,text) to authenticated;

create or replace function lifequest_private._calendar_base_create_chat_task_batch(p_expected_owner uuid, p_request_id uuid, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid := auth.uid();
  v_timezone text;
  v_today date;
  v_row jsonb;
  v_day date;
  v_kind text;
  v_days jsonb;
  v_fingerprint bytea;
  v_ids uuid[] := array[]::uuid[];
  v_task_id uuid;
  v_prior public.chat_task_batch_receipts%rowtype;
begin
  if v_user is null or v_user is distinct from p_expected_owner then raise exception 'Authentication required for this review' using errcode='28000'; end if;
  if p_request_id is null or p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'A reviewed task list is required' using errcode='22023';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 8 then
    raise exception 'Review one to eight tasks' using errcode='22023';
  end if;
  v_fingerprint:=pg_catalog.sha256(pg_catalog.convert_to(p_rows::text,'UTF8'));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text||':chat:'||p_request_id::text,0));
  select * into v_prior from public.chat_task_batch_receipts where user_id=v_user and request_id=p_request_id;
  if found then
    if v_prior.request_fingerprint is distinct from v_fingerprint then
      raise exception 'This request ID belongs to a different review' using errcode='22023';
    end if;
    return jsonb_build_object('task_ids',v_prior.result_ids,'created',false);
  end if;
  select timezone into v_timezone from public.profiles where user_id=v_user;
  if not found then raise exception 'Profile not found' using errcode='P0002'; end if;
  v_today := (pg_catalog.timezone(v_timezone,public._now()))::date;
  for v_row in select value from pg_catalog.jsonb_array_elements(p_rows) loop
    if jsonb_typeof(v_row) is distinct from 'object' or jsonb_typeof(v_row->'title') is distinct from 'string'
      or length(btrim(v_row->>'title')) not between 1 and 120
      or jsonb_typeof(v_row->'effort') is distinct from 'number' or (v_row->>'effort') !~ '^[1-5]$'
      or jsonb_typeof(v_row->'important') is distinct from 'boolean'
      or (jsonb_typeof(v_row->'durationMinutes') is distinct from 'null' and
          (jsonb_typeof(v_row->'durationMinutes') is distinct from 'number' or (v_row->>'durationMinutes') !~ '^[0-9]{1,4}$' or (v_row->>'durationMinutes')::integer not between 1 and 1440))
      or jsonb_typeof(v_row->'day') is distinct from 'string' or (v_row->>'day') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Task review contains invalid details' using errcode='22023';
    end if;
    v_day := (v_row->>'day')::date;
    if v_day < v_today or v_day > v_today + 365 then
      raise exception 'Choose a date from today through the next year' using errcode='22023';
    end if;
    if v_row?'kind' and jsonb_typeof(v_row->'kind') is distinct from 'string' then
      raise exception 'Invalid reviewed task kind' using errcode='22023';
    end if;
    v_kind:=coalesce(v_row->>'kind','one_off');
    v_days:=null;
    if v_kind='routine' then
      if v_day<>v_today or jsonb_typeof(v_row->'routineDays') is distinct from 'array' then
        raise exception 'A starter routine begins on the current profile date with selected weekdays' using errcode='22023';
      end if;
      v_days:=v_row->'routineDays';
      if jsonb_array_length(v_days) not between 1 and 7 or exists(
        select 1 from jsonb_array_elements(v_days) d(value) where jsonb_typeof(d.value)<>'number' or d.value::text !~ '^[1-7]$'
      ) or (select count(distinct d.value) from jsonb_array_elements(v_days) d(value))<>jsonb_array_length(v_days) then
        raise exception 'Choose distinct ISO routine weekdays' using errcode='22023';
      end if;
    elsif v_kind<>'one_off' or v_row?'routineDays' then
      raise exception 'Invalid reviewed task kind or recurrence' using errcode='22023';
    end if;
    select c.task_id into v_task_id from lifequest_private._calendar_base_create_task(
      v_row->>'title',v_kind,(v_row->>'effort')::smallint,(v_row->>'important')::boolean,
      null,(v_row->>'durationMinutes')::integer,case when v_kind='routine' then jsonb_build_object('days',v_days) else null end,
      case when v_kind='routine' then null else v_day end
    ) c;
    if v_task_id is null then raise exception 'Task creation was not confirmed'; end if;
    v_ids := pg_catalog.array_append(v_ids,v_task_id);
  end loop;
  insert into public.chat_task_batch_receipts(user_id,request_id,request_fingerprint,result_ids)
    values(v_user,p_request_id,v_fingerprint,v_ids);
  return jsonb_build_object('task_ids',v_ids,'created',true);
end; $$;

create or replace function lifequest_private._calendar_base_import_guest_task(p_import_id uuid,p_title text,p_kind text,p_effort smallint,p_important boolean,p_schedule_time time,p_duration_min integer,p_recurrence jsonb,p_occurrence_date date)returns table(task_id uuid,occurrence_id uuid,imported boolean)language plpgsql security definer set search_path='' as $function$ declare v_user_id uuid:=auth.uid();v_task_id uuid;v_occurrence_id uuid;begin if v_user_id is null then raise exception 'Authentication required' using errcode='28000';end if;if p_import_id is null then raise exception 'Import ID is required' using errcode='22023';end if;perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user_id::text||':'||p_import_id::text,0));select r.task_id,r.occurrence_id into v_task_id,v_occurrence_id from public.guest_task_import_receipts r where r.user_id=v_user_id and r.import_id=p_import_id;if found then return query select v_task_id,v_occurrence_id,false;return;end if;select c.task_id,c.occurrence_id into v_task_id,v_occurrence_id from lifequest_private._calendar_base_create_task(p_title,p_kind,p_effort,p_important,p_schedule_time,p_duration_min,p_recurrence,p_occurrence_date)c;insert into public.guest_task_import_receipts(user_id,import_id,task_id,occurrence_id)values(v_user_id,p_import_id,v_task_id,v_occurrence_id);return query select v_task_id,v_occurrence_id,true;end;$function$;


-- Once the saved calendar has changed, an old client cannot reinterpret a
-- wall clock under the new zone without explicitly naming that zone and day.
create function lifequest_private.assert_reviewed_calendar(uid uuid,zone text,day date)
returns void language plpgsql security definer set search_path='' as $$
declare actual_zone text;
begin
  if uid is null then raise exception 'Authentication required' using errcode='28000';end if;
  perform lifequest_private.lock_calendar(uid);
  select timezone into actual_zone from public.profiles where user_id=uid;
  if not found or actual_zone is distinct from zone or (public._now() at time zone actual_zone)::date is distinct from day then
    raise exception 'The saved calendar changed. Refresh and review the task again.' using errcode='40001';
  end if;
end;$$;
revoke all on function lifequest_private.assert_reviewed_calendar(uuid,text,date) from public,anon,authenticated,service_role;

create function public.create_reviewed_task(
  p_expected_timezone text,p_expected_day date,p_title text,p_kind text,p_effort smallint,
  p_important boolean,p_schedule_time time,p_duration_min integer,p_recurrence jsonb,p_occurrence_date date
) returns table(task_id uuid,occurrence_id uuid) language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.assert_reviewed_calendar(auth.uid(),p_expected_timezone,p_expected_day);
  return query select * from lifequest_private._calendar_base_create_task(p_title,p_kind,p_effort,p_important,p_schedule_time,p_duration_min,p_recurrence,p_occurrence_date);
end;$$;
revoke all on function public.create_reviewed_task(text,date,text,text,smallint,boolean,time,integer,jsonb,date) from public,anon,authenticated,service_role;
grant execute on function public.create_reviewed_task(text,date,text,text,smallint,boolean,time,integer,jsonb,date) to authenticated;

create function public.move_reviewed_one_off_task(
 p_expected_timezone text,p_review_day date,p_occurrence_id uuid,p_expected_at timestamptz,p_expected_duration integer,
 p_expected_day date,p_target_day date,p_time time,p_study_blocks jsonb default '[]'
) returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.assert_reviewed_calendar(auth.uid(),p_expected_timezone,p_review_day);
  return lifequest_private._calendar_base_move_one_off_task(p_occurrence_id,p_expected_at,p_expected_duration,p_expected_day,p_target_day,p_time,p_study_blocks);
end;$$;
revoke all on function public.move_reviewed_one_off_task(text,date,uuid,timestamptz,integer,date,date,time,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.move_reviewed_one_off_task(text,date,uuid,timestamptz,integer,date,date,time,jsonb) to authenticated;

create function public.import_reviewed_guest_task(
 p_expected_timezone text,p_expected_day date,p_import_id uuid,p_title text,p_kind text,p_effort smallint,
 p_important boolean,p_schedule_time time,p_duration_min integer,p_recurrence jsonb,p_occurrence_date date
) returns table(task_id uuid,occurrence_id uuid,imported boolean) language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  -- A confirmed old import receipt remains recoverable even after travel.
  if exists(select 1 from public.guest_task_import_receipts where user_id=auth.uid() and import_id=p_import_id) then
    return query select * from lifequest_private._calendar_base_import_guest_task(p_import_id,p_title,p_kind,p_effort,p_important,p_schedule_time,p_duration_min,p_recurrence,p_occurrence_date);
    return;
  end if;
  perform lifequest_private.assert_reviewed_calendar(auth.uid(),p_expected_timezone,p_expected_day);
  return query select * from lifequest_private._calendar_base_import_guest_task(p_import_id,p_title,p_kind,p_effort,p_important,p_schedule_time,p_duration_min,p_recurrence,p_occurrence_date);
end;$$;
revoke all on function public.import_reviewed_guest_task(text,date,uuid,text,text,smallint,boolean,time,integer,jsonb,date) from public,anon,authenticated,service_role;
grant execute on function public.import_reviewed_guest_task(text,date,uuid,text,text,smallint,boolean,time,integer,jsonb,date) to authenticated;

create or replace function public.create_task(p_title text, p_kind text, p_effort smallint, p_important boolean, p_schedule_time time without time zone, p_duration_min integer, p_recurrence jsonb, p_occurrence_date date)
returns TABLE(task_id uuid, occurrence_id uuid) language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  if exists(select 1 from public.profiles where user_id=auth.uid() and timezone_changed_at is not null) then
    raise exception 'The calendar clock changed. Update LifeQuest and review this task again.' using errcode='40001';
  end if;
  return query select * from lifequest_private._calendar_base_create_task(p_title, p_kind, p_effort, p_important, p_schedule_time, p_duration_min, p_recurrence, p_occurrence_date);
end;
$$;

create or replace function public.move_one_off_task(p_occurrence_id uuid, p_expected_at timestamp with time zone, p_expected_duration integer, p_expected_day date, p_target_day date, p_time time without time zone, p_study_blocks jsonb DEFAULT '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  if exists(select 1 from public.profiles where user_id=auth.uid() and timezone_changed_at is not null) then
    raise exception 'The calendar clock changed. Update LifeQuest and review this task again.' using errcode='40001';
  end if;
  return lifequest_private._calendar_base_move_one_off_task(p_occurrence_id, p_expected_at, p_expected_duration, p_expected_day, p_target_day, p_time, p_study_blocks);
end;
$$;

create or replace function public.import_guest_task(p_import_id uuid, p_title text, p_kind text, p_effort smallint, p_important boolean, p_schedule_time time without time zone, p_duration_min integer, p_recurrence jsonb, p_occurrence_date date)
returns TABLE(task_id uuid, occurrence_id uuid, imported boolean) language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  if exists(select 1 from public.profiles where user_id=auth.uid() and timezone_changed_at is not null) then
    raise exception 'The calendar clock changed. Update LifeQuest and review this task again.' using errcode='40001';
  end if;
  return query select * from lifequest_private._calendar_base_import_guest_task(p_import_id, p_title, p_kind, p_effort, p_important, p_schedule_time, p_duration_min, p_recurrence, p_occurrence_date);
end;
$$;

create or replace function public.edit_routine_task(p_task_id uuid, p_expected jsonb, p_title text, p_effort smallint, p_important boolean, p_duration_min integer, p_days jsonb)
returns text language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  if exists(select 1 from public.profiles where user_id=auth.uid() and timezone_changed_at is not null) then
    raise exception 'The calendar clock changed. Update LifeQuest and review this task again.' using errcode='40001';
  end if;
  return lifequest_private._calendar_base_edit_routine_task(p_task_id, p_expected, p_title, p_effort, p_important, p_duration_min, p_days);
end;
$$;
