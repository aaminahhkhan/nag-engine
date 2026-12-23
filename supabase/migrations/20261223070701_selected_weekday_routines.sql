-- Lock routine definitions while seeding so an edit/stop cannot race a stale insert.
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

  if p_date is null then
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
        else pg_catalog.timezone(v_timezone, p_date + v_task.schedule_time)
      end
    )
    on conflict (task_id, occurrence_date) do nothing;

    get diagnostics v_rows = row_count;
    v_inserted := v_inserted + v_rows;
  end loop;

  return v_inserted;
end;
$function$;

-- One bounded request for the seven-day Agenda and rolling reminder window.
create function public.prepare_routine_week(p_date date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  tz text;
  n integer := 0;
  i integer;
begin
  if uid is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select timezone into tz from public.profiles where user_id=uid;
  if not found then raise exception 'Profile not found' using errcode='P0002'; end if;
  if p_date is distinct from public._profile_local_date(public._now(),tz)
    then raise exception 'Routine week must start on the current profile date' using errcode='22023'; end if;
  -- Today is already ensured by the ordinary refresh.
  for i in 1..6 loop
    n := n + public.ensure_occurrences(p_date+i);
  end loop;
  return n;
end;
$$;
revoke all on function public.prepare_routine_week(date) from public,anon,authenticated,service_role;
grant execute on function public.prepare_routine_week(date) to authenticated;

-- Normalize canonical values for a stale-edit check. Invalid legacy values can
-- be repaired explicitly but are never silently replaced with a daily schedule.
create function public._lifequest_routine_days(value jsonb)
returns jsonb
language plpgsql immutable
set search_path = ''
as $$
declare result jsonb;
begin
  if pg_catalog.jsonb_typeof(value) is distinct from 'array' then return null; end if;
  if pg_catalog.jsonb_array_length(value) not between 1 and 7 then return null; end if;
  if exists(select 1 from pg_catalog.jsonb_array_elements(value) as v(day)
    where pg_catalog.jsonb_typeof(day) <> 'number' or day::text !~ '^[1-7]$') then return null; end if;
  select pg_catalog.jsonb_agg(weekday_num order by weekday_num) into result
    from (select distinct v.day::text::integer as weekday_num from pg_catalog.jsonb_array_elements(value) as v(day)) days;
  return result;
end;
$$;
revoke all on function public._lifequest_routine_days(jsonb) from public,anon,authenticated,service_role;

-- Update just this series, not the current day's occurrence or earned history.
create function public.edit_routine_task(p_task_id uuid,p_expected jsonb,p_title text,
  p_effort smallint,p_important boolean,p_duration_min integer,p_days jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  tz text;
  today date;
  current_task public.tasks%rowtype;
  days jsonb := public._lifequest_routine_days(p_days);
begin
  if uid is null then raise exception 'Authentication required' using errcode='28000'; end if;
  perform public._assert_not_in_cooldown(uid);
  if days is null or p_title is null or pg_catalog.btrim(p_title)='' or
     p_effort is null or p_effort not between 1 and 5 or
     p_important is null or (p_duration_min is not null and p_duration_min not between 1 and 1440)
     then raise exception 'Invalid routine details' using errcode='22023'; end if;
  select timezone into tz from public.profiles where user_id=uid;
  if not found then raise exception 'Profile not found' using errcode='P0002'; end if;
  today := public._profile_local_date(public._now(),tz);
  select * into current_task from public.tasks
    where id=p_task_id and user_id=uid and kind='routine' and archived_at is null for update;
  if not found or p_expected is distinct from pg_catalog.jsonb_build_object(
      'title',current_task.title,'effort',current_task.effort,'important',current_task.important,
      'duration_min',current_task.duration_min,'days',public._lifequest_routine_days(current_task.recurrence->'days'))
    then return 'stale'; end if;
  update public.tasks set title=pg_catalog.btrim(p_title),effort=p_effort,important=p_important,
    duration_min=p_duration_min,recurrence=pg_catalog.jsonb_build_object('days',days)
    where id=p_task_id and user_id=uid;
  -- Pending future entries have no earned history. Never touch completed/skipped
  -- rows, past days, or today's existing entry, regardless of repeat changes.
  delete from public.task_occurrences where task_id=p_task_id and user_id=uid
    and occurrence_date>today and status='pending' and xp_awarded=0 and coins_awarded=0
    and not (days @> pg_catalog.jsonb_build_array(extract(isodow from occurrence_date)::integer));
  return 'saved';
end;
$$;
revoke all on function public.edit_routine_task(uuid,jsonb,text,smallint,boolean,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.edit_routine_task(uuid,jsonb,text,smallint,boolean,integer,jsonb) to authenticated;
