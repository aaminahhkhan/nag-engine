-- Paid cosmetic styles use the original virtual wallet. Prices are provisional.
alter table public.user_state add column player_style_owned text[] not null default '{}'::text[];
alter table public.user_state add column equipped_icon_skin text;
alter table public.user_state add constraint player_styles_valid check (
 player_style_owned <@ array['rainy_teal','starlight_icons']::text[] and
 cardinality(player_style_owned)<=2 and array_position(player_style_owned,null) is null and
 (cardinality(player_style_owned)<=1 or player_style_owned @> array['rainy_teal','starlight_icons']::text[]));
alter table public.user_state drop constraint earned_theme_valid;
alter table public.user_state add constraint earned_theme_valid check (
 equipped_theme is null or (equipped_theme='plum_glow' and title_level_reached>=3) or
 (equipped_theme='indigo_moon' and title_level_reached>=15) or
 (equipped_theme='rainy_teal' and title_level_reached>=5 and equipped_theme=any(player_style_owned)));
alter table public.user_state add constraint equipped_icon_skin_valid check (
 equipped_icon_skin is null or (equipped_icon_skin='starlight_icons' and title_level_reached>=5 and equipped_icon_skin=any(player_style_owned)));
create or replace function public.equip_lifequest_theme(p_theme text,p_expected_theme text,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; result text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 if p_theme is not null and (p_theme not in ('plum_glow','indigo_moon','rainy_teal') or
    (p_theme='plum_glow' and actor.title_level_reached<3) or
    (p_theme='indigo_moon' and actor.title_level_reached<15) or
    (p_theme='rainy_teal' and (actor.title_level_reached<5 or not (p_theme=any(actor.player_style_owned))))) then result:='locked';
 elsif actor.equipped_theme is not distinct from p_theme then result:='equipped';
 elsif actor.equipped_theme is distinct from p_expected_theme then result:='changed';
 else
  update public.user_state set equipped_theme=p_theme where user_id=uid returning * into actor;
  result:='equipped';
 end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'outcome',result,'equipped_theme',actor.equipped_theme,'title_level_reached',actor.title_level_reached,'owned_styles',actor.player_style_owned);
end;$$;
create function public.equip_lifequest_icon_skin(p_skin text,p_expected_skin text,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();actor public.user_state%rowtype;result text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first';end if;
 if p_skin is not null and (p_skin<>'starlight_icons' or actor.title_level_reached<5 or not(p_skin=any(actor.player_style_owned))) then result:='locked';
 elsif actor.equipped_icon_skin is not distinct from p_skin then result:='equipped';
 elsif actor.equipped_icon_skin is distinct from p_expected_skin then result:='changed';
 else update public.user_state set equipped_icon_skin=p_skin where user_id=uid returning * into actor;result:='equipped';end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'outcome',result,'equipped_icon_skin',actor.equipped_icon_skin,'title_level_reached',actor.title_level_reached,'owned_styles',actor.player_style_owned);
end;$$;
create function public.buy_lifequest_player_style(p_item text,p_expected_coins integer,p_expected_cost integer,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();actor public.user_state%rowtype;result text;price integer;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 price:=case p_item when 'rainy_teal' then 55 when 'starlight_icons' then 30 else 0 end;
 if price=0 then raise exception 'unknown_item' using errcode='22023';end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first';end if;
 if p_item=any(actor.player_style_owned) then result:='already_owned';
 elsif actor.title_level_reached<5 or actor.level<5 then result:='locked';
 elsif p_expected_cost is distinct from price then result:='price_changed';
 elsif p_expected_coins is distinct from actor.coins then result:='wallet_changed';
 elsif actor.coins<price then result:='not_enough_coins';
 else
  update public.user_state set coins=coins-price,player_style_owned=array_append(player_style_owned,p_item) where user_id=uid returning * into actor;
  insert into public.coin_ledger(user_id,delta,reason) values(uid,-price,'player_style_purchase');
  result:='purchased';
 end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'outcome',result,'item',p_item,'price',price,'coins',actor.coins,'owned_styles',actor.player_style_owned);
end;$$;
revoke all on function public.equip_lifequest_icon_skin(text,text,uuid) from public,anon,authenticated;
grant execute on function public.equip_lifequest_icon_skin(text,text,uuid) to authenticated;
revoke all on function public.buy_lifequest_player_style(text,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.buy_lifequest_player_style(text,integer,integer,uuid) to authenticated;
