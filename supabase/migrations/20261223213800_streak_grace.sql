-- Optional streak grace protects only a separately displayed continuity run.
-- It never changes canonical day closures, factual streaks, Trust, XP, or
-- achievements. Coins are virtual; the 25-coin price is provisional.
create table public.streak_grace_tokens(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 source text not null check(source in ('gift','shop')),
 earned_day date not null,
 earned_week date not null,
 paid_cost integer not null check(paid_cost in (0,25)),
 purchase_expected_coins integer,
 purchase_coins_after integer,
 purchase_zone text,
 used_day date,
 used_request uuid,
 used_zone text,
 used_good_days integer,
 used_protected_days integer,
 created_at timestamptz not null default now(),
 used_at timestamptz,
 check((source='gift' and paid_cost=0 and purchase_expected_coins is null and purchase_coins_after is null and purchase_zone is null)
   or(source='shop' and paid_cost=25 and purchase_expected_coins is not null and purchase_coins_after=purchase_expected_coins-paid_cost and purchase_zone is not null)),
 check((used_day is null and used_request is null and used_zone is null and used_good_days is null and used_protected_days is null and used_at is null)
   or(used_day is not null and used_request is not null and used_zone is not null and used_good_days>=1 and used_protected_days>=1 and used_at is not null))
);
create unique index streak_grace_one_available on public.streak_grace_tokens(user_id) where used_day is null;
create unique index streak_grace_one_weekly_gift on public.streak_grace_tokens(user_id,earned_week) where source='gift';
create unique index streak_grace_used_day on public.streak_grace_tokens(user_id,used_day) where used_day is not null;
create unique index streak_grace_use_request on public.streak_grace_tokens(user_id,used_request) where used_request is not null;
alter table public.streak_grace_tokens enable row level security;
create policy streak_grace_read_own on public.streak_grace_tokens for select to authenticated using(auth.uid()=user_id);
revoke all on public.streak_grace_tokens from public,anon,authenticated;
grant select on public.streak_grace_tokens to authenticated;
grant all on public.streak_grace_tokens to service_role;

create function lifequest_private.earn_third_gift_grace()
returns trigger language plpgsql set search_path='' as $$
begin
 if old.gift_day=2 and new.gift_day=3 and new.last_gift_date>old.last_gift_date then
  insert into public.streak_grace_tokens(user_id,source,earned_day,earned_week,paid_cost)
  values(new.user_id,'gift',new.last_gift_date,new.last_gift_date-extract(isodow from new.last_gift_date)::integer+1,0) on conflict do nothing;
 end if;
 return new;
end;$$;
revoke all on function lifequest_private.earn_third_gift_grace() from public,anon,authenticated,service_role;
create trigger earn_third_gift_grace after update of gift_day,last_gift_date on public.x_rewards
for each row execute function lifequest_private.earn_third_gift_grace();

-- Backwards over contiguous known dates, at most 90. An empty closed day
-- is neutral; an unknown day is not assumed good or bad. Protected misses
-- bridge, but never count as completed good days.
create function lifequest_private.streak_grace_run(uid uuid,end_day date,preview_day date default null)
returns jsonb language plpgsql stable set search_path='' as $$
declare date_at date; closure public.day_closures%rowtype; good integer:=0; protected integer:=0; known boolean:=false; limited boolean:=false;
begin
 for i in 0..89 loop
  date_at:=end_day-i;
  select * into closure from public.day_closures d where d.user_id=uid and d.date=date_at;
  if not found then limited:=true;exit;end if;
  known:=true;
  if i=89 then limited:=true;end if;
  if closure.tasks_total=0 then continue;end if;
  if closure.good_day then good:=good+1;
  elsif preview_day=date_at or exists(select 1 from public.streak_grace_tokens t where t.user_id=uid and t.used_day=date_at)
    then protected:=protected+1;
  else exit;end if;
 end loop;
 return jsonb_build_object('known',known,'good_days',good,'protected_days',protected,'history_limited',limited);
end;$$;
revoke all on function lifequest_private.streak_grace_run(uuid,date,date) from public,anon,authenticated,service_role;

create function public.get_streak_grace(expected_owner uuid,expected_zone text,expected_today date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tz text; today date; token public.streak_grace_tokens%rowtype; closure public.day_closures%rowtype;
 state public.user_state%rowtype; run jsonb; preview jsonb; candidate jsonb:=null;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;today:=(public._now() at time zone tz)::date;
 if tz is null or tz is distinct from expected_zone or today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 select * into state from public.user_state where user_id=uid;if not found then raise exception 'Finish onboarding first';end if;
 select * into token from public.streak_grace_tokens where user_id=uid and used_day is null;
 run:=lifequest_private.streak_grace_run(uid,today-1);
 select * into closure from public.day_closures where user_id=uid and date=today-1;
 if token.id is not null and token.earned_day<=today-1 and found and closure.tasks_total>0 and not closure.good_day then
  preview:=lifequest_private.streak_grace_run(uid,today-1,today-1);
  if (preview->>'good_days')::integer>0 then candidate:=jsonb_build_object('day',today-1,'good_days',(preview->>'good_days')::integer,'protected_days',(preview->>'protected_days')::integer);end if;
 end if;
 return jsonb_build_object('owner_id',uid,'profile_day',today,'zone',tz,'coins',state.coins,'level',state.level,'price',25,'factual_streak',state.streak_current,
  'token_id',token.id,'token_source',token.source,'run',run,'candidate',candidate);
end;$$;
revoke all on function public.get_streak_grace(uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.get_streak_grace(uuid,text,date) to authenticated;

create function public.buy_streak_grace(expected_owner uuid,expected_zone text,expected_today date,request_id uuid,expected_coins integer,expected_price integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tz text; today date; state public.user_state%rowtype; token public.streak_grace_tokens%rowtype; price integer:=25;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if request_id is null then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into token from public.streak_grace_tokens where user_id=uid and id=request_id;
 if found then
  if token.source<>'shop' or token.earned_day is distinct from expected_today or token.purchase_zone is distinct from expected_zone
   or token.purchase_expected_coins is distinct from expected_coins or token.paid_cost is distinct from expected_price
  then raise exception 'review_request_reused' using errcode='22023';end if;
  return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome','purchased','price',token.paid_cost,'coins_after',token.purchase_coins_after,'replayed',true);
 end if;
 select timezone into tz from public.profiles where user_id=uid;today:=(public._now() at time zone tz)::date;
 if tz is null or tz is distinct from expected_zone or today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 select * into state from public.user_state where user_id=uid for update;if not found then raise exception 'Finish onboarding first';end if;
 if exists(select 1 from public.streak_grace_tokens where user_id=uid and used_day is null) then return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome','already_owned','price',price,'coins_after',state.coins);end if;
 if state.level<5 or expected_price is distinct from price or expected_coins is distinct from state.coins or state.coins<price then
  return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome',case when state.level<5 then 'locked' when expected_price is distinct from price then 'price_changed' when expected_coins is distinct from state.coins then 'wallet_changed' else 'not_enough_coins' end,'price',price,'coins_after',state.coins);
 end if;
 update public.user_state set coins=coins-price where user_id=uid returning * into state;
 insert into public.streak_grace_tokens(id,user_id,source,earned_day,earned_week,paid_cost,purchase_expected_coins,purchase_coins_after,purchase_zone)
 values(request_id,uid,'shop',today,today-extract(isodow from today)::integer+1,price,expected_coins,state.coins,tz);
 insert into public.coin_ledger(user_id,delta,reason,ref_type,ref_id) values(uid,-price,'streak_grace_purchase','streak_grace',request_id);
 return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome','purchased','price',price,'coins_after',state.coins,'replayed',false);
end;$$;
revoke all on function public.buy_streak_grace(uuid,text,date,uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.buy_streak_grace(uuid,text,date,uuid,integer,integer) to authenticated;

create function public.use_streak_grace(expected_owner uuid,expected_zone text,expected_today date,expected_token uuid,expected_day date,
 expected_good integer,expected_protected integer,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tz text; today date; now_at timestamptz:=public._now();token public.streak_grace_tokens%rowtype; snapshot jsonb; candidate jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if request_id is null then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into token from public.streak_grace_tokens where user_id=uid and used_request=request_id;
 if found then
  if token.id is distinct from expected_token or token.used_zone is distinct from expected_zone or token.used_day+1 is distinct from expected_today or token.used_day is distinct from expected_day
   or token.used_good_days is distinct from expected_good or token.used_protected_days is distinct from expected_protected then raise exception 'review_request_reused' using errcode='22023';end if;
  return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome','used','token_id',token.id,'day',token.used_day,'good_days',token.used_good_days,'protected_days',token.used_protected_days,'replayed',true);
 end if;
 snapshot:=public.get_streak_grace(uid,expected_zone,expected_today);candidate:=snapshot->'candidate';
 if snapshot->>'token_id' is distinct from expected_token::text or candidate is null or candidate='null'::jsonb
   or candidate->>'day' is distinct from expected_day::text or (candidate->>'good_days')::integer is distinct from expected_good
   or (candidate->>'protected_days')::integer is distinct from expected_protected then
  return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome','review_changed');end if;
 update public.streak_grace_tokens set used_day=expected_day,used_request=request_id,used_zone=expected_zone,
  used_good_days=expected_good,used_protected_days=expected_protected,used_at=now_at
 where user_id=uid and id=expected_token and used_day is null returning * into token;
 if not found then raise exception 'review_changed' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome','used','token_id',token.id,'day',token.used_day,'good_days',token.used_good_days,'protected_days',token.used_protected_days,'replayed',false);
end;$$;
revoke all on function public.use_streak_grace(uuid,text,date,uuid,date,integer,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.use_streak_grace(uuid,text,date,uuid,date,integer,integer,uuid) to authenticated;
