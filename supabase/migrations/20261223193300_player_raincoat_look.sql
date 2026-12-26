-- The player's purchased look is separate from X's wardrobe and room decor.
-- Provisional review price; an explicit exact wallet review is required.
alter table public.user_state add column player_look_owned text[] not null default '{}'::text[];
alter table public.user_state add constraint player_look_valid check (player_look_owned <@ array['raincoat_traveler']::text[] and cardinality(player_look_owned)<=1 and array_position(player_look_owned,null) is null);
alter table public.user_state drop constraint earned_character_valid;
alter table public.user_state add constraint earned_character_valid check (
 equipped_character is null or (title_level_reached>=5 and
 (equipped_character in ('violet_traveler','moon_traveler') or (equipped_character='raincoat_traveler' and equipped_character=any(player_look_owned)))));
create or replace function public.equip_lifequest_character(p_character text,p_expected_character text,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; result text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 if p_character is not null and (actor.title_level_reached<5 or (p_character not in ('violet_traveler','moon_traveler') and not (p_character=any(actor.player_look_owned)))) then result:='locked';
 elsif actor.equipped_character is not distinct from p_character then result:='equipped';
 elsif actor.equipped_character is distinct from p_expected_character then result:='changed';
 else update public.user_state set equipped_character=p_character where user_id=uid returning * into actor;result:='equipped';end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'outcome',result,'equipped_character',actor.equipped_character,'title_level_reached',actor.title_level_reached,'owned_looks',actor.player_look_owned);
end;$$;
revoke all on function public.equip_lifequest_character(text,text,uuid) from public,anon,authenticated;
grant execute on function public.equip_lifequest_character(text,text,uuid) to authenticated;
create function public.buy_lifequest_player_look(p_item text,p_expected_coins integer,p_expected_cost integer,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; result text; price integer:=45;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 if p_item is distinct from 'raincoat_traveler' then raise exception 'unknown_item' using errcode='22023';end if;
 -- The same canonical wallet row lock used by room purchases and task rewards.
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 if p_item=any(actor.player_look_owned) then result:='already_owned';
 elsif actor.title_level_reached<5 or actor.level<5 then result:='locked';
 elsif p_expected_cost is distinct from price then result:='price_changed';
 elsif p_expected_coins is distinct from actor.coins then result:='wallet_changed';
 elsif actor.coins<price then result:='not_enough_coins';
 else
  update public.user_state set coins=coins-price,player_look_owned=array_append(player_look_owned,p_item) where user_id=uid returning * into actor;
  insert into public.coin_ledger(user_id,delta,reason) values(uid,-price,'player_look_purchase');
  result:='purchased';
 end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'outcome',result,'item',p_item,'price',price,'coins',actor.coins,'owned_looks',actor.player_look_owned);
end;$$;
revoke all on function public.buy_lifequest_player_look(text,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.buy_lifequest_player_look(text,integer,integer,uuid) to authenticated;
