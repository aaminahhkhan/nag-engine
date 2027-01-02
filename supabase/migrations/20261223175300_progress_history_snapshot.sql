-- One bounded, read-only account-owned query for the Progress journal.
-- RLS remains active (security invoker); no names, notes, or ledger mutation.
create index if not exists task_occurrences_user_date_idx on public.task_occurrences (user_id, occurrence_date);
create function public.progress_history_snapshot(expected_owner uuid, expected_zone text, expected_today date, window_days integer)
returns jsonb
language plpgsql stable security invoker set search_path=''
as $$
declare uid uuid:=auth.uid();tz text;today date; result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then
  raise exception 'account_changed' using errcode='42501';
 end if;
 if window_days is null or window_days not in (7,14,30) then
  raise exception 'invalid_progress_window' using errcode='22023';
 end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
  raise exception 'calendar_changed' using errcode='22023';
 end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today then
  raise exception 'calendar_changed' using errcode='22023';
 end if;
 -- Aggregate existing records, including archived occurrences. No occurrence
 -- generation, day closure, reward change or guessing that an empty date
 -- had zero commitments.
 with counts as (
  select o.occurrence_date as d,
   count(*) filter(where o.status='done') as done,
   count(*) filter(where o.status='pending') as pending,
   count(*) filter(where o.status='skipped') as skipped,
   coalesce(sum(o.xp_awarded) filter(where o.status='done'),0) as task_xp,
   coalesce(sum(o.coins_awarded) filter(where o.status='done'),0) as task_coins
  from public.task_occurrences o
  where o.user_id=uid and o.occurrence_date between today-window_days+1 and today
  group by o.occurrence_date
 ), calendar as (
  select today-window_days+1+n as d from pg_catalog.generate_series(0,window_days-1) n
 )
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
  'day',calendar.d,'closed',closure.date is not null,
  'done',coalesce(counts.done,0),'pending',coalesce(counts.pending,0),'skipped',coalesce(counts.skipped,0),
  'task_xp',coalesce(counts.task_xp,0),'task_coins',coalesce(counts.task_coins,0)) order by calendar.d)
 into result from calendar left join counts on counts.d=calendar.d
 left join public.day_closures closure on closure.user_id=uid and closure.date=calendar.d;
 return pg_catalog.jsonb_build_object('owner_id',uid,'profile_day',today,'profile_timezone',tz,'window_days',window_days,'days',result);
end;
$$;
revoke all on function public.progress_history_snapshot(uuid,text,date,integer) from public,anon,authenticated,service_role;
grant execute on function public.progress_history_snapshot(uuid,text,date,integer) to authenticated;
