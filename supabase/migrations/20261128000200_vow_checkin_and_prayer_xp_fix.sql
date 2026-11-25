-- Milestone 9 / Stabilization forward migration:
-- 1. Revert mark_prayer late-mark XP to spec: prayer_xp = 10 in-window, half (5 XP) when late.
-- 2. Implement public.vow_checkin(p_promise_id, p_kept, p_client_event_id):
--    once per vow per day, up to +1 trust per day across vows, never a loss, idempotent.

-- ---------------------------------------------------------------------------
-- 1. Restore spec prayer XP (10 XP in-window, half = 5 XP late)
-- ---------------------------------------------------------------------------
create or replace function public.mark_prayer(
  p_prayer text,
  p_date date,
  p_client_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
  v_action text;
  v_cached_result jsonb;
  v_occ_id uuid;
  v_window_start timestamptz;
  v_window_end timestamptz;
  v_status text;
  v_attempts smallint := 0;
  v_locked boolean := false;
  v_locked_until timestamptz := null;
  v_next_prayer_start timestamptz := null;
  v_prayer_xp integer;
  v_all_five_bonus_xp integer;
  v_coins_divisor numeric;
  v_level_xp_base numeric;
  v_within_window boolean;
  v_xp_awarded integer := 0;
  v_coins_awarded integer := 0;
  v_bonus_xp integer := 0;
  v_bonus_coins integer := 0;
  v_done_count integer := 0;
  v_bonus_already_awarded boolean := false;
  v_xp_total integer;
  v_coins_total integer;
  v_level integer;
  v_result jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  if p_prayer is null or p_prayer not in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha') then
    raise exception 'Invalid prayer: %', p_prayer using errcode = '22023';
  end if;

  if p_date is null then
    raise exception 'Occurrence date is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':prayer:' || p_client_event_id::text, 0)
  );

  select actions.action, actions.result
  into v_action, v_cached_result
  from public.prayer_action_results as actions
  where actions.user_id = v_user_id
    and actions.client_event_id = p_client_event_id;

  if found then
    if v_action <> 'mark' then
      raise exception 'Client event id was already used for another prayer action' using errcode = '23505';
    end if;
    return v_cached_result;
  end if;

  select po.id, po.window_start, po.window_end, po.status
  into v_occ_id, v_window_start, v_window_end, v_status
  from public.prayer_occurrences as po
  where po.user_id = v_user_id
    and po.prayer = p_prayer
    and po.occurrence_date = p_date
  for update;

  if not found then
    raise exception 'Prayer occurrence not found for % on %', p_prayer, p_date using errcode = 'P0002';
  end if;

  if v_status = 'done' then
    raise exception 'Prayer occurrence is already done' using errcode = '55000';
  end if;

  select dl.early_attempts, dl.locked, dl.locked_until
  into v_attempts, v_locked, v_locked_until
  from public.prayer_daily_locks as dl
  where dl.user_id = v_user_id
    and dl.occurrence_date = p_date
  for update;

  if not found then
    v_attempts := 0;
    v_locked := false;
    v_locked_until := null;
  elsif v_locked and v_locked_until is not null and v_now >= v_locked_until then
    v_attempts := 0;
    v_locked := false;
    v_locked_until := null;
    update public.prayer_daily_locks as dl
    set early_attempts = 0, locked = false, locked_until = null, updated_at = v_now
    where dl.user_id = v_user_id and dl.occurrence_date = p_date;
  end if;

  if v_now < v_window_start then
    if not v_locked then
      v_attempts := v_attempts + 1;
      v_locked := v_attempts >= 3;
      if v_locked then
        select pg_catalog.min(po.window_start) into v_next_prayer_start
        from public.prayer_occurrences as po
        where po.user_id = v_user_id
          and po.occurrence_date = p_date
          and po.window_start > v_now;

        v_locked_until := coalesce(v_next_prayer_start, v_window_start);
      end if;

      insert into public.prayer_daily_locks (
        user_id, occurrence_date, early_attempts, locked, locked_until, updated_at
      )
      values (v_user_id, p_date, v_attempts, v_locked, v_locked_until, v_now)
      on conflict (user_id, occurrence_date) do update
        set early_attempts = excluded.early_attempts,
            locked = excluded.locked,
            locked_until = excluded.locked_until,
            updated_at = excluded.updated_at;
    end if;

    insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
    values (
      v_user_id,
      p_client_event_id,
      'prayer_marked',
      pg_catalog.jsonb_build_object(
        'prayer', p_prayer,
        'occurrence_date', p_date,
        'within_window', false,
        'early', true,
        'attempt', v_attempts,
        'locked', v_locked,
        'locked_until', v_locked_until
      ),
      'home',
      v_now
    )
    on conflict (user_id, client_event_id) do nothing;

    v_result := pg_catalog.jsonb_build_object(
      'ok', false,
      'error', 'too_early',
      'prayer', p_prayer,
      'occurrence_date', p_date,
      'attempt', v_attempts,
      'locked', v_locked,
      'locked_until', v_locked_until,
      'window_start', v_window_start,
      'xp_awarded', 0,
      'coins_awarded', 0
    );

    insert into public.prayer_action_results (
      user_id, client_event_id, action, prayer_occurrence_id, prayer, occurrence_date, result
    ) values (
      v_user_id, p_client_event_id, 'mark', v_occ_id, p_prayer, p_date, v_result
    );

    return v_result;
  end if;

  select coalesce((config.value #>> '{}')::integer, 10) into v_prayer_xp
  from public.config as config where config.key = 'prayer_xp';
  select coalesce((config.value #>> '{}')::integer, 20) into v_all_five_bonus_xp
  from public.config as config where config.key = 'prayer_all_five_bonus_xp';
  select coalesce((config.value #>> '{}')::numeric, 5) into v_coins_divisor
  from public.config as config where config.key = 'coins_divisor';
  select coalesce((config.value #>> '{}')::numeric, 50) into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  v_within_window := v_now <= v_window_end;
  if v_within_window then
    v_xp_awarded := v_prayer_xp;
  else
    v_xp_awarded := pg_catalog.floor(v_prayer_xp::numeric / 2)::integer;
  end if;
  v_coins_awarded := pg_catalog.floor(v_xp_awarded::numeric / v_coins_divisor)::integer;

  update public.prayer_occurrences as po
  set status = 'done',
      marked_at = v_now,
      within_window = v_within_window,
      xp_awarded = v_xp_awarded,
      coins_awarded = v_coins_awarded,
      bonus_xp_awarded = 0,
      bonus_coins_awarded = 0
  where po.id = v_occ_id
    and po.user_id = v_user_id;

  select pg_catalog.count(*)::integer,
         pg_catalog.bool_or(po.bonus_xp_awarded > 0)
  into v_done_count, v_bonus_already_awarded
  from public.prayer_occurrences as po
  where po.user_id = v_user_id
    and po.occurrence_date = p_date
    and po.status = 'done';

  if v_done_count = 5 and not coalesce(v_bonus_already_awarded, false) then
    v_bonus_xp := v_all_five_bonus_xp;
    v_bonus_coins := pg_catalog.floor(v_bonus_xp::numeric / v_coins_divisor)::integer;

    update public.prayer_occurrences as po
    set bonus_xp_awarded = v_bonus_xp,
        bonus_coins_awarded = v_bonus_coins
    where po.id = v_occ_id
      and po.user_id = v_user_id;
  end if;

  if (v_xp_awarded + v_bonus_xp) <> 0 then
    insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
    values (
      v_user_id,
      v_xp_awarded + v_bonus_xp,
      case when v_bonus_xp > 0 then 'prayer_marked_all_five_bonus' else 'prayer_marked' end,
      'prayer_occurrence',
      v_occ_id
    );
  end if;

  if (v_coins_awarded + v_bonus_coins) <> 0 then
    insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
    values (
      v_user_id,
      v_coins_awarded + v_bonus_coins,
      case when v_bonus_coins > 0 then 'prayer_marked_all_five_bonus' else 'prayer_marked' end,
      'prayer_occurrence',
      v_occ_id
    );
  end if;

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

  insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
  values (
    v_user_id,
    p_client_event_id,
    'prayer_marked',
    pg_catalog.jsonb_build_object(
      'prayer', p_prayer,
      'occurrence_date', p_date,
      'within_window', v_within_window,
      'early', false,
      'xp_awarded', v_xp_awarded,
      'bonus_xp_awarded', v_bonus_xp
    ),
    'home',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing;

  v_result := pg_catalog.jsonb_build_object(
    'ok', true,
    'prayer', p_prayer,
    'occurrence_date', p_date,
    'within_window', v_within_window,
    'xp_awarded', v_xp_awarded,
    'coins_awarded', v_coins_awarded,
    'bonus_xp_awarded', v_bonus_xp,
    'bonus_coins_awarded', v_bonus_coins,
    'xp_total', v_xp_total,
    'coins', v_coins_total,
    'level', v_level
  );

  insert into public.prayer_action_results (
    user_id, client_event_id, action, prayer_occurrence_id, prayer, occurrence_date, result
  ) values (
    v_user_id, p_client_event_id, 'mark', v_occ_id, p_prayer, p_date, v_result
  );

  return v_result;
end;
$function$;

revoke all on function public.mark_prayer(text, date, uuid) from public, anon, authenticated, service_role;
grant execute on function public.mark_prayer(text, date, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. M9 Vow daily check-in: public.vow_checkin
--    Once per vow per day, up to +1 trust per day across all vows,
--    never a trust loss, idempotent on client_event_id and (promise_id, date).
-- ---------------------------------------------------------------------------
create or replace function public.vow_checkin(
  p_promise_id uuid,
  p_kept boolean,
  p_client_event_id uuid
)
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
  v_check_type text;
  v_status text;
  v_existing_result text;
  v_existing_delta integer;
  v_vow_trust_today integer := 0;
  v_trust_res jsonb;
  v_trust_delta integer := 0;
  v_current_trust integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_promise_id is null then
    raise exception 'Promise id is required' using errcode = '22023';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':vow:' || p_promise_id::text, 0)
  );

  select p.check_type, p.status
  into v_check_type, v_status
  from public.promises as p
  where p.id = p_promise_id
    and p.user_id = v_user_id
  for update;

  if not found then
    raise exception 'Vow not found or not owned by caller' using errcode = 'P0002';
  end if;

  if v_check_type <> 'vow' then
    raise exception 'Promise is not a vow' using errcode = '22023';
  end if;

  if v_status <> 'active' then
    raise exception 'Vow is not active' using errcode = '55000';
  end if;

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  v_today := (v_now at time zone coalesce(v_timezone, 'UTC'))::date;

  select state.trust::integer into v_current_trust
  from public.user_state as state
  where state.user_id = v_user_id;

  select pr.result, pr.trust_delta
  into v_existing_result, v_existing_delta
  from public.promise_results as pr
  where pr.promise_id = p_promise_id
    and pr.user_id = v_user_id
    and pr.result_date = v_today;

  if found then
    return pg_catalog.jsonb_build_object(
      'ok', true,
      'already_checked_in', true,
      'promise_id', p_promise_id,
      'result_date', v_today,
      'result', v_existing_result,
      'trust_delta', 0,
      'trust', v_current_trust
    );
  end if;

  if coalesce(p_kept, false) then
    select coalesce(pg_catalog.sum(tl.delta), 0)::integer into v_vow_trust_today
    from public.trust_ledger as tl
    where tl.user_id = v_user_id
      and tl.reason = 'vow_checkin'
      and (tl.created_at at time zone coalesce(v_timezone, 'UTC'))::date = v_today;

    if v_vow_trust_today < 1 then
      v_trust_res := public.adjust_trust(v_user_id, 1, 'vow_checkin', 'promise', p_promise_id);
      v_trust_delta := coalesce((v_trust_res ->> 'trust_delta')::integer, 0);
      v_current_trust := coalesce((v_trust_res ->> 'trust')::integer, v_current_trust);
    end if;
  end if;

  insert into public.promise_results (
    user_id, promise_id, result_date, result, trust_delta
  ) values (
    v_user_id,
    p_promise_id,
    v_today,
    case when coalesce(p_kept, false) then 'kept' else 'broken' end,
    v_trust_delta
  );

  insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
  values (
    v_user_id,
    p_client_event_id,
    'vow_checked_in',
    pg_catalog.jsonb_build_object(
      'promise_id', p_promise_id,
      'kept', coalesce(p_kept, false),
      'trust_delta', v_trust_delta
    ),
    'promises',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'already_checked_in', false,
    'promise_id', p_promise_id,
    'result_date', v_today,
    'result', case when coalesce(p_kept, false) then 'kept' else 'broken' end,
    'trust_delta', v_trust_delta,
    'trust', v_current_trust
  );
end;
$function$;

revoke all on function public.vow_checkin(uuid, boolean, uuid) from public, anon, authenticated, service_role;
grant execute on function public.vow_checkin(uuid, boolean, uuid) to authenticated, service_role;
