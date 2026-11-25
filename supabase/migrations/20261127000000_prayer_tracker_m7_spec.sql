-- Milestone 7 (Spec-Aligned Prayer Tracker):
-- 1. Single-source events type whitelist (`public.allowed_event_types()`)
-- 2. Shared `public.prayer_times_cache` (occurrence_date, lat_rounded, lng_rounded, method, school, times)
-- 3. Per-user `public.prayer_occurrences` & `public.prayer_daily_locks`
-- 4. Server RPCs: `ensure_prayer_occurrences(p_date)`, `mark_prayer(p_prayer, p_date, p_client_event_id)`,
--    `unmark_prayer(p_prayer, p_date, p_client_event_id)`
-- 5. Config rows: prayer_xp=10, prayer_all_five_bonus_xp=20, dev_prayer_offset_minutes=0 (dev-only)

-- ---------------------------------------------------------------------------
-- 1. Single-source events type whitelist
-- ---------------------------------------------------------------------------
create or replace function public.allowed_event_types()
returns text[]
language sql
immutable
as $$
  select array[
    'app_opened',
    'app_closed',
    'screen_viewed',
    'x_poked',
    'task_created',
    'task_edited',
    'task_deleted',
    'task_completed',
    'task_uncompleted',
    'task_rescheduled',
    'prayer_marked',
    'prayer_unmarked',
    'prayer_day_locked',
    'promise_created',
    'promise_deleted',
    'achievement_claimed',
    'nag_shown',
    'nag_dismissed'
  ]::text[];
$$;

revoke all on function public.allowed_event_types() from public, anon, authenticated, service_role;
grant execute on function public.allowed_event_types() to authenticated, service_role;

-- Replace events_type_check so public.events uses the single whitelist
alter table public.events drop constraint if exists events_type_check;
alter table public.events
  add constraint events_type_check
  check (type = any(public.allowed_event_types()));

-- Update log_event to reference the exact same whitelist
create or replace function public.log_event(
  p_client_event_id uuid,
  p_type text,
  p_payload jsonb default '{}'::jsonb,
  p_screen text default 'unknown',
  p_occurred_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_event_id uuid;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  if p_type is null or not (p_type = any(public.allowed_event_types())) then
    raise exception 'Invalid event type: %', p_type using errcode = '22023';
  end if;

  if pg_catalog.octet_length(v_payload::text) > 4096 then
    raise exception 'Payload size exceeds 4 KB limit' using errcode = '22023';
  end if;

  insert into public.events (
    user_id, client_event_id, type, payload, screen, occurred_at
  ) values (
    v_user_id,
    p_client_event_id,
    p_type,
    v_payload,
    coalesce(p_screen, 'unknown'),
    coalesce(p_occurred_at, pg_catalog.clock_timestamp())
  )
  on conflict (user_id, client_event_id) do nothing
  returning id into v_event_id;

  return pg_catalog.jsonb_build_object(
    'client_event_id', p_client_event_id,
    'logged', v_event_id is not null
  );
end;
$function$;

revoke all on function public.log_event(uuid, text, jsonb, text, timestamptz) from public, anon, authenticated, service_role;
grant execute on function public.log_event(uuid, text, jsonb, text, timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Evolve shared prayer_times_cache (no user_id; clients select only)
-- ---------------------------------------------------------------------------
alter table public.prayer_times_cache
  add column if not exists lat_rounded numeric(5,2),
  add column if not exists lng_rounded numeric(5,2),
  add column if not exists method_id smallint,
  add column if not exists school smallint,
  add column if not exists times jsonb;

-- Backfill any existing rows safely if present
update public.prayer_times_cache
set lat_rounded = coalesce(lat_rounded, pg_catalog.round(coalesce(lat, 0)::numeric, 2)),
    lng_rounded = coalesce(lng_rounded, pg_catalog.round(coalesce(lng, 0)::numeric, 2)),
    method_id = coalesce(method_id, 1),
    school = coalesce(school, 1),
    times = coalesce(times, timings, '{}'::jsonb)
where lat_rounded is null or lng_rounded is null or method_id is null or school is null or times is null;

alter table public.prayer_times_cache
  alter column lat_rounded set not null,
  alter column lng_rounded set not null,
  alter column method_id set not null,
  alter column school set not null,
  alter column times set not null,
  alter column cache_key drop not null,
  alter column timings drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'prayer_times_cache_lookup_unique'
  ) then
    alter table public.prayer_times_cache
      add constraint prayer_times_cache_lookup_unique
      unique (occurrence_date, lat_rounded, lng_rounded, method_id, school);
  end if;
end $$;

revoke all on table public.prayer_times_cache from public, anon, authenticated;
grant select on public.prayer_times_cache to authenticated;
grant all privileges on public.prayer_times_cache to service_role;

-- ---------------------------------------------------------------------------
-- 3. Evolve prayer_occurrences + add prayer_daily_locks & bonus tracking
-- ---------------------------------------------------------------------------
alter table public.prayer_occurrences
  add column if not exists bonus_xp_awarded integer not null default 0,
  add column if not exists bonus_coins_awarded integer not null default 0;

-- Restrict status strictly to pending / done
update public.prayer_occurrences set status = 'pending' where status not in ('pending', 'done');
alter table public.prayer_occurrences drop constraint if exists prayer_occurrences_status_check;
alter table public.prayer_occurrences
  add constraint prayer_occurrences_status_check check (status in ('pending', 'done'));

revoke all on table public.prayer_occurrences from public, anon, authenticated;
grant select on public.prayer_occurrences to authenticated;
grant all privileges on public.prayer_occurrences to service_role;

create table if not exists public.prayer_daily_locks (
  user_id uuid not null references auth.users (id) on delete cascade,
  occurrence_date date not null,
  early_attempts smallint not null default 0,
  locked boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, occurrence_date)
);

alter table public.prayer_daily_locks enable row level security;

drop policy if exists prayer_daily_locks_select_own on public.prayer_daily_locks;
create policy prayer_daily_locks_select_own on public.prayer_daily_locks
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.prayer_daily_locks from public, anon, authenticated;
grant select on public.prayer_daily_locks to authenticated;
grant all privileges on public.prayer_daily_locks to service_role;

-- Allow prayer_action_results to store idempotency results keyed by (user_id, client_event_id)
-- even when prayer_occurrence_id is looked up by (prayer, date)
alter table public.prayer_action_results
  add column if not exists prayer text,
  add column if not exists occurrence_date date;

-- ---------------------------------------------------------------------------
-- 4. Config values (including dev-only dev_prayer_offset_minutes)
-- ---------------------------------------------------------------------------
insert into public.config (key, value) values
  ('prayer_xp', '10'::jsonb),
  ('prayer_all_five_bonus_xp', '20'::jsonb),
  ('dev_prayer_offset_minutes', '0'::jsonb)
on conflict (key) do update set value = excluded.value;

-- ---------------------------------------------------------------------------
-- 5. ensure_prayer_occurrences(p_date date)
-- Reads profiles.prayer_location + prayer_times_cache + dev_prayer_offset_minutes
-- Windows: Fajr->Dhuhr, Dhuhr->Asr, Asr->Maghrib, Maghrib->Isha, Isha->Next Fajr
-- ---------------------------------------------------------------------------
create or replace function public.ensure_prayer_occurrences(p_date date)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_timezone text;
  v_loc jsonb;
  v_lat numeric(5,2);
  v_lng numeric(5,2);
  v_method smallint;
  v_school smallint;
  v_times jsonb;
  v_offset_min integer;
  v_offset interval;
  v_fajr timestamptz;
  v_dhuhr timestamptz;
  v_asr timestamptz;
  v_maghrib timestamptz;
  v_isha timestamptz;
  v_next_fajr timestamptz;
  v_rows integer;
  v_inserted integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_date is null then
    raise exception 'Occurrence date is required' using errcode = '22023';
  end if;

  select profiles.timezone, profiles.prayer_location
  into v_timezone, v_loc
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  v_timezone := coalesce(v_timezone, 'UTC');

  if v_loc is null or (v_loc ->> 'lat') is null or (v_loc ->> 'lng') is null then
    raise exception 'Prayer location not configured on profile' using errcode = '22023';
  end if;

  v_lat := pg_catalog.round((v_loc ->> 'lat')::numeric, 2);
  v_lng := pg_catalog.round((v_loc ->> 'lng')::numeric, 2);
  v_method := coalesce((v_loc ->> 'method')::smallint, 1);
  v_school := coalesce((v_loc ->> 'school')::smallint, 1);

  select ptc.times into v_times
  from public.prayer_times_cache as ptc
  where ptc.occurrence_date = p_date
    and ptc.lat_rounded = v_lat
    and ptc.lng_rounded = v_lng
    and ptc.method_id = v_method
    and ptc.school = v_school;

  if not found or v_times is null then
    raise exception 'Prayer times not cached for % (%, %, method %, school %)',
      p_date, v_lat, v_lng, v_method, v_school
      using errcode = 'P0002';
  end if;

  select coalesce((config.value #>> '{}')::integer, 0) into v_offset_min
  from public.config as config where config.key = 'dev_prayer_offset_minutes';
  v_offset := pg_catalog.make_interval(mins => coalesce(v_offset_min, 0));

  v_fajr := pg_catalog.timezone(v_timezone, p_date + ((v_times ->> 'Fajr')::time)) + v_offset;
  v_dhuhr := pg_catalog.timezone(v_timezone, p_date + ((v_times ->> 'Dhuhr')::time)) + v_offset;
  v_asr := pg_catalog.timezone(v_timezone, p_date + ((v_times ->> 'Asr')::time)) + v_offset;
  v_maghrib := pg_catalog.timezone(v_timezone, p_date + ((v_times ->> 'Maghrib')::time)) + v_offset;
  v_isha := pg_catalog.timezone(v_timezone, p_date + ((v_times ->> 'Isha')::time)) + v_offset;

  if (v_times ->> 'NextFajr') is not null then
    v_next_fajr := pg_catalog.timezone(v_timezone, (p_date + 1) + ((v_times ->> 'NextFajr')::time)) + v_offset;
  else
    v_next_fajr := v_fajr + interval '24 hours';
  end if;

  -- Upsert pending rows so changing dev_prayer_offset_minutes or location refreshes un-done windows
  insert into public.prayer_occurrences (user_id, prayer, occurrence_date, window_start, window_end)
  values
    (v_user_id, 'fajr',    p_date, v_fajr,    v_dhuhr),
    (v_user_id, 'dhuhr',   p_date, v_dhuhr,   v_asr),
    (v_user_id, 'asr',     p_date, v_asr,     v_maghrib),
    (v_user_id, 'maghrib', p_date, v_maghrib, v_isha),
    (v_user_id, 'isha',    p_date, v_isha,    v_next_fajr)
  on conflict (user_id, prayer, occurrence_date) do nothing;

  get diagnostics v_rows = row_count;
  v_inserted := v_rows;

  return v_inserted;
end;
$function$;

revoke all on function public.ensure_prayer_occurrences(date) from public, anon, authenticated, service_role;
grant execute on function public.ensure_prayer_occurrences(date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. mark_prayer(p_prayer text, p_date date, p_client_event_id uuid)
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

  -- Check daily early-attempt lock
  select dl.early_attempts, dl.locked
  into v_attempts, v_locked
  from public.prayer_daily_locks as dl
  where dl.user_id = v_user_id
    and dl.occurrence_date = p_date
  for update;

  if not found then
    v_attempts := 0;
    v_locked := false;
  end if;

  if v_locked then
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
        'locked', true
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
      'locked', true,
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

  if v_status = 'done' then
    raise exception 'Prayer occurrence is already done' using errcode = '55000';
  end if;

  -- Too-early refusal: before window_start
  if v_now < v_window_start then
    v_attempts := v_attempts + 1;
    v_locked := v_attempts >= 3;

    insert into public.prayer_daily_locks (user_id, occurrence_date, early_attempts, locked, updated_at)
    values (v_user_id, p_date, v_attempts, v_locked, v_now)
    on conflict (user_id, occurrence_date) do update
      set early_attempts = excluded.early_attempts,
          locked = excluded.locked,
          updated_at = excluded.updated_at;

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
        'locked', v_locked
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

  -- Mark done first so we can check all-five-on-time bonus atomically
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

  -- Ledger inserts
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

-- ---------------------------------------------------------------------------
-- 7. unmark_prayer(p_prayer text, p_date date, p_client_event_id uuid)
-- Reverses exact xp_awarded, coins_awarded, and any all-five-on-time bonus
-- awarded on that date (even if the bonus sat on another prayer row of the day).
-- ---------------------------------------------------------------------------
create or replace function public.unmark_prayer(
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
  v_status text;
  v_xp_awarded integer;
  v_coins_awarded integer;
  v_bonus_holder_id uuid;
  v_bonus_xp integer := 0;
  v_bonus_coins integer := 0;
  v_total_xp_rev integer;
  v_total_coins_rev integer;
  v_level_xp_base numeric;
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
    if v_action <> 'unmark' then
      raise exception 'Client event id was already used for another prayer action' using errcode = '23505';
    end if;
    return v_cached_result;
  end if;

  select po.id, po.status, po.xp_awarded, po.coins_awarded
  into v_occ_id, v_status, v_xp_awarded, v_coins_awarded
  from public.prayer_occurrences as po
  where po.user_id = v_user_id
    and po.prayer = p_prayer
    and po.occurrence_date = p_date
  for update;

  if not found then
    raise exception 'Prayer occurrence not found for % on %', p_prayer, p_date using errcode = 'P0002';
  end if;

  if v_status <> 'done' then
    raise exception 'Prayer occurrence is not done' using errcode = '55000';
  end if;

  -- If any prayer on this date holds the all-five-on-time bonus, unmarking breaks all-five -> reverse it too
  select po.id, po.bonus_xp_awarded, po.bonus_coins_awarded
  into v_bonus_holder_id, v_bonus_xp, v_bonus_coins
  from public.prayer_occurrences as po
  where po.user_id = v_user_id
    and po.occurrence_date = p_date
    and (po.bonus_xp_awarded > 0 or po.bonus_coins_awarded > 0)
  limit 1
  for update;

  if found then
    update public.prayer_occurrences as po
    set bonus_xp_awarded = 0, bonus_coins_awarded = 0
    where po.id = v_bonus_holder_id and po.user_id = v_user_id;
  else
    v_bonus_xp := 0;
    v_bonus_coins := 0;
  end if;

  update public.prayer_occurrences as po
  set status = 'pending',
      marked_at = null,
      within_window = null,
      xp_awarded = 0,
      coins_awarded = 0
  where po.id = v_occ_id
    and po.user_id = v_user_id;

  v_total_xp_rev := coalesce(v_xp_awarded, 0) + coalesce(v_bonus_xp, 0);
  v_total_coins_rev := coalesce(v_coins_awarded, 0) + coalesce(v_bonus_coins, 0);

  if v_total_xp_rev <> 0 then
    insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
    values (v_user_id, -v_total_xp_rev, 'prayer_unmarked', 'prayer_occurrence', v_occ_id);
  end if;

  if v_total_coins_rev <> 0 then
    insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
    values (v_user_id, -v_total_coins_rev, 'prayer_unmarked', 'prayer_occurrence', v_occ_id);
  end if;

  select coalesce((config.value #>> '{}')::numeric, 50) into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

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
    'prayer_unmarked',
    pg_catalog.jsonb_build_object(
      'prayer', p_prayer,
      'occurrence_date', p_date,
      'xp_reversed', v_total_xp_rev,
      'coins_reversed', v_total_coins_rev
    ),
    'home',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing;

  v_result := pg_catalog.jsonb_build_object(
    'ok', true,
    'prayer', p_prayer,
    'occurrence_date', p_date,
    'status', 'pending',
    'xp_reversed', v_total_xp_rev,
    'coins_reversed', v_total_coins_rev,
    'xp_total', v_xp_total,
    'coins', v_coins_total,
    'level', v_level
  );

  insert into public.prayer_action_results (
    user_id, client_event_id, action, prayer_occurrence_id, prayer, occurrence_date, result
  ) values (
    v_user_id, p_client_event_id, 'unmark', v_occ_id, p_prayer, p_date, v_result
  );

  return v_result;
end;
$function$;

revoke all on function public.unmark_prayer(text, date, uuid) from public, anon, authenticated, service_role;
grant execute on function public.unmark_prayer(text, date, uuid) to authenticated, service_role;
