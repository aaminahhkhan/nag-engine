-- Milestone 9b: Automatic server-side promise evaluation (no manual "I broke it" self-reporting).
-- Checks task_linked, prayer_linked, and streak promises against real DB state.

create or replace function public.evaluate_promises(p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
  v_timezone text;
  v_today date;
  v_yesterday date;
  v_promise record;
  v_total_tasks integer;
  v_done_tasks integer;
  v_total_prayers integer;
  v_done_prayers integer;
  v_streak integer;
  v_trust_res jsonb;
  v_delta integer;
  v_total_delta integer := 0;
  v_broken_count integer := 0;
  v_kept_count integer := 0;
  v_latest_trust integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  v_today := coalesce(p_date, (v_now at time zone coalesce(v_timezone, 'UTC'))::date);
  v_yesterday := v_today - 1;

  select state.streak_current, state.trust
  into v_streak, v_latest_trust
  from public.user_state as state
  where state.user_id = v_user_id;

  -- 1. Evaluate YESTERDAY for any active checkable promise created before today
  --    that has no result yet -> if requirements weren't met, auto-mark BROKEN.
  for v_promise in
    select p.id, p.check_type, p.weight, p.starts_at
    from public.promises as p
    where p.user_id = v_user_id
      and p.status = 'active'
      and p.check_type in ('task_linked', 'prayer_linked', 'streak')
      and (p.starts_at at time zone coalesce(v_timezone, 'UTC'))::date <= v_yesterday
      and not exists (
        select 1 from public.promise_results as pr
        where pr.promise_id = p.id and pr.result_date = v_yesterday
      )
  loop
    if v_promise.check_type = 'task_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where status = 'done')::integer
      into v_total_tasks, v_done_tasks
      from public.task_occurrences as occ
      where occ.user_id = v_user_id and occ.occurrence_date = v_yesterday;

      if v_total_tasks > 0 and v_done_tasks < v_total_tasks then
        v_trust_res := public.adjust_trust(
          v_user_id, -greatest(4, v_promise.weight * 2), 'promise_broken_auto', 'promise', v_promise.id
        );
        v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
        insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
        values (v_user_id, v_promise.id, v_yesterday, 'broken', v_delta);
        v_total_delta := v_total_delta + v_delta;
        v_broken_count := v_broken_count + 1;
      end if;
    elsif v_promise.check_type = 'prayer_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where status = 'done')::integer
      into v_total_prayers, v_done_prayers
      from public.prayer_occurrences as po
      where po.user_id = v_user_id and po.occurrence_date = v_yesterday;

      if v_total_prayers > 0 and v_done_prayers < v_total_prayers then
        v_trust_res := public.adjust_trust(
          v_user_id, -greatest(4, v_promise.weight * 2), 'promise_broken_auto', 'promise', v_promise.id
        );
        v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
        insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
        values (v_user_id, v_promise.id, v_yesterday, 'broken', v_delta);
        v_total_delta := v_total_delta + v_delta;
        v_broken_count := v_broken_count + 1;
      end if;
    end if;
  end loop;

  -- 2. Evaluate TODAY for active checkable promises -> if met, auto-mark KEPT.
  for v_promise in
    select p.id, p.check_type, p.weight
    from public.promises as p
    where p.user_id = v_user_id
      and p.status = 'active'
      and p.check_type in ('task_linked', 'prayer_linked', 'streak')
      and not exists (
        select 1 from public.promise_results as pr
        where pr.promise_id = p.id and pr.result_date = v_today
      )
  loop
    if v_promise.check_type = 'task_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where status = 'done')::integer
      into v_total_tasks, v_done_tasks
      from public.task_occurrences as occ
      where occ.user_id = v_user_id and occ.occurrence_date = v_today;

      if v_total_tasks > 0 and v_done_tasks = v_total_tasks then
        v_trust_res := public.adjust_trust(
          v_user_id, v_promise.weight, 'promise_kept_auto', 'promise', v_promise.id
        );
        v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
        insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
        values (v_user_id, v_promise.id, v_today, 'kept', v_delta);
        v_total_delta := v_total_delta + v_delta;
        v_kept_count := v_kept_count + 1;
      end if;
    elsif v_promise.check_type = 'prayer_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where status = 'done')::integer
      into v_total_prayers, v_done_prayers
      from public.prayer_occurrences as po
      where po.user_id = v_user_id and po.occurrence_date = v_today;

      if v_total_prayers >= 5 and v_done_prayers = v_total_prayers then
        v_trust_res := public.adjust_trust(
          v_user_id, v_promise.weight, 'promise_kept_auto', 'promise', v_promise.id
        );
        v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
        insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
        values (v_user_id, v_promise.id, v_today, 'kept', v_delta);
        v_total_delta := v_total_delta + v_delta;
        v_kept_count := v_kept_count + 1;
      end if;
    elsif v_promise.check_type = 'streak' then
      if coalesce(v_streak, 0) >= 3 then
        v_trust_res := public.adjust_trust(
          v_user_id, v_promise.weight, 'promise_kept_auto', 'promise', v_promise.id
        );
        v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
        insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
        values (v_user_id, v_promise.id, v_today, 'kept', v_delta);
        v_total_delta := v_total_delta + v_delta;
        v_kept_count := v_kept_count + 1;
      end if;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'kept_count', v_kept_count,
    'broken_count', v_broken_count,
    'trust_delta', v_total_delta,
    'trust', v_latest_trust
  );
end;
$function$;

revoke all on function public.evaluate_promises(date) from public, anon, authenticated, service_role;
grant execute on function public.evaluate_promises(date) to authenticated;
grant execute on function public.evaluate_promises(date) to service_role;
