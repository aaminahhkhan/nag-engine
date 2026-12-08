-- Add the cosmetic jar using the same locked wallet and purchase ledger.
-- Jar ownership is persistent but separate from furniture equipped in the room.
create or replace function public.x_rewards_action(p_action text default 'view', p_item text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  actor public.user_state%rowtype;
  game public.x_rewards%rowtype;
  today date;
  profile_created timestamptz;
  tz text;
  gift_today date;
  total_tasks integer;
  days_since integer;
  next_day smallint;
  room_open boolean;
  outcome text := 'view';
  amount integer := 0;
  reason text;
begin
  if uid is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  if p_action is null or p_action not in ('view','gift','buy','equip','claim') then
    raise exception 'Unknown rewards action' using errcode = '22023';
  end if;
  -- Serialize every change to the balance with the same row used by task rewards.
  select * into actor from public.user_state where user_id = uid for update;
  if not found then raise exception 'Finish onboarding first'; end if;
  select timezone, created_at into tz, profile_created from public.profiles where user_id = uid;
  if tz is null or not exists(select 1 from pg_catalog.pg_timezone_names where name = tz) then tz := 'UTC'; end if;
  today := (statement_timestamp() at time zone tz)::date;
  room_open := coalesce((profile_created at time zone tz)::date <= today - 2, false);
  select count(*)::integer into total_tasks from public.task_occurrences where user_id=uid and status='done';
  select * into game from public.x_rewards where user_id=uid;
  if not found then
    game.user_id := uid;
    game.gift_day := 0;
    game.owned := '{}';
    game.claimed := '{}';
  end if;
  -- Keep gifts anchored to the account timezone used on the first claim after this change.
  -- Traveling or changing planner settings cannot move the gift date.
  gift_today := (statement_timestamp() at time zone coalesce(game.gift_timezone, tz))::date;
  days_since := gift_today - game.last_gift_date;
  next_day := case when days_since is null then 1
    when days_since <= 0 then game.gift_day
    when game.gift_day = 7 then 1 else game.gift_day + 1 end;

  if p_action = 'gift' then
    if days_since <= 0 then outcome := 'already_claimed';
    else
      game.last_gift_date := gift_today;
      game.gift_timezone := coalesce(game.gift_timezone, tz);
      game.gift_day := next_day;
      amount := (array[10,10,10,15,15,15,40])[next_day];
      reason := 'x_daily_gift';
      outcome := 'gift_claimed';
    end if;
  elsif p_action = 'buy' then
    amount := case p_item when 'lamp' then 20 when 'plant' then 30 when 'books' then 45 when 'star_jar' then 30 else 0 end;
    if amount = 0 then outcome := 'unknown_item';
    elsif actor.level < 5 then outcome := 'shop_locked';
    elsif p_item = any(game.owned) then outcome := 'already_owned';
    elsif actor.coins < amount then outcome := 'not_enough_coins';
    else
      game.owned := array_append(game.owned,p_item);
      amount := -amount;
      reason := 'x_room_purchase';
      outcome := 'purchased';
    end if;
  elsif p_action = 'equip' then
    if not room_open then outcome := 'room_locked';
    elsif p_item is null then game.equipped := null; outcome := 'equipped';
    elsif p_item = 'star_jar' then outcome := 'shelf_item';
    elsif p_item = any(game.owned) then game.equipped := p_item; outcome := 'equipped';
    else outcome := 'not_owned'; end if;
  elsif p_action = 'claim' then
    if p_item is null or p_item not in ('first_steps','showed_up','getting_there') then outcome := 'unknown_item';
    elsif p_item = any(game.claimed) then outcome := 'already_claimed';
    elsif (p_item='first_steps' and total_tasks<3) or (p_item='showed_up' and actor.streak_best<5)
      or (p_item='getting_there' and actor.level<5) then outcome := 'achievement_locked';
    else
      game.claimed := array_append(game.claimed,p_item);
      amount := case p_item when 'first_steps' then 10 when 'showed_up' then 15 else 20 end;
      reason := 'x_achievement';
      outcome := 'achievement_claimed';
    end if;
  end if;

  if reason is not null then
    update public.user_state set coins=coins+amount where user_id=uid returning * into actor;
    insert into public.coin_ledger(user_id,delta,reason) values(uid,amount,reason);
  end if;
  if reason is not null or outcome='equipped' then
    insert into public.x_rewards(user_id,gift_day,last_gift_date,owned,claimed,equipped,gift_timezone)
    values(game.user_id,game.gift_day,game.last_gift_date,game.owned,game.claimed,game.equipped,game.gift_timezone)
    on conflict(user_id) do update set gift_day=excluded.gift_day,last_gift_date=excluded.last_gift_date,
      owned=excluded.owned,claimed=excluded.claimed,equipped=excluded.equipped,gift_timezone=excluded.gift_timezone;
  end if;

  return jsonb_build_object('coins',actor.coins,'level',actor.level,'tasks',total_tasks,'best_streak',actor.streak_best,
    'gift_day',next_day,'claimed_today',coalesce(game.last_gift_date >= gift_today,false),'room_open',room_open,
    'star_jar_available',true,'owned',game.owned,'claimed',game.claimed,'equipped',game.equipped,'outcome',outcome);
end;
$$;
revoke all on function public.x_rewards_action(text,text) from public, anon, authenticated;
grant execute on function public.x_rewards_action(text,text) to authenticated;
