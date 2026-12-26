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
    select o.id, o.task_id, t.title,o.occurrence_date,o.scheduled_at,t.duration_min
    from public.task_occurrences o
    join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
    where o.user_id=uid and o.status='pending' and t.kind='one_off' and t.archived_at is null
      and (o.occurrence_date>=earliest_day or o.scheduled_at>=checked_at)
  ), capped as (
    select * from eligible order by occurrence_date,scheduled_at nulls last,id limit 500
  )
  select (select count(*)::integer from eligible),
    coalesce((select jsonb_agg(jsonb_build_object('id',id,'taskId',task_id,'title',title,
      'day',occurrence_date,'scheduledAt',scheduled_at,'minutes',duration_min)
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
