-- Prerequisite for the reviewed earning model. Keep rewards disabled until
-- the user-facing check-in flow and the self-reported-task cutover are reviewed.
insert into public.config (key, value)
values ('focus_rewards_enabled', 'false'::jsonb)
on conflict (key) do nothing;

create table public.focus_reward_sessions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  duration_minutes integer not null check (duration_minutes in (15, 25, 45)),
  starts_at timestamptz not null,
  confirmed_at timestamptz,
  closed_at timestamptz,
  status text not null default 'active' check (status in ('active', 'claimed', 'cancelled', 'expired')),
  xp_awarded integer not null default 0,
  coins_awarded integer not null default 0,
  primary key (user_id, id)
);

create unique index focus_reward_one_active_per_account
on public.focus_reward_sessions (user_id) where status = 'active';

alter table public.focus_reward_sessions enable row level security;
revoke all on public.focus_reward_sessions from public, anon, authenticated, service_role;

create function public.focus_reward_action(
  p_action text,
  p_session_id uuid default null,
  p_minutes integer default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  actor uuid := auth.uid();
  server_now timestamptz;
  session_row public.focus_reward_sessions%rowtype;
  ends_at timestamptz;
  confirm_at timestamptz;
  level_base numeric;
  reward_xp integer;
  reward_coins integer;
  outcome text;
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_action is null or p_action not in ('view', 'start', 'confirm', 'claim', 'cancel') then
    raise exception 'Invalid focus action' using errcode = '22023';
  end if;
  if (p_action <> 'view' and p_session_id is null)
      or (p_action = 'start' and (p_minutes is null or p_minutes not in (15, 25, 45))) then
    raise exception 'Invalid focus session or duration' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.config where key = 'focus_rewards_enabled' and value = 'true'::jsonb
  ) then
    return pg_catalog.jsonb_build_object('outcome', 'disabled');
  end if;

  -- Same lock as gifts, purchases and the ledger insert triggers. Wall clock
  -- starts after the lock, independent of the account timezone or dev clock.
  perform 1 from public.user_state where user_id = actor for update;
  if not found then
    raise exception 'User state not found' using errcode = 'P0002';
  end if;
  server_now := pg_catalog.clock_timestamp();

  update public.focus_reward_sessions
  set status = 'expired', closed_at = server_now
  where user_id = actor and status = 'active'
    and (server_now >= starts_at + pg_catalog.make_interval(mins => duration_minutes + 30)
      or (confirmed_at is null and server_now >= starts_at + pg_catalog.make_interval(mins => duration_minutes)));

  if p_session_id is not null then
    select * into session_row from public.focus_reward_sessions
    where user_id = actor and id = p_session_id;
  end if;

  if p_action = 'start' then
    if session_row.id is not null then
      -- The caller can retry the original ID, but cannot reuse it to change a session.
      if session_row.duration_minutes <> p_minutes then
        raise exception 'Focus session ID already used with another duration' using errcode = '23505';
      end if;
      outcome := session_row.status;
    else
      select * into session_row from public.focus_reward_sessions
      where user_id = actor and status = 'active';
      if session_row.id is not null then
        outcome := 'active_exists';
      else
        insert into public.focus_reward_sessions (user_id, id, duration_minutes, starts_at)
        values (actor, p_session_id, p_minutes, server_now) returning * into session_row;
        outcome := 'active';
      end if;
    end if;
  elsif p_action = 'view' and p_session_id is null then
    select * into session_row from public.focus_reward_sessions
    where user_id = actor and status = 'active';
    outcome := coalesce(session_row.status, 'none');
  elsif session_row.id is null then
    outcome := 'none';
  elsif p_action = 'view' or session_row.status <> 'active' then
    -- A repeated claim returns the recorded result without writing another ledger entry.
    outcome := session_row.status;
  elsif p_action = 'cancel' then
    update public.focus_reward_sessions set status = 'cancelled', closed_at = server_now
    where user_id = actor and id = p_session_id returning * into session_row;
    outcome := 'cancelled';
  elsif p_action = 'confirm' then
    if session_row.confirmed_at is not null then
      outcome := 'confirmed';
    elsif server_now < session_row.starts_at + pg_catalog.make_interval(secs => session_row.duration_minutes * 30) then
      outcome := 'too_early';
    else
      update public.focus_reward_sessions set confirmed_at = server_now
      where user_id = actor and id = p_session_id returning * into session_row;
      outcome := 'confirmed';
    end if;
  else
    if session_row.confirmed_at is null then
      outcome := 'needs_confirmation';
    elsif server_now < session_row.starts_at + pg_catalog.make_interval(mins => session_row.duration_minutes) then
      outcome := 'too_early';
    else
      select (value #>> '{}')::numeric into level_base from public.config where key = 'level_xp_base';
      if level_base is null or level_base <= 0 then
        raise exception 'Required level config is missing or invalid' using errcode = '22023';
      end if;

      reward_xp := session_row.duration_minutes;
      reward_coins := session_row.duration_minutes / 15;
      insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
      values (actor, reward_xp, 'focus_session_claimed', 'focus_session', p_session_id);
      insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
      values (actor, reward_coins, 'focus_session_claimed', 'focus_session', p_session_id);
      update public.user_state as state
      set xp_total = state.xp_total + reward_xp, coins = state.coins + reward_coins,
          level = pg_catalog.floor(pg_catalog.sqrt(greatest(state.xp_total + reward_xp, 0)::numeric / level_base))::integer + 1
      where state.user_id = actor;
      update public.focus_reward_sessions
      set status = 'claimed', closed_at = server_now, xp_awarded = reward_xp, coins_awarded = reward_coins
      where user_id = actor and id = p_session_id returning * into session_row;
      outcome := 'claimed';
    end if;
  end if;

  if session_row.id is not null then
    ends_at := session_row.starts_at + pg_catalog.make_interval(mins => session_row.duration_minutes);
    confirm_at := session_row.starts_at + pg_catalog.make_interval(secs => session_row.duration_minutes * 30);
  end if;
  return pg_catalog.jsonb_build_object(
    'outcome', outcome, 'server_now', server_now, 'id', session_row.id,
    'duration_minutes', session_row.duration_minutes, 'confirm_at', confirm_at,
    'ends_at', ends_at, 'confirmed_at', session_row.confirmed_at,
    'xp_awarded', session_row.xp_awarded, 'coins_awarded', session_row.coins_awarded
  );
end;
$function$;

revoke all on function public.focus_reward_action(text, uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.focus_reward_action(text, uuid, integer) to authenticated;
