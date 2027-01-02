-- A delayed, skipped or legacy day-close request must never reorder the
-- canonical progression ledger. All public paths share the calendar lock.
create or replace function public.close_day(p_date date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 tz text;
 today date;
 latest date;
 next_day date;
 outcome jsonb;
 total integer;
 done integer;
 missed integer;
 min_ratio numeric;
 good boolean;
 state_row public.user_state%rowtype;
begin
 if uid is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_date is null then raise exception 'Date is required' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select timezone into tz from public.profiles where user_id=uid;
 if not found then raise exception 'Profile not found' using errcode='P0002';end if;
 today := (public._now() at time zone coalesce(tz,'UTC'))::date;
 if p_date>=today then raise exception 'Cannot close today or a future date (% >= %)',p_date,today using errcode='22023';end if;
 -- Existing receipts remain readable and cannot award anything again,
 -- even after leaving the seven-day automatic recovery window.
 if exists(select 1 from public.day_closures where user_id=uid and date=p_date) then
  return lifequest_private._calendar_base_close_day(p_date);
 end if;
 if p_date<today-7 then raise exception 'Date outside the seven-day recovery window' using errcode='22023';end if;
 select max(date) into latest from public.day_closures where user_id=uid;
 if latest is not null and p_date<latest then
  -- Legacy installations may already have a hole preceding a closed day.
  -- Record the known factual snapshot without retroactive progression.
  select * into state_row from public.user_state where user_id=uid for update;
  if not found then raise exception 'User state not found' using errcode='P0002';end if;
  select count(*)::integer,count(*) filter(where o.status='done')::integer,
   count(*) filter(where o.status<>'done' and t.important)::integer
  into total,done,missed
  from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=o.user_id
  where o.user_id=uid and o.occurrence_date=p_date;
  select (value #>> '{}')::numeric into min_ratio from public.config where key='good_day_min_ratio';
  good:=case when total=0 then false else done::numeric/total>=coalesce(min_ratio,0.70) end;
  insert into public.day_closures(user_id,date,tasks_total,tasks_done,good_day)
  values(uid,p_date,total,done,good);
  return pg_catalog.jsonb_build_object('date',p_date,'tasks_total',total,'tasks_done',done,
   'good_day',good,'missed_important',missed,'streak_before',state_row.streak_current,
   'streak_current',state_row.streak_current,'streak_best',state_row.streak_best,
   'trust',state_row.trust,'trust_delta',0,'already_closed',false,'historical_only',true);
 end if;
 -- A client cannot skip a still-recoverable missed day by closing a later
 -- date first. Bound the loop to seven dates, never invent task occurrences,
 -- and retain the existing neutral treatment of dates with zero saved tasks.
 next_day:=greatest(today-7,coalesce(latest+1,today-7));
 while next_day<=p_date loop
  outcome:=lifequest_private._calendar_base_close_day(next_day);
  next_day:=next_day+1;
 end loop;
 return outcome;
end;
$$;
revoke all on function public.close_day(date) from public,anon,authenticated,service_role;
grant execute on function public.close_day(date) to authenticated,service_role;

-- Developer-only seeding deliberately builds fictional history up to 60
-- days; keep that isolated tool on its existing explicitly gated path.
create or replace function public.dev_seed_history(
  p_days integer,
  p_completion_ratio numeric
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_timezone text;
  v_today date;
  v_days integer := greatest(1, least(coalesce(p_days, 7), 60));
  v_ratio numeric := greatest(0.0, least(coalesce(p_completion_ratio, 1.0), 1.0));
  v_task_ids uuid[];
  v_t1 uuid;
  v_t2 uuid;
  v_t3 uuid;
  v_t4 uuid;
  v_i integer;
  v_idx integer;
  v_date date;
  v_done_target integer;
  v_occ_id uuid;
  v_xp integer;
  v_coins integer;
  v_level_xp_base numeric;
  v_xp_total integer;
  v_coins_total integer;
  v_level integer;
  v_last_closure jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  perform public._assert_dev_tools_enabled();
  perform lifequest_private.lock_calendar(v_user_id);

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  v_today := (pg_catalog.now() at time zone coalesce(v_timezone, 'UTC'))::date;

  -- Clear prior day_closures in the seeded window so re-seeding is deterministic
  delete from public.day_closures as dc
  where dc.user_id = v_user_id
    and dc.date >= (v_today - v_days)
    and dc.date < v_today;

  -- Create 4 realistic seed tasks (1st is important)
  insert into public.tasks (user_id, title, kind, effort, important)
  values (v_user_id, 'Deep work session', 'routine', 3, true)
  returning id into v_t1;

  insert into public.tasks (user_id, title, kind, effort, important)
  values (v_user_id, 'Read 15 pages', 'routine', 2, false)
  returning id into v_t2;

  insert into public.tasks (user_id, title, kind, effort, important)
  values (v_user_id, 'Exercise 20 min', 'routine', 2, false)
  returning id into v_t3;

  insert into public.tasks (user_id, title, kind, effort, important)
  values (v_user_id, 'Evening review', 'routine', 1, false)
  returning id into v_t4;

  v_task_ids := array[v_t1, v_t2, v_t3, v_t4];
  v_done_target := pg_catalog.round(4 * v_ratio)::integer;

  select coalesce((config.value #>> '{}')::numeric, 50) into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  for v_i in reverse v_days..1 loop
    v_date := v_today - v_i;

    -- Remove any existing occurrences on v_date so seed is clean for that day
    delete from public.task_occurrences as occ
    where occ.user_id = v_user_id
      and occ.occurrence_date = v_date;

    for v_idx in 1..4 loop
      if v_idx <= v_done_target then
        v_xp := case when v_idx = 1 then 45 when v_idx in (2, 3) then 20 else 10 end;
        v_coins := pg_catalog.floor(v_xp::numeric / 5)::integer;

        insert into public.task_occurrences (
          user_id, task_id, occurrence_date, status, completed_at, xp_awarded, coins_awarded
        ) values (
          v_user_id, v_task_ids[v_idx], v_date, 'done', (v_date + time '18:00') at time zone coalesce(v_timezone, 'UTC'), v_xp, v_coins
        )
        returning id into v_occ_id;

        insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
        values (v_user_id, v_xp, 'task_completed', 'task_occurrence', v_occ_id);

        insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
        values (v_user_id, v_coins, 'task_completed', 'task_occurrence', v_occ_id);
      else
        insert into public.task_occurrences (
          user_id, task_id, occurrence_date, status, xp_awarded, coins_awarded
        ) values (
          v_user_id, v_task_ids[v_idx], v_date, 'pending', 0, 0
        );
      end if;
    end loop;

    select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_xp_total
    from public.xp_ledger as ledger where ledger.user_id = v_user_id;
    select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_coins_total
    from public.coin_ledger as ledger where ledger.user_id = v_user_id;
    v_level := pg_catalog.floor(pg_catalog.sqrt(greatest(v_xp_total, 0)::numeric / v_level_xp_base))::integer + 1;

    update public.user_state as state
    set xp_total = v_xp_total,
        coins = v_coins_total,
        level = v_level
    where state.user_id = v_user_id;

    v_last_closure := lifequest_private._calendar_base_close_day(v_date);
  end loop;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'days_seeded', v_days,
    'completion_ratio', v_ratio,
    'last_closure', v_last_closure
  );
end;
$function$;

revoke all on function public.dev_seed_history(integer,numeric) from public,anon,authenticated,service_role;
grant execute on function public.dev_seed_history(integer,numeric) to authenticated,service_role;

create or replace function public.evaluate_promises(p_date date default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;past_day date;
begin
 if uid is null then raise exception 'Authentication required' using errcode='28000';end if;
 perform lifequest_private.lock_calendar(uid);
 select coalesce(timezone,'UTC') into tz from public.profiles where user_id=uid;
 if not found then raise exception 'Profile not found' using errcode='P0002';end if;
 today:=(public._now() at time zone tz)::date;
 if p_date is not null and p_date<>today then raise exception 'Promise evaluation uses the current profile day' using errcode='22023';end if;
 if exists(select 1 from public.promises where user_id=uid and status='active' and check_type='streak')
 and exists(select 1 from public.task_occurrences o where o.user_id=uid and o.occurrence_date between today-7 and today-1
   and not exists(select 1 from public.day_closures d where d.user_id=uid and d.date=o.occurrence_date)) then
  -- Fill past holes in order, including legacy holes before an existing
  -- latest receipt. Never use a stale streak merely because another caller
  -- did not yet run startup recovery.
  for past_day in select g::date from pg_catalog.generate_series(today-7,today-1,interval '1 day') g order by g loop
   perform public.close_day(past_day);
  end loop;
 end if;
 return lifequest_private._calendar_base_evaluate_promises(p_date);
end;
$$;
revoke all on function public.evaluate_promises(date) from public,anon,authenticated,service_role;
grant execute on function public.evaluate_promises(date) to authenticated,service_role;
