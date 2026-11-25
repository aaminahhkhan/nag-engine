-- Milestone T2: Complete flag-guarded dev_* tools & safe dev_reset_my_test_data()
-- Every function in this migration calls public._assert_dev_tools_enabled()
-- and refuses with SQLSTATE 55000 unless config.dev_tools_enabled = true.

-- ---------------------------------------------------------------------------
-- 1. Tasks: dev_seed_tasks, dev_create_occurrence, dev_mark_all_done
-- ---------------------------------------------------------------------------
create or replace function public.dev_seed_tasks(
  p_count integer default 3,
  p_effort smallint default 2,
  p_important boolean default false,
  p_kind text default 'one_off',
  p_schedule_time time default null,
  p_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_date date;
  v_count integer := greatest(1, least(coalesce(p_count, 3), 20));
  v_effort smallint := greatest(1, least(coalesce(p_effort, 2), 5))::smallint;
  v_kind text := case when p_kind = 'routine' then 'routine' else 'one_off' end;
  v_i integer;
  v_task_id uuid;
  v_occ_id uuid;
  v_ids uuid[] := array[]::uuid[];
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles where profiles.user_id = v_user_id;
  v_date := coalesce(p_date, (v_now at time zone coalesce(v_timezone, 'UTC'))::date);

  for v_i in 1..v_count loop
    insert into public.tasks (user_id, title, kind, effort, important, schedule_time, recurrence)
    values (
      v_user_id,
      'Dev Task ' || v_i || ' (E' || v_effort || case when coalesce(p_important, false) then ' ★' else '' end || ')',
      v_kind,
      v_effort,
      coalesce(p_important, false),
      p_schedule_time,
      case when v_kind = 'routine' then '{"days":[1,2,3,4,5,6,7]}'::jsonb else null end
    )
    returning id into v_task_id;

    insert into public.task_occurrences (user_id, task_id, occurrence_date, scheduled_at)
    values (
      v_user_id,
      v_task_id,
      v_date,
      case
        when p_schedule_time is null then null
        else pg_catalog.timezone(coalesce(v_timezone, 'UTC'), v_date + p_schedule_time)
      end
    )
    on conflict (task_id, occurrence_date) do nothing
    returning id into v_occ_id;

    v_ids := array_append(v_ids, v_task_id);
  end loop;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'seeded_count', v_count,
    'occurrence_date', v_date,
    'task_ids', v_ids
  );
end;
$function$;

revoke all on function public.dev_seed_tasks(integer, smallint, boolean, text, time, date) from public, anon, authenticated, service_role;
grant execute on function public.dev_seed_tasks(integer, smallint, boolean, text, time, date) to authenticated, service_role;

create or replace function public.dev_create_occurrence(
  p_task_id uuid default null,
  p_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_task_id uuid := p_task_id;
  v_date date;
  v_schedule_time time;
  v_occ_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles where profiles.user_id = v_user_id;
  v_date := coalesce(p_date, (v_now at time zone coalesce(v_timezone, 'UTC'))::date);

  if v_task_id is null then
    insert into public.tasks (user_id, title, kind, effort, important)
    values (v_user_id, 'Dev Dated Task (' || v_date::text || ')', 'one_off', 2, false)
    returning id into v_task_id;
  else
    select t.schedule_time into v_schedule_time
    from public.tasks as t where t.id = v_task_id and t.user_id = v_user_id;
    if not found then
      raise exception 'Task not found or not owned by caller' using errcode = 'P0002';
    end if;
  end if;

  insert into public.task_occurrences (user_id, task_id, occurrence_date, scheduled_at)
  values (
    v_user_id,
    v_task_id,
    v_date,
    case
      when v_schedule_time is null then null
      else pg_catalog.timezone(coalesce(v_timezone, 'UTC'), v_date + v_schedule_time)
    end
  )
  on conflict (task_id, occurrence_date) do update set status = 'pending'
  returning id into v_occ_id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'task_id', v_task_id,
    'occurrence_id', v_occ_id,
    'occurrence_date', v_date
  );
end;
$function$;

revoke all on function public.dev_create_occurrence(uuid, date) from public, anon, authenticated, service_role;
grant execute on function public.dev_create_occurrence(uuid, date) to authenticated, service_role;

create or replace function public.dev_mark_all_done(p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_date date;
  v_occ record;
  v_count integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles where profiles.user_id = v_user_id;
  v_date := coalesce(p_date, (v_now at time zone coalesce(v_timezone, 'UTC'))::date);

  for v_occ in
    select occ.id
    from public.task_occurrences as occ
    where occ.user_id = v_user_id
      and occ.occurrence_date = v_date
      and occ.status = 'pending'
  loop
    perform public.complete_occurrence(v_occ.id, pg_catalog.gen_random_uuid());
    v_count := v_count + 1;
  end loop;

  return pg_catalog.jsonb_build_object('ok', true, 'marked_done', v_count, 'date', v_date);
end;
$function$;

revoke all on function public.dev_mark_all_done(date) from public, anon, authenticated, service_role;
grant execute on function public.dev_mark_all_done(date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. XP, Coins, Levels & Trivial rule: dev_set_xp, dev_adjust_coins, dev_seed_trivial_completions
-- ---------------------------------------------------------------------------
create or replace function public.dev_set_xp(p_xp_total integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_target integer := greatest(0, coalesce(p_xp_total, 0));
  v_current integer;
  v_diff integer;
  v_level_xp_base numeric;
  v_level integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce(pg_catalog.sum(l.delta), 0)::integer into v_current
  from public.xp_ledger as l where l.user_id = v_user_id;

  v_diff := v_target - v_current;
  if v_diff <> 0 then
    insert into public.xp_ledger (user_id, delta, reason)
    values (v_user_id, v_diff, 'dev_set_xp');
  end if;

  select coalesce((c.value #>> '{}')::numeric, 50) into v_level_xp_base
  from public.config as c where c.key = 'level_xp_base';
  v_level := pg_catalog.floor(pg_catalog.sqrt(greatest(v_target, 0)::numeric / v_level_xp_base))::integer + 1;

  update public.user_state as s
  set xp_total = v_target, level = v_level
  where s.user_id = v_user_id;

  return pg_catalog.jsonb_build_object('ok', true, 'xp_total', v_target, 'level', v_level);
end;
$function$;

revoke all on function public.dev_set_xp(integer) from public, anon, authenticated, service_role;
grant execute on function public.dev_set_xp(integer) to authenticated, service_role;

create or replace function public.dev_adjust_coins(p_delta integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_current integer;
  v_applied integer;
  v_next integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce(pg_catalog.sum(l.delta), 0)::integer into v_current
  from public.coin_ledger as l where l.user_id = v_user_id;

  v_applied := coalesce(p_delta, 0);
  if v_current + v_applied < 0 then
    v_applied := -v_current;
  end if;

  if v_applied <> 0 then
    insert into public.coin_ledger (user_id, delta, reason)
    values (v_user_id, v_applied, 'dev_adjust_coins');
  end if;

  v_next := v_current + v_applied;
  update public.user_state as s set coins = v_next where s.user_id = v_user_id;

  return pg_catalog.jsonb_build_object('ok', true, 'coins', v_next, 'delta', v_applied);
end;
$function$;

revoke all on function public.dev_adjust_coins(integer) from public, anon, authenticated, service_role;
grant execute on function public.dev_adjust_coins(integer) to authenticated, service_role;

create or replace function public.dev_seed_trivial_completions(
  p_count integer default 3,
  p_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_date date;
  v_count integer := greatest(1, least(coalesce(p_count, 3), 10));
  v_i integer;
  v_task_id uuid;
  v_occ_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles where profiles.user_id = v_user_id;
  v_date := coalesce(p_date, (v_now at time zone coalesce(v_timezone, 'UTC'))::date);

  for v_i in 1..v_count loop
    insert into public.tasks (user_id, title, kind, effort, important)
    values (v_user_id, 'Trivial E1 #' || v_i, 'one_off', 1, false)
    returning id into v_task_id;

    insert into public.task_occurrences (user_id, task_id, occurrence_date)
    values (v_user_id, v_task_id, v_date)
    returning id into v_occ_id;

    perform public.complete_occurrence(v_occ_id, pg_catalog.gen_random_uuid());
  end loop;

  return pg_catalog.jsonb_build_object('ok', true, 'seeded_trivial_count', v_count, 'date', v_date);
end;
$function$;

revoke all on function public.dev_seed_trivial_completions(integer, date) from public, anon, authenticated, service_role;
grant execute on function public.dev_seed_trivial_completions(integer, date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Pokes, Teasing & Cooldown: dev_set_tease_tier, dev_set_shutdowns_today,
--    dev_clear_cooldown, dev_set_cooldown_until
-- ---------------------------------------------------------------------------
create or replace function public.dev_set_tease_tier(p_tier text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_days integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  perform public.dev_clear_tease_days();

  v_days := case lower(coalesce(p_tier, 'fresh'))
    when 'tired' then 3
    when 'exhausted' then 6
    when 'done' then 11
    else 0
  end;

  if v_days > 0 then
    perform public.dev_seed_tease_days(v_days);
  end if;

  return pg_catalog.jsonb_build_object('ok', true, 'tier', lower(coalesce(p_tier, 'fresh')), 'tease_days', v_days);
end;
$function$;

revoke all on function public.dev_set_tease_tier(text) from public, anon, authenticated, service_role;
grant execute on function public.dev_set_tease_tier(text) to authenticated, service_role;

create or replace function public.dev_set_shutdowns_today(p_count integer)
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
  v_count integer := greatest(0, least(coalesce(p_count, 0), 10));
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles where profiles.user_id = v_user_id;
  v_today := (v_now at time zone coalesce(v_timezone, 'UTC'))::date;

  update public.user_state as s
  set shutdowns_today = v_count,
      last_shutdown_date = case when v_count > 0 then v_today else null end
  where s.user_id = v_user_id;

  return pg_catalog.jsonb_build_object('ok', true, 'shutdowns_today', v_count);
end;
$function$;

revoke all on function public.dev_set_shutdowns_today(integer) from public, anon, authenticated, service_role;
grant execute on function public.dev_set_shutdowns_today(integer) to authenticated, service_role;

create or replace function public.dev_clear_cooldown()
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
  perform public._assert_dev_tools_enabled();

  update public.user_state as s
  set cooldown_until = null
  where s.user_id = v_user_id;

  delete from public.task_locks as tl where tl.user_id = v_user_id;

  return pg_catalog.jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.dev_clear_cooldown() from public, anon, authenticated, service_role;
grant execute on function public.dev_clear_cooldown() to authenticated, service_role;

create or replace function public.dev_set_cooldown_until(p_seconds_from_now integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_until timestamptz := public._now() + pg_catalog.make_interval(secs => greatest(1, coalesce(p_seconds_from_now, 30)));
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  update public.user_state as s
  set cooldown_until = v_until
  where s.user_id = v_user_id;

  return pg_catalog.jsonb_build_object('ok', true, 'cooldown_until', v_until);
end;
$function$;

revoke all on function public.dev_set_cooldown_until(integer) from public, anon, authenticated, service_role;
grant execute on function public.dev_set_cooldown_until(integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Prayers: dev_clear_prayer_locks, dev_clear_today_prayers, dev_set_prayer_location_preset
-- ---------------------------------------------------------------------------
create or replace function public.dev_clear_prayer_locks()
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
  perform public._assert_dev_tools_enabled();

  delete from public.prayer_daily_locks as dl where dl.user_id = v_user_id;
  return pg_catalog.jsonb_build_object('ok', true);
end;
$function$;

revoke all on function public.dev_clear_prayer_locks() from public, anon, authenticated, service_role;
grant execute on function public.dev_clear_prayer_locks() to authenticated, service_role;

create or replace function public.dev_clear_today_prayers(p_date date default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_date date;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles where profiles.user_id = v_user_id;
  v_date := coalesce(p_date, (v_now at time zone coalesce(v_timezone, 'UTC'))::date);

  delete from public.prayer_occurrences as po
  where po.user_id = v_user_id and po.occurrence_date = v_date;
  delete from public.prayer_daily_locks as dl
  where dl.user_id = v_user_id and dl.occurrence_date = v_date;
  delete from public.prayer_action_results as par
  where par.user_id = v_user_id and par.occurrence_date = v_date;

  return pg_catalog.jsonb_build_object('ok', true, 'cleared_date', v_date);
end;
$function$;

revoke all on function public.dev_clear_today_prayers(date) from public, anon, authenticated, service_role;
grant execute on function public.dev_clear_today_prayers(date) to authenticated, service_role;

create or replace function public.dev_set_prayer_location_preset(p_preset text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_lat numeric(5,2);
  v_lng numeric(5,2);
  v_method smallint;
  v_school smallint;
  v_tz text;
  v_times jsonb;
  v_today date;
  v_d integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  case lower(coalesce(p_preset, 'faisalabad'))
    when 'london' then
      v_lat := 51.51; v_lng := -0.13; v_method := 3; v_school := 0; v_tz := 'Europe/London';
      v_times := '{"Fajr":"05:30","Dhuhr":"12:05","Asr":"14:15","Maghrib":"16:05","Isha":"17:45","NextFajr":"05:31"}'::jsonb;
    when 'new_york' then
      v_lat := 40.71; v_lng := -74.01; v_method := 2; v_school := 0; v_tz := 'America/New_York';
      v_times := '{"Fajr":"05:25","Dhuhr":"11:50","Asr":"14:20","Maghrib":"16:35","Isha":"18:00","NextFajr":"05:26"}'::jsonb;
    else
      v_lat := 31.45; v_lng := 73.14; v_method := 1; v_school := 1; v_tz := 'Asia/Karachi';
      v_times := '{"Fajr":"05:10","Dhuhr":"12:00","Asr":"15:25","Maghrib":"17:15","Isha":"18:45","NextFajr":"05:11"}'::jsonb;
  end case;

  update public.profiles as p
  set timezone = v_tz,
      prayer_location = pg_catalog.jsonb_build_object(
        'lat', v_lat, 'lng', v_lng, 'method', v_method, 'school', v_school, 'enabled', true
      )
  where p.user_id = v_user_id;

  v_today := (v_now at time zone v_tz)::date;
  for v_d in -1..2 loop
    insert into public.prayer_times_cache (occurrence_date, lat_rounded, lng_rounded, method_id, school, times)
    values (v_today + v_d, v_lat, v_lng, v_method, v_school, v_times)
    on conflict (occurrence_date, lat_rounded, lng_rounded, method_id, school) do update
      set times = excluded.times;
  end loop;

  perform public.dev_clear_today_prayers(v_today);
  perform public.ensure_prayer_occurrences(v_today);

  return pg_catalog.jsonb_build_object('ok', true, 'preset', lower(coalesce(p_preset, 'faisalabad')), 'timezone', v_tz);
end;
$function$;

revoke all on function public.dev_set_prayer_location_preset(text) from public, anon, authenticated, service_role;
grant execute on function public.dev_set_prayer_location_preset(text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Vows: dev_reset_vow_checkin
-- ---------------------------------------------------------------------------
create or replace function public.dev_reset_vow_checkin(
  p_promise_id uuid default null,
  p_date date default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_timezone text;
  v_date date;
  v_deleted integer := 0;
  v_next_trust integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce(profiles.timezone, 'UTC') into v_timezone
  from public.profiles as profiles where profiles.user_id = v_user_id;
  v_date := coalesce(p_date, (v_now at time zone coalesce(v_timezone, 'UTC'))::date);

  delete from public.promise_results as pr
  where pr.user_id = v_user_id
    and pr.result_date = v_date
    and (p_promise_id is null or pr.promise_id = p_promise_id)
    and exists (
      select 1 from public.promises as p
      where p.id = pr.promise_id and p.user_id = v_user_id and p.check_type = 'vow'
    );
  get diagnostics v_deleted = row_count;

  delete from public.trust_ledger as tl
  where tl.user_id = v_user_id
    and tl.reason = 'vow_checkin'
    and (tl.created_at at time zone coalesce(v_timezone, 'UTC'))::date = v_date
    and (p_promise_id is null or tl.ref_id = p_promise_id);

  select greatest(0, least(100, coalesce(pg_catalog.sum(tl.delta), 0)::integer)) into v_next_trust
  from public.trust_ledger as tl where tl.user_id = v_user_id;

  update public.user_state as s set trust = v_next_trust where s.user_id = v_user_id;

  return pg_catalog.jsonb_build_object('ok', true, 'reset_count', v_deleted, 'trust', v_next_trust);
end;
$function$;

revoke all on function public.dev_reset_vow_checkin(uuid, date) from public, anon, authenticated, service_role;
grant execute on function public.dev_reset_vow_checkin(uuid, date) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 6. Safe Danger-Zone Reset: dev_reset_my_test_data()
--    Wipes ONLY the caller's test data rows; NEVER touches auth.users or other users.
-- ---------------------------------------------------------------------------
create or replace function public.dev_reset_my_test_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_trust_start integer := 20;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  select coalesce((c.value #>> '{}')::integer, 20) into v_trust_start
  from public.config as c where c.key = 'trust_start';
  v_trust_start := coalesce(v_trust_start, 20);

  delete from public.occurrence_action_results where user_id = v_user_id;
  delete from public.task_locks where user_id = v_user_id;
  delete from public.task_occurrences where user_id = v_user_id;
  delete from public.tasks where user_id = v_user_id;

  delete from public.prayer_action_results where user_id = v_user_id;
  delete from public.prayer_daily_locks where user_id = v_user_id;
  delete from public.prayer_occurrences where user_id = v_user_id;

  delete from public.promise_results where user_id = v_user_id;
  delete from public.promises where user_id = v_user_id;

  delete from public.nag_log where user_id = v_user_id;
  delete from public.cooldown_action_results where user_id = v_user_id;
  delete from public.day_closures where user_id = v_user_id;
  delete from public.events where user_id = v_user_id;

  delete from public.xp_ledger where user_id = v_user_id;
  delete from public.coin_ledger where user_id = v_user_id;
  delete from public.trust_ledger where user_id = v_user_id;

  insert into public.trust_ledger (user_id, delta, reason)
  values (v_user_id, v_trust_start, 'initial_trust');

  update public.user_state
  set xp_total = 0,
      level = 1,
      coins = 0,
      trust = v_trust_start,
      streak_current = 0,
      streak_best = 0,
      last_active_date = null,
      cooldown_until = null,
      shutdowns_today = 0,
      last_shutdown_date = null
  where user_id = v_user_id;

  return pg_catalog.jsonb_build_object(
    'ok', true,
    'xp_total', 0,
    'level', 1,
    'coins', 0,
    'trust', v_trust_start,
    'streak_current', 0
  );
end;
$function$;

revoke all on function public.dev_reset_my_test_data() from public, anon, authenticated, service_role;
grant execute on function public.dev_reset_my_test_data() to authenticated, service_role;
