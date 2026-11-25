-- Milestone 7b:
-- 1. Prayer early-attempt lock only blocks upcoming prayers (`now < window_start`)
--    and automatically unlocks when the next upcoming prayer's `window_start` arrives.
-- 2. Due (`window_start <= now <= window_end`) and late (`now > window_end`) prayers
--    remain markable even while the early-attempt lock is active.
-- 3. Dev-only helper `dev_unlock_prayers(p_date date)` to reset today's prayer lock from #/dev.

alter table public.prayer_daily_locks
  add column if not exists locked_until timestamptz;

create or replace function public.dev_unlock_prayers(p_date date default current_date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  delete from public.prayer_daily_locks as dl
  where dl.user_id = v_user_id
    and (p_date is null or dl.occurrence_date = p_date);

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'unlocked_date', p_date
  );
end;
$function$;

revoke all on function public.dev_unlock_prayers(date) from public, anon, authenticated, service_role;
grant execute on function public.dev_unlock_prayers(date) to authenticated, service_role;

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
  v_is_late boolean;
  v_xp_awarded integer := 0;
  v_coins_awarded integer := 0;
  v_bonus_xp integer := 0;
  v_bonus_coins integer := 0;
  v_on_time_done_count integer := 0;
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

  -- Idempotency check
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

  -- Lock occurrence row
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

  -- Check early-attempt lock state (auto-expires when locked_until <= now)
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
    -- Next prayer window has opened -> automatically lift the early lock!
    v_attempts := 0;
    v_locked := false;
    v_locked_until := null;
    update public.prayer_daily_locks as dl
    set early_attempts = 0, locked = false, locked_until = null, updated_at = v_now
    where dl.user_id = v_user_id and dl.occurrence_date = p_date;
  end if;

  -- Too-early refusal: ONLY applies when v_now < v_window_start.
  -- Due and late prayers (v_now >= v_window_start) are NEVER blocked by the early lock.
  if v_now < v_window_start then
    if not v_locked then
      v_attempts := v_attempts + 1;
      v_locked := v_attempts >= 3;
      if v_locked then
        -- Lock until the earliest upcoming prayer's window_start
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

  -- Load config values
  select coalesce((config.value #>> '{}')::integer, 10) into v_prayer_xp
  from public.config as config where config.key = 'prayer_xp';
  select coalesce((config.value #>> '{}')::integer, 20) into v_all_five_bonus_xp
  from public.config as config where config.key = 'prayer_all_five_bonus_xp';
  select coalesce((config.value #>> '{}')::numeric, 5) into v_coins_divisor
  from public.config as config where config.key = 'coins_divisor';
  select coalesce((config.value #>> '{}')::numeric, 50) into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  v_within_window := v_now <= v_window_end;
  v_is_late := not v_within_window;

  if v_within_window then
    v_xp_awarded := v_prayer_xp;
  else
    -- Late mark after window_end gives half XP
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

  -- Check if all five prayers for this date are now done & within_window
  if v_within_window then
    select pg_catalog.count(*)::integer,
           pg_catalog.bool_or(po.bonus_xp_awarded > 0)
    into v_on_time_done_count, v_bonus_already_awarded
    from public.prayer_occurrences as po
    where po.user_id = v_user_id
      and po.occurrence_date = p_date
      and po.status = 'done'
      and po.within_window = true;

    if v_on_time_done_count = 5 and not coalesce(v_bonus_already_awarded, false) then
      v_bonus_xp := v_all_five_bonus_xp;
      v_bonus_coins := pg_catalog.floor(v_bonus_xp::numeric / v_coins_divisor)::integer;

      update public.prayer_occurrences as po
      set bonus_xp_awarded = v_bonus_xp,
          bonus_coins_awarded = v_bonus_coins
      where po.id = v_occ_id
        and po.user_id = v_user_id;
    end if;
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
      'late', v_is_late,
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
    'status', 'done',
    'within_window', v_within_window,
    'late', v_is_late,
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
