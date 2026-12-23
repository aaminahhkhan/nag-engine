-- Finalize a prayer-linked promise only after the full original timetable has ended.
create or replace function public.evaluate_promises(p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_today date;
  v_yesterday date;
  v_promise record;
  v_total_tasks integer;
  v_done_tasks integer;
  v_total_prayers integer;
  v_done_prayers integer;
  v_last_prayer_end timestamptz;
  v_streak integer;
  v_other_active integer;
  v_collateral_used_today integer;
  v_collateral_remaining integer;
  v_collateral_penalty integer;
  v_trust_res jsonb;
  v_delta integer;
  v_collateral_delta integer;
  v_total_delta integer := 0;
  v_broken_count integer := 0;
  v_kept_count integer := 0;
  v_latest_trust integer;
  v_is_broken boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if v_timezone is null then raise exception 'Profile not found' using errcode='P0002'; end if;
  v_today := (v_now at time zone v_timezone)::date;
  if p_date is not null and p_date<>v_today then
    raise exception 'Promise evaluation uses the current profile day' using errcode='22023';
  end if;
  v_yesterday := v_today - 1;

  select state.streak_current::integer, state.trust::integer
  into v_streak, v_latest_trust
  from public.user_state as state
  where state.user_id = v_user_id for update;

  for v_promise in
    select p.id, p.check_type, p.weight, p.starts_at
    from public.promises as p
    where p.user_id = v_user_id
      and p.status = 'active'
      and p.check_type in ('task_linked', 'prayer_linked', 'streak')
      and (p.starts_at at time zone coalesce(v_timezone, 'UTC'))::date <= v_yesterday
      and (p.ends_at is null or (p.ends_at at time zone coalesce(v_timezone, 'UTC'))::date >= v_yesterday)
      and not exists (
        select 1 from public.promise_results as pr
        where pr.promise_id = p.id and pr.result_date = v_yesterday
      )
    order by p.created_at asc, p.id asc
  loop
    v_is_broken := false;

    if v_promise.check_type = 'task_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where occ.status = 'done')::integer
      into v_total_tasks, v_done_tasks
      from public.task_occurrences as occ
      where occ.user_id = v_user_id and occ.occurrence_date = v_yesterday;

      if v_total_tasks > 0 and v_done_tasks < v_total_tasks then
        v_is_broken := true;
      end if;
    elsif v_promise.check_type = 'prayer_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where po.status = 'done')::integer,
             pg_catalog.max(po.window_end)
      into v_total_prayers, v_done_prayers,v_last_prayer_end
      from public.prayer_occurrences as po
      where po.user_id = v_user_id and po.occurrence_date = v_yesterday;

      -- Incomplete/unavailable evidence is never a broken promise. Isha may
      -- still be in its valid window after midnight. Finalize only when the
      -- complete original prayer day's last window has actually ended.
      if v_total_prayers<>5 or v_last_prayer_end is null or v_last_prayer_end>v_now then continue; end if;
      if v_done_prayers=5 then
        v_trust_res:=public.adjust_trust(v_user_id,2,'promise_kept_auto','promise',v_promise.id);
        v_delta:=coalesce((v_trust_res->>'trust_delta')::integer,0);
        v_latest_trust:=coalesce((v_trust_res->>'trust')::integer,v_latest_trust);
        insert into public.promise_results(user_id,promise_id,result_date,result,trust_delta)
        values(v_user_id,v_promise.id,v_yesterday,'kept',v_delta);
        v_total_delta:=v_total_delta+v_delta;
        v_kept_count:=v_kept_count+1;
        continue;
      end if;
      v_is_broken:=true;
    elsif v_promise.check_type = 'streak' then
      if coalesce(v_streak, 0) = 0 then
        v_is_broken := true;
      end if;
    end if;

    if v_is_broken then
      v_trust_res := public.adjust_trust(
        v_user_id, -8, 'promise_broken_auto', 'promise', v_promise.id
      );
      v_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
      v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);

      select pg_catalog.count(*)::integer into v_other_active
      from public.promises as other_p
      where other_p.user_id = v_user_id
        and other_p.status = 'active'
        and other_p.id <> v_promise.id;

      select coalesce(pg_catalog.sum(-tl.delta), 0)::integer into v_collateral_used_today
      from public.trust_ledger as tl
      where tl.user_id = v_user_id
        and tl.reason = 'promise_broken_collateral'
        and (tl.created_at at time zone coalesce(v_timezone, 'UTC'))::date = v_today;

      v_collateral_remaining := greatest(0, 3 - v_collateral_used_today);
      v_collateral_penalty := least(v_other_active, v_collateral_remaining);
      v_collateral_delta := 0;

      if v_collateral_penalty > 0 then
        v_trust_res := public.adjust_trust(
          v_user_id, -v_collateral_penalty, 'promise_broken_collateral', 'promise', v_promise.id
        );
        v_collateral_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
        v_latest_trust := coalesce((v_trust_res ->> 'trust')::integer, v_latest_trust);
      end if;

      insert into public.promise_results (user_id, promise_id, result_date, result, trust_delta)
      values (v_user_id, v_promise.id, v_yesterday, 'broken', v_delta + v_collateral_delta);

      v_total_delta := v_total_delta + v_delta + v_collateral_delta;
      v_broken_count := v_broken_count + 1;
    end if;
  end loop;

  for v_promise in
    select p.id, p.check_type, p.weight
    from public.promises as p
    where p.user_id = v_user_id
      and p.status = 'active'
      and p.check_type in ('task_linked', 'prayer_linked', 'streak')
      and (p.ends_at is null or (p.ends_at at time zone coalesce(v_timezone, 'UTC'))::date >= v_today)
      and not exists (
        select 1 from public.promise_results as pr
        where pr.promise_id = p.id and pr.result_date = v_today
      )
    order by p.created_at asc, p.id asc
  loop
    if v_promise.check_type = 'task_linked' then
      select pg_catalog.count(*)::integer,
             pg_catalog.count(*) filter (where occ.status = 'done')::integer
      into v_total_tasks, v_done_tasks
      from public.task_occurrences as occ
      where occ.user_id = v_user_id and occ.occurrence_date = v_today;

      if v_total_tasks > 0 and v_done_tasks = v_total_tasks then
        v_trust_res := public.adjust_trust(
          v_user_id, 2, 'promise_kept_auto', 'promise', v_promise.id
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
             pg_catalog.count(*) filter (where po.status = 'done')::integer,
             pg_catalog.max(po.window_end)
      into v_total_prayers, v_done_prayers,v_last_prayer_end
      from public.prayer_occurrences as po
      where po.user_id = v_user_id and po.occurrence_date = v_today;

      if v_total_prayers=5 and v_done_prayers=5 and v_last_prayer_end<=v_now then
        v_trust_res := public.adjust_trust(
          v_user_id, 2, 'promise_kept_auto', 'promise', v_promise.id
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
          v_user_id, 2, 'promise_kept_auto', 'promise', v_promise.id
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

revoke all on function public.evaluate_promises(date) from public,anon,authenticated,service_role;
grant execute on function public.evaluate_promises(date) to authenticated,service_role;
