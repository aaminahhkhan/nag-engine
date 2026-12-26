-- Issue #6: separate factual checklist completion from spendable earnings.
-- This is a review candidate, not an instruction to deploy. Existing ledger,
-- balances, claimed rewards, equipped cosmetics, and earned eligibility remain.
insert into public.config(key,value) values('task_earning_model','"focus"'::jsonb)
 on conflict(key) do update set value=excluded.value;
update public.config set value='true'::jsonb where key='focus_rewards_enabled';

-- Snapshot previously qualified but not-yet-claimed milestones at cutover.
-- These fields are server-owned and never reset by changing/undoing a task.
alter table public.x_rewards add column legacy_first_steps_eligible boolean not null default false,
 add column legacy_showed_up_eligible boolean not null default false;
insert into public.x_rewards(user_id,legacy_first_steps_eligible,legacy_showed_up_eligible)
select u.user_id,coalesce(d.completed,0)>=3,u.streak_best>=5
from public.user_state u left join (
 select user_id,count(*) as completed from public.task_occurrences where status='done' group by user_id
) d on d.user_id=u.user_id
where coalesce(d.completed,0)>=3 or u.streak_best>=5
on conflict(user_id) do update set legacy_first_steps_eligible=excluded.legacy_first_steps_eligible,
 legacy_showed_up_eligible=excluded.legacy_showed_up_eligible;
create index focus_reward_claimed_owner_day on public.focus_reward_sessions(user_id,closed_at) where status='claimed';

-- Bind every client action to the account that displayed the review, including
-- the read on restart. The existing function locks the wallet and calendar,
-- enforces elapsed server time and exact session idempotence.
create function public.reviewed_focus_reward_action(expected_owner uuid,p_action text,p_session_id uuid default null,p_minutes integer default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 result:=public.focus_reward_action(p_action,p_session_id,p_minutes);
 return result||pg_catalog.jsonb_build_object('owner_id',uid);
end;$$;
revoke all on function public.reviewed_focus_reward_action(uuid,text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.reviewed_focus_reward_action(uuid,text,uuid,integer) to authenticated;

create or replace function lifequest_private._calendar_base_complete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_action text;
  v_action_occurrence_id uuid;
  v_result jsonb;
  v_timezone text;
  v_edit_window_days integer;
  v_today date;
  v_occurrence_date date;
  v_task_id uuid;
  v_status text;
  v_effort smallint;
  v_important boolean;
  v_locked_until timestamptz;
  v_trivial_count integer;
  v_trivial_full_xp_per_day integer;
  v_xp_per_effort numeric;
  v_important_multiplier numeric;
  v_coins_divisor numeric;
  v_level_xp_base numeric;
  v_is_trivial boolean;
  v_daily_budget integer;
  v_focus_mode boolean;
  v_occurrence_day_xp bigint;
  v_completion_day_xp bigint;
  v_uncapped_xp integer;
  v_xp_awarded integer;
  v_coins_awarded integer;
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
    pg_catalog.hashtextextended('occurrence_state:' || v_user_id::text, 0)
  );
  v_now := public._now();

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || p_client_event_id::text, 0)
  );

  select actions.action, actions.occurrence_id, actions.result
  into v_action, v_action_occurrence_id, v_result
  from public.occurrence_action_results as actions
  where actions.user_id = v_user_id
    and actions.client_event_id = p_client_event_id;

  if found then
    if v_action <> 'complete' or v_action_occurrence_id <> p_occurrence_id then
      raise exception 'Client event id was already used for another action' using errcode = '23505';
    end if;
    return v_result;
  end if;

  select profiles.timezone into v_timezone
  from public.profiles as profiles
  where profiles.user_id = v_user_id;

  if not found then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  select occurrences.task_id, occurrences.occurrence_date, occurrences.status, tasks.effort, tasks.important
  into v_task_id, v_occurrence_date, v_status, v_effort, v_important
  from public.task_occurrences as occurrences
  join public.tasks as tasks
    on tasks.id = occurrences.task_id
   and tasks.user_id = occurrences.user_id
  where occurrences.id = p_occurrence_id
    and occurrences.user_id = v_user_id
  for update of occurrences;

  if not found then
    raise exception 'Occurrence not found or not owned by caller' using errcode = 'P0002';
  end if;

  select tl.locked_until into v_locked_until
  from public.task_locks as tl
  where tl.user_id = v_user_id
    and tl.task_id = v_task_id
    and tl.locked_until > v_now;

  if found then
    raise exception 'Task is locked by X until %', v_locked_until using errcode = '55000';
  end if;

  if v_status = 'done' then
    raise exception 'Occurrence is already done' using errcode = '55000';
  end if;

  select (config.value #>> '{}')::integer into v_edit_window_days
  from public.config as config where config.key = 'edit_window_days';
  select (config.value #>> '{}')::numeric into v_xp_per_effort
  from public.config as config where config.key = 'xp_per_effort';
  select (config.value #>> '{}')::numeric into v_important_multiplier
  from public.config as config where config.key = 'important_multiplier';
  select (config.value #>> '{}')::numeric into v_coins_divisor
  from public.config as config where config.key = 'coins_divisor';
  select (config.value #>> '{}')::integer into v_trivial_full_xp_per_day
  from public.config as config where config.key = 'trivial_full_xp_per_day';
  select (config.value #>> '{}')::numeric into v_level_xp_base
  from public.config as config where config.key = 'level_xp_base';

  if v_edit_window_days is null or v_xp_per_effort is null
    or v_important_multiplier is null or v_coins_divisor is null
    or v_trivial_full_xp_per_day is null or v_level_xp_base is null
    or v_coins_divisor <= 0 or v_level_xp_base <= 0
  then
    raise exception 'Required task reward config is missing or invalid' using errcode = '22023';
  end if;

  v_today := (v_now at time zone v_timezone)::date;
  if v_occurrence_date < v_today - v_edit_window_days then
    raise exception 'Occurrence is outside the edit window' using errcode = '22023';
  end if;

  -- The new earning model does not ration checkboxes. A task check records
  -- completion, not a claim of spendable XP or Coins. The old calculation is
  -- retained only behind a server-owned legacy rollout/testing configuration.
  select not exists(select 1 from public.config where key='task_earning_model' and value='"legacy_capped"'::jsonb) into v_focus_mode;
  if v_focus_mode then
    v_xp_awarded:=0;
    v_coins_awarded:=0;
    v_uncapped_xp:=0;
  else
    select pg_catalog.count(*)::integer into v_trivial_count
    from public.task_occurrences as occurrences
    join public.tasks as tasks
      on tasks.id = occurrences.task_id
     and tasks.user_id = occurrences.user_id
    where occurrences.user_id = v_user_id
      and occurrences.occurrence_date = v_occurrence_date
      and occurrences.status = 'done'
      and coalesce(occurrences.completion_effort,tasks.effort) = 1;
  
    v_is_trivial := v_effort = 1 and v_trivial_count >= v_trivial_full_xp_per_day;
    v_xp_awarded := pg_catalog.floor(
      v_effort::numeric * v_xp_per_effort
      * case when v_important then v_important_multiplier else 1 end
      * case when v_is_trivial then 0.5 else 1 end
    )::integer;
    -- Check both the planned date and the date on which credit was earned.
    -- An unsettled past-day edit is legitimate, but cannot bypass today's budget.
    -- Archived done occurrences still count. Undo restores only the credit it
    -- actually reversed; a zero-reward completion remains an ordinary done task.
    select (value #>> '{}')::integer into v_daily_budget
      from public.config where key='task_daily_xp_budget';
    if v_daily_budget is null or v_daily_budget < 0 then
      raise exception 'Task reward budget is missing or invalid' using errcode='22023';
    end if;
    select coalesce(sum(o.xp_awarded) filter(where o.occurrence_date=v_occurrence_date),0),
      coalesce(sum(o.xp_awarded) filter(where o.completed_at >= v_today::timestamp at time zone v_timezone
        and o.completed_at < (v_today+1)::timestamp at time zone v_timezone),0)
    into v_occurrence_day_xp,v_completion_day_xp
    from public.task_occurrences o where o.user_id=v_user_id and o.status='done'
      and (o.occurrence_date=v_occurrence_date or
        (o.completed_at >= v_today::timestamp at time zone v_timezone and
         o.completed_at < (v_today+1)::timestamp at time zone v_timezone));
    v_uncapped_xp:=v_xp_awarded;
    v_xp_awarded:=least(v_xp_awarded,greatest(0,v_daily_budget-greatest(v_occurrence_day_xp,v_completion_day_xp)))::integer;
    v_coins_awarded := pg_catalog.floor(v_xp_awarded::numeric / v_coins_divisor)::integer;
  end if;

  update public.task_occurrences as occurrences
  set status = 'done', completed_at = v_now, completion_effort = v_effort,
      xp_awarded = v_xp_awarded, coins_awarded = v_coins_awarded
  where occurrences.id = p_occurrence_id and occurrences.user_id = v_user_id;

  if v_focus_mode then
    -- No zero-value earning ledger rows are needed; a real task receipt and
    -- factual event still record every completion. Read the existing wallet.
    select xp_total,coins,level into v_xp_total,v_coins_total,v_level
      from public.user_state where user_id=v_user_id for update;
  else
    insert into public.xp_ledger (user_id, delta, reason, ref_type, ref_id)
    values (v_user_id, v_xp_awarded, 'task_completed', 'task_occurrence', p_occurrence_id);
    insert into public.coin_ledger (user_id, delta, reason, ref_type, ref_id)
    values (v_user_id, v_coins_awarded, 'task_completed', 'task_occurrence', p_occurrence_id);
  
    select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_xp_total
    from public.xp_ledger as ledger where ledger.user_id = v_user_id;
    select coalesce(pg_catalog.sum(ledger.delta), 0)::integer into v_coins_total
    from public.coin_ledger as ledger where ledger.user_id = v_user_id;
    v_level := pg_catalog.floor(pg_catalog.sqrt(greatest(v_xp_total, 0)::numeric / v_level_xp_base))::integer + 1;
  
    update public.user_state as state
    set xp_total = v_xp_total, coins = v_coins_total, level = v_level
    where state.user_id = v_user_id;
  end if;

  if not found then
    raise exception 'User state not found' using errcode = 'P0002';
  end if;

  v_result := pg_catalog.jsonb_build_object(
    'occurrence_id', p_occurrence_id,
    'xp_awarded', v_xp_awarded,
    'daily_reward_limited', not v_focus_mode and v_xp_awarded<v_uncapped_xp,
    'earning_model', case when v_focus_mode then 'focus' else 'legacy_capped' end,
    'coins_awarded', v_coins_awarded,
    'xp_total', v_xp_total,
    'coins', v_coins_total,
    'level', v_level
  );

  insert into public.occurrence_action_results (user_id, client_event_id, action, occurrence_id, result)
  values (v_user_id, p_client_event_id, 'complete', p_occurrence_id, v_result);

  insert into public.events (
    user_id, client_event_id, type, payload, screen, occurred_at
  ) values (
    v_user_id, p_client_event_id, 'task_completed', v_result, 'tasks', v_now
  );

  return v_result;
end;
$function$;


revoke all on function lifequest_private._calendar_base_complete_occurrence(uuid,uuid) from public,anon,authenticated,service_role;

create or replace function lifequest_private._calendar_base_x_rewards_action(p_action text default 'view', p_item text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid(); actor public.user_state%rowtype; game public.x_rewards%rowtype;
 today date; profile_created timestamptz; tz text; gift_today date; total_tasks integer;
 days_since integer; next_day smallint; room_open boolean; outcome text:='view';
 focus_mode boolean; focus_count integer; focus_days integer; first_ready boolean; showed_ready boolean;
 amount integer:=0; reason text; wardrobe_changed boolean:=false;
begin
 if uid is null then raise exception 'Sign in first' using errcode='42501'; end if;
 if p_action is null or p_action not in ('view','gift','buy','equip','claim') then raise exception 'Unknown rewards action' using errcode='22023'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 select timezone,created_at into tz,profile_created from public.profiles where user_id=uid;
 if tz is null or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then tz:='UTC'; end if;
 today:=(statement_timestamp() at time zone tz)::date;
 room_open:=coalesce((profile_created at time zone tz)::date<=today-2,false);
 select count(*)::integer into total_tasks from public.task_occurrences where user_id=uid and status='done';
 select * into game from public.x_rewards where user_id=uid;
 if not found then
  game.user_id:=uid;game.gift_day:=0;game.owned:='{}';game.claimed:='{}';
  game.outfit_owned:=array['starter_coat'];game.equipped_outfit:='starter_coat';
 end if;
 game.outfit_owned:=coalesce(game.outfit_owned,array['starter_coat']);
 if not ('starter_coat'=any(game.outfit_owned)) then game.outfit_owned:=array_prepend('starter_coat',game.outfit_owned);wardrobe_changed:=true;end if;
 -- Earned ownership is durable. It is never withdrawn if history or balancing changes later.
 select not exists(select 1 from public.config where key='task_earning_model' and value='"legacy_capped"'::jsonb) into focus_mode;
 select count(*)::integer,count(distinct (closed_at at time zone 'UTC')::date)::integer into focus_count,focus_days
  from public.focus_reward_sessions where user_id=uid and status='claimed';
 first_ready:=case when focus_mode then coalesce(game.legacy_first_steps_eligible,false) or focus_count>=3 else total_tasks>=3 end;
 showed_ready:=case when focus_mode then coalesce(game.legacy_showed_up_eligible,false) or focus_days>=5 else actor.streak_best>=5 end;
 if first_ready and not ('blue_hour_cardigan'=any(game.outfit_owned)) then
  game.outfit_owned:=array_append(game.outfit_owned,'blue_hour_cardigan');wardrobe_changed:=true;
  if p_action='view' then outcome:='outfit_earned';end if;
 end if;
 gift_today:=(statement_timestamp() at time zone coalesce(game.gift_timezone,tz))::date;
 days_since:=gift_today-game.last_gift_date;
 next_day:=case when days_since is null then 1 when days_since<=0 then game.gift_day when game.gift_day=7 then 1 else game.gift_day+1 end;
 if p_action='gift' then
  if days_since<=0 then outcome:='already_claimed';
  else game.last_gift_date:=gift_today;game.gift_timezone:=coalesce(game.gift_timezone,tz);game.gift_day:=next_day;
   amount:=(array[10,10,10,15,15,15,40])[next_day];reason:='x_daily_gift';outcome:='gift_claimed';end if;
 elsif p_action='buy' then
  amount:=case p_item when 'lamp' then 20 when 'plant' then 30 when 'books' then 45 when 'star_jar' then 30 when 'moonlit_vest' then 60 else 0 end;
  if amount=0 then outcome:='unknown_item';
  elsif actor.level<5 then outcome:='shop_locked';
  elsif (p_item='moonlit_vest' and p_item=any(game.outfit_owned)) or (p_item<>'moonlit_vest' and p_item=any(game.owned)) then outcome:='already_owned';
  elsif actor.coins<amount then outcome:='not_enough_coins';
  else
   if p_item='moonlit_vest' then game.outfit_owned:=array_append(game.outfit_owned,p_item);wardrobe_changed:=true;
   else game.owned:=array_append(game.owned,p_item);end if;
   amount:=-amount;reason:='x_room_purchase';outcome:='purchased';
  end if;
 elsif p_action='equip' then
  if not room_open then outcome:='room_locked';
  elsif p_item in ('starter_coat','blue_hour_cardigan','moonlit_vest') then
   if p_item=any(game.outfit_owned) then game.equipped_outfit:=p_item;wardrobe_changed:=true;outcome:='equipped';
   else outcome:='not_owned';end if;
  elsif p_item is null then game.equipped:=null;outcome:='equipped';
  elsif p_item='star_jar' then outcome:='shelf_item';
  elsif p_item=any(game.owned) then game.equipped:=p_item;outcome:='equipped';
  else outcome:='not_owned';end if;
 elsif p_action='claim' then
  if p_item is null or p_item not in ('first_steps','showed_up','getting_there') then outcome:='unknown_item';
  elsif p_item=any(game.claimed) then outcome:='already_claimed';
  elsif (p_item='first_steps' and not first_ready) or (p_item='showed_up' and not showed_ready) or (p_item='getting_there' and actor.level<5) then outcome:='achievement_locked';
  else game.claimed:=array_append(game.claimed,p_item);amount:=case p_item when 'first_steps' then 10 when 'showed_up' then 15 else 20 end;
   reason:='x_achievement';outcome:='achievement_claimed';end if;
 end if;
 if reason is not null then
  update public.user_state set coins=coins+amount where user_id=uid returning * into actor;
  insert into public.coin_ledger(user_id,delta,reason) values(uid,amount,reason);
 end if;
 if reason is not null or outcome='equipped' or wardrobe_changed then
  insert into public.x_rewards(user_id,gift_day,last_gift_date,owned,claimed,equipped,gift_timezone,outfit_owned,equipped_outfit)
  values(game.user_id,game.gift_day,game.last_gift_date,game.owned,game.claimed,game.equipped,game.gift_timezone,game.outfit_owned,game.equipped_outfit)
  on conflict(user_id) do update set gift_day=excluded.gift_day,last_gift_date=excluded.last_gift_date,owned=excluded.owned,
   claimed=excluded.claimed,equipped=excluded.equipped,gift_timezone=excluded.gift_timezone,
   outfit_owned=excluded.outfit_owned,equipped_outfit=excluded.equipped_outfit;
 end if;
 return jsonb_build_object('coins',actor.coins,'level',actor.level,'tasks',total_tasks,'best_streak',actor.streak_best,
  'gift_day',next_day,'claimed_today',coalesce(game.last_gift_date>=gift_today,false),'room_open',room_open,'star_jar_available',true,
  'earning_model',case when focus_mode then 'focus' else 'legacy_capped' end,
  'focus_sessions',focus_count,'focus_days',focus_days,'first_steps_ready',first_ready,'showed_up_ready',showed_ready,
  'owned',game.owned,'claimed',game.claimed,'equipped',game.equipped,'outfit_owned',game.outfit_owned,
  'equipped_outfit',game.equipped_outfit,'outcome',outcome);
end;$$;
revoke all on function lifequest_private._calendar_base_x_rewards_action(text,text) from public,anon,authenticated,service_role;

-- Wardrobe migration had replaced the earlier calendar-locked wrapper.
-- Restore it so task, focus, profile calendar and gift/shop mutations share
-- the same lock order and both old/new client signatures use the new policy.
create or replace function public.x_rewards_action(p_action text default 'view',p_item text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform lifequest_private.lock_calendar(auth.uid());
 return lifequest_private._calendar_base_x_rewards_action(p_action,p_item);
end;$$;
revoke all on function public.x_rewards_action(text,text) from public,anon,authenticated,service_role;
grant execute on function public.x_rewards_action(text,text) to authenticated;
