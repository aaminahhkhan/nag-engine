-- Optional cosmetic palette distinct from character, Trust, XP and Coins.
alter table public.user_state add column equipped_theme text;
alter table public.user_state add constraint earned_theme_valid check (
 equipped_theme is null or (equipped_theme='plum_glow' and title_level_reached>=3) or
 (equipped_theme='indigo_moon' and title_level_reached>=15));
create function public.equip_lifequest_theme(p_theme text,p_expected_theme text,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; result text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 if p_theme is not null and (p_theme not in ('plum_glow','indigo_moon') or
    (p_theme='plum_glow' and actor.title_level_reached<3) or
    (p_theme='indigo_moon' and actor.title_level_reached<15)) then result:='locked';
 elsif actor.equipped_theme is not distinct from p_theme then result:='equipped';
 elsif actor.equipped_theme is distinct from p_expected_theme then result:='changed';
 else
  update public.user_state set equipped_theme=p_theme where user_id=uid returning * into actor;
  result:='equipped';
 end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'outcome',result,'equipped_theme',actor.equipped_theme,'title_level_reached',actor.title_level_reached);
end;$$;
revoke all on function public.equip_lifequest_theme(text,text,uuid) from public,anon,authenticated;
grant execute on function public.equip_lifequest_theme(text,text,uuid) to authenticated;
