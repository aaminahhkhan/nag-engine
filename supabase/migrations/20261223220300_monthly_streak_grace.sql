-- Durable level-10 perk: claim one free pass per profile calendar month.
-- Uses the same single unused slot and separate continuity rules, not a
-- second wallet, automatic repair, or direct Trust gain.
alter table public.streak_grace_tokens
 add column earned_month date,
 add column earned_zone text,
 drop constraint streak_grace_tokens_source_check,
 drop constraint streak_grace_tokens_check;
alter table public.streak_grace_tokens
 add constraint streak_grace_tokens_source_check check(source in ('gift','shop','monthly')),
 add constraint streak_grace_tokens_source_fields check(
 (source in ('gift','monthly') and paid_cost=0 and purchase_expected_coins is null and purchase_coins_after is null and purchase_zone is null)
 or (source='shop' and paid_cost=25 and purchase_expected_coins is not null and purchase_coins_after=purchase_expected_coins-paid_cost and purchase_zone is not null)),
 add constraint streak_grace_tokens_month_fields check(
 (source='monthly' and earned_month is not null and earned_month=date_trunc('month',earned_day::timestamp)::date and earned_zone is not null)
 or (source<>'monthly' and earned_month is null and earned_zone is null));
create unique index streak_grace_one_monthly_perk on public.streak_grace_tokens(user_id,earned_month) where source='monthly';

create or replace function public.get_streak_grace(expected_owner uuid,expected_zone text,expected_today date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tz text; today date; token public.streak_grace_tokens%rowtype; closure public.day_closures%rowtype;
 state public.user_state%rowtype; run jsonb; preview jsonb; candidate jsonb:=null; month_start date; monthly_status text;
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
 month_start:=date_trunc('month',today::timestamp)::date;
 monthly_status:=case when coalesce(state.title_level_reached,state.level)<10 then 'locked'
  when exists(select 1 from public.streak_grace_tokens where user_id=uid and source='monthly' and earned_month=month_start) then 'claimed'
  when token.id is not null then 'held' else 'available' end;
 return jsonb_build_object('owner_id',uid,'profile_day',today,'zone',tz,'coins',state.coins,'level',state.level,'price',25,'factual_streak',state.streak_current,
  'token_id',token.id,'token_source',token.source,'run',run,'candidate',candidate,'monthly',jsonb_build_object('month',month_start,'status',monthly_status));
end;$$;
revoke all on function public.get_streak_grace(uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.get_streak_grace(uuid,text,date) to authenticated;


create function public.claim_monthly_streak_grace(expected_owner uuid,expected_zone text,expected_today date,request_id uuid,expected_month date)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;month_start date;token public.streak_grace_tokens%rowtype;
 state public.user_state%rowtype;outcome text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if request_id is null or expected_month is null then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into token from public.streak_grace_tokens where user_id=uid and id=request_id;
 if found then
  if token.source<>'monthly' or token.earned_month is distinct from expected_month or token.earned_zone is distinct from expected_zone or token.earned_day is distinct from expected_today
   then raise exception 'review_request_reused' using errcode='22023';end if;
  return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome','claimed','month',token.earned_month,'token_id',token.id,'replayed',true);
 end if;
 select timezone into tz from public.profiles where user_id=uid;today:=(public._now() at time zone tz)::date;
 if tz is null or tz is distinct from expected_zone or today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 month_start:=date_trunc('month',today::timestamp)::date;
 if month_start is distinct from expected_month then raise exception 'calendar_changed' using errcode='22023';end if;
 select * into state from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first';end if;
 outcome:=case when coalesce(state.title_level_reached,state.level)<10 then 'locked'
  when exists(select 1 from public.streak_grace_tokens where user_id=uid and source='monthly' and earned_month=month_start) then 'already_claimed'
  when exists(select 1 from public.streak_grace_tokens where user_id=uid and used_day is null) then 'already_owned' else null end;
 if outcome is not null then return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome',outcome,'month',month_start);end if;
 insert into public.streak_grace_tokens(id,user_id,source,earned_day,earned_week,earned_month,earned_zone,paid_cost)
 values(request_id,uid,'monthly',today,today-extract(isodow from today)::integer+1,month_start,tz,0);
 return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome','claimed','month',month_start,'token_id',request_id,'replayed',false);
end;
$$;
revoke all on function public.claim_monthly_streak_grace(uuid,text,date,uuid,date) from public,anon,authenticated,service_role;
grant execute on function public.claim_monthly_streak_grace(uuid,text,date,uuid,date) to authenticated;

create or replace function public.buy_streak_grace(expected_owner uuid,expected_zone text,expected_today date,request_id uuid,expected_coins integer,expected_price integer)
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
 if coalesce(state.title_level_reached,state.level)>=10
  and not exists(select 1 from public.streak_grace_tokens where user_id=uid and source='monthly' and earned_month=date_trunc('month',today::timestamp)::date) then
  return jsonb_build_object('owner_id',uid,'request_id',request_id,'outcome','monthly_available','price',price,'coins_after',state.coins);end if;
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

