-- Milestone 7: Prayer times cache, prayer occurrences, and server-authoritative
-- mark_prayer / unmark_prayer RPCs with early-mark detection and exact XP/Coin reversal.

-- 1. Shared reference table: prayer_times_cache (read-only for authenticated)
create table public.prayer_times_cache (
  id uuid primary key default gen_random_uuid(),
  cache_key text not null unique,
  occurrence_date date not null,
  lat numeric,
  lng numeric,
  method text not null default 'default',
  timings jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.prayer_times_cache enable row level security;

create policy prayer_times_cache_select_authenticated on public.prayer_times_cache
  for select to authenticated using (true);

revoke all on table public.prayer_times_cache from public, anon, authenticated;
grant select on public.prayer_times_cache to authenticated;
grant all privileges on public.prayer_times_cache to service_role;

-- 2. Per-user table: prayer_occurrences (read-only for client; mutated only via RPCs)
create table public.prayer_occurrences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  prayer text not null check (prayer in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')),
  occurrence_date date not null,
  window_start timestamptz not null,
  window_end timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'done', 'skipped')),
  marked_at timestamptz,
  within_window boolean,
  xp_awarded integer not null default 0,
  coins_awarded integer not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, prayer, occurrence_date),
  unique (id, user_id),
  constraint prayer_occurrences_window_order_check check (window_end > window_start)
);

create index prayer_occurrences_user_date_idx
  on public.prayer_occurrences (user_id, occurrence_date);

alter table public.prayer_occurrences enable row level security;

create policy prayer_occurrences_select_own on public.prayer_occurrences
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.prayer_occurrences from public, anon, authenticated;
grant select on public.prayer_occurrences to authenticated;
grant all privileges on public.prayer_occurrences to service_role;

-- 3. Idempotency cache for prayer actions
create table public.prayer_action_results (
  user_id uuid not null references auth.users (id) on delete cascade,
  client_event_id uuid not null,
  action text not null check (action in ('mark', 'unmark')),
  prayer_occurrence_id uuid not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, client_event_id),
  constraint prayer_action_results_occurrence_owner_fkey
    foreign key (prayer_occurrence_id, user_id)
    references public.prayer_occurrences (id, user_id) on delete cascade
);

alter table public.prayer_action_results enable row level security;

create policy prayer_action_results_select_own on public.prayer_action_results
  for select to authenticated using (auth.uid() = user_id);

revoke all on table public.prayer_action_results from public, anon, authenticated;
grant select on public.prayer_action_results to authenticated;
grant all privileges on public.prayer_action_results to service_role;

-- 4. Server reward config for prayers
insert into public.config (key, value) values
  ('prayer_xp', '15'::jsonb),
  ('prayer_coins', '5'::jsonb)
on conflict (key) do update set value = excluded.value;

-- 5. ensure_prayer_occurrences(p_date, p_windows)
-- Creates today's 5 prayer rows idempotently using client-provided local windows.
-- Expected p_windows JSONB array of { prayer, window_start, window_end }.
create or replace function public.ensure_prayer_occurrences(
  p_date date,
  p_windows jsonb
)
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_item jsonb;
  v_prayer text;
  v_start timestamptz;
  v_end timestamptz;
  v_rows integer;
  v_inserted integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_date is null then
    raise exception 'Occurrence date is required' using errcode = '22023';
  end if;

  if p_windows is null or pg_catalog.jsonb_typeof(p_windows) <> 'array' then
    raise exception 'Prayer windows array is required' using errcode = '22023';
  end if;

  for v_item in
    select elem from pg_catalog.jsonb_array_elements(p_windows) as elem
  loop
    v_prayer := v_item ->> 'prayer';
    v_start := (v_item ->> 'window_start')::timestamptz;
    v_end := (v_item ->> 'window_end')::timestamptz;

    if v_prayer is null or v_prayer not in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha') then
      raise exception 'Invalid prayer name: %', v_prayer using errcode = '22023';
    end if;

    if v_start is null or v_end is null or v_end <= v_start then
      raise exception 'Invalid prayer window for %', v_prayer using errcode = '22023';
    end if;

    insert into public.prayer_occurrences (
      user_id, prayer, occurrence_date, window_start, window_end
    )
    values (
      v_user_id, v_prayer, p_date, v_start, v_end
    )
    on conflict (user_id, prayer, occurrence_date) do nothing;

    get diagnostics v_rows = row_count;
    v_inserted := v_inserted + v_rows;
  end loop;

  return v_inserted;
end;
$function$;

revoke all on function public.ensure_prayer_occurrences(date, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.ensure_prayer_occurrences(date, jsonb) to authenticated;
grant execute on function public.ensure_prayer_occurrences(date, jsonb) to service_role;

-- 6. mark_prayer(p_occurrence_id, p_client_event_id)
-- Checks window_start on the server. Early marks are rejected (no XP/Coins, status stays pending)
-- and logged as early prayer_marked events so X can react with "i see what you did".
create or replace function public.mark_prayer(
  p_occurrence_id uuid,
  p_client_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_action text;
  v_action_occ_id uuid;
  v_result jsonb;
  v_prayer text;
  v_occurrence_date date;
  v_window_start timestamptz;
  v_window_end timestamptz;
  v_status text;
  v_now timestamptz := pg_catalog.now();
  v_within_window boolean;
  v_xp_awarded integer;
  v_coins_awarded integer;
  v_level_xp_base numeric;
  v_xp_total integer;
  v_coins_total integer;
  v_level integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':prayer:' || p_client_event_id::text, 0)
  );

  select actions.action, actions.prayer_occurrence_id, actions.result
  into v_action, v_action_occ_id, v_result
  from public.prayer_action_results as actions
  where actions.user_id = v_user_id
    and actions.client_event_id = p_client_event_id;

  if found then
    if v_action <> 'mark' or v_action_occ_id <> p_occurrence_id then
      raise exception 'Client event id was already used for another prayer action' using errcode = '23505';
    end if;
    return v_result;
  end if;

  select po.prayer, po.occurrence_date, po.window_start, po.window_end, po.status
  into v_prayer, v_occurrence_date, v_window_start, v_window_end, v_status
  from public.prayer_occurrences as po
  where po.id = p_occurrence_id
    and po.user_id = v_user_id
  for update of po;

  if not found then
    raise exception 'Prayer occurrence not found or not owned by caller' using errcode = 'P0002';
  end if;

  if v_status = 'done' then
    raise exception 'Prayer occurrence is already marked done' using errcode = '55000';
  end if;

  -- Early mark check: server refuses if current time is before window_start
  if v_now < v_window_start then
    insert into public.events (user_id, client_event_id, type, payload, screen, occurred_at)
    values (
      v_user_id,
      p_client_event_id,
      'prayer_marked',
      pg_catalog.jsonb_build_object(
        'prayer_occurrence_id', p_occurrence_id,
        'prayer', v_prayer,
        'within_window', false,
        'early', true
      ),
      'home',
      v_now
    )
    on conflict (user_id, client_event_id) do nothing;

    v_result := pg_catalog.jsonb_build_object(
      'ok', false,
      'reason', 'early_mark',
      'prayer_occurrence_id', p_occurrence_id,
      'prayer', v_prayer,
      'window_start', v_window_start,
      'xp_awarded', 0,
      'coins_awarded', 0
    );

    insert into public.prayer_action_results (user_id, client_event_id, action, prayer_occurrence_id, result)
    values (v_user_id, p_client_event_id, 'mark', p_occurrence_id, v_result);

    return v_result;
  end if;

  select (config.value #>> '{}')::integer into v_xp_awarded
  from public.config as config where config.key = 'prayer_xp';
  select (config.value #>> '{}')::integer into v_coins_awarded
  from public.config as config where config.key = 'prayer_coins';
  select (config.value #>> '{}')::numeric into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  if v_xp_awarded is null or v_coins_awarded is null or v_level_xp_base is null or v_level_xp_base <= 0 then
    raise exception 'Required prayer reward config is missing or invalid' using errcode = '22023';
  end if;

  v_within_window := v_now <= v_window_end;

  update public.prayer_occurrences as po
  set status = 'done',
      marked_at = v_now,
      within_window = v_within_window,
      xp_awarded = v_xp_awarded,
      coins_awarded = v_coins_awarded
  where po.id = p_occurrence_id
    and po.user_id = v_user_id;

  insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
  values (v_user_id, v_xp_awarded, 'prayer_marked', 'prayer_occurrence', p_occurrence_id);

  insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
  values (v_user_id, v_coins_awarded, 'prayer_marked', 'prayer_occurrence', p_occurrence_id);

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
      'prayer_occurrence_id', p_occurrence_id,
      'prayer', v_prayer,
      'within_window', v_within_window,
      'early', false
    ),
    'home',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing;

  v_result := pg_catalog.jsonb_build_object(
    'ok', true,
    'prayer_occurrence_id', p_occurrence_id,
    'prayer', v_prayer,
    'status', 'done',
    'within_window', v_within_window,
    'xp_awarded', v_xp_awarded,
    'coins_awarded', v_coins_awarded,
    'xp_total', v_xp_total,
    'coins', v_coins_total,
    'level', v_level
  );

  insert into public.prayer_action_results (user_id, client_event_id, action, prayer_occurrence_id, result)
  values (v_user_id, p_client_event_id, 'mark', p_occurrence_id, v_result);

  return v_result;
end;
$function$;

revoke all on function public.mark_prayer(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.mark_prayer(uuid, uuid) to authenticated;
grant execute on function public.mark_prayer(uuid, uuid) to service_role;

-- 7. unmark_prayer(p_occurrence_id, p_client_event_id)
-- Reverses awarded XP and Coins with negative ledger rows.
create or replace function public.unmark_prayer(
  p_occurrence_id uuid,
  p_client_event_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_action text;
  v_action_occ_id uuid;
  v_result jsonb;
  v_prayer text;
  v_status text;
  v_xp_awarded integer;
  v_coins_awarded integer;
  v_level_xp_base numeric;
  v_xp_total integer;
  v_coins_total integer;
  v_level integer;
  v_now timestamptz := pg_catalog.now();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':prayer:' || p_client_event_id::text, 0)
  );

  select actions.action, actions.prayer_occurrence_id, actions.result
  into v_action, v_action_occ_id, v_result
  from public.prayer_action_results as actions
  where actions.user_id = v_user_id
    and actions.client_event_id = p_client_event_id;

  if found then
    if v_action <> 'unmark' or v_action_occ_id <> p_occurrence_id then
      raise exception 'Client event id was already used for another prayer action' using errcode = '23505';
    end if;
    return v_result;
  end if;

  select po.prayer, po.status, po.xp_awarded, po.coins_awarded
  into v_prayer, v_status, v_xp_awarded, v_coins_awarded
  from public.prayer_occurrences as po
  where po.id = p_occurrence_id
    and po.user_id = v_user_id
  for update of po;

  if not found then
    raise exception 'Prayer occurrence not found or not owned by caller' using errcode = 'P0002';
  end if;

  if v_status <> 'done' then
    raise exception 'Prayer occurrence is not done' using errcode = '55000';
  end if;

  select (config.value #>> '{}')::numeric into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  if v_level_xp_base is null or v_level_xp_base <= 0 then
    raise exception 'Required level config is missing or invalid' using errcode = '22023';
  end if;

  update public.prayer_occurrences as po
  set status = 'pending',
      marked_at = null,
      within_window = null,
      xp_awarded = 0,
      coins_awarded = 0
  where po.id = p_occurrence_id
    and po.user_id = v_user_id;

  if v_xp_awarded <> 0 then
    insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
    values (v_user_id, -v_xp_awarded, 'prayer_unmarked', 'prayer_occurrence', p_occurrence_id);
  end if;

  if v_coins_awarded <> 0 then
    insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
    values (v_user_id, -v_coins_awarded, 'prayer_unmarked', 'prayer_occurrence', p_occurrence_id);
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
    'prayer_unmarked',
    pg_catalog.jsonb_build_object(
      'prayer_occurrence_id', p_occurrence_id,
      'prayer', v_prayer
    ),
    'home',
    v_now
  )
  on conflict (user_id, client_event_id) do nothing;

  v_result := pg_catalog.jsonb_build_object(
    'ok', true,
    'prayer_occurrence_id', p_occurrence_id,
    'prayer', v_prayer,
    'status', 'pending',
    'xp_reversed', v_xp_awarded,
    'coins_reversed', v_coins_awarded,
    'xp_total', v_xp_total,
    'coins', v_coins_total,
    'level', v_level
  );

  insert into public.prayer_action_results (user_id, client_event_id, action, prayer_occurrence_id, result)
  values (v_user_id, p_client_event_id, 'unmark', p_occurrence_id, v_result);

  return v_result;
end;
$function$;

revoke all on function public.unmark_prayer(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.unmark_prayer(uuid, uuid) to authenticated;
grant execute on function public.unmark_prayer(uuid, uuid) to service_role;
