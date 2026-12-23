-- Provisional starter character milestone; the earned level high-water mark
-- already persists through XP undo. No wallet, trust or title mutation.
alter table public.user_state add column equipped_character text;
alter table public.user_state add constraint earned_character_valid check (
 equipped_character is null or (equipped_character in ('violet_traveler','moon_traveler') and title_level_reached>=5));
create function public.equip_lifequest_character(p_character text,p_expected_character text,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; result text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 if p_character is not null and (p_character not in ('violet_traveler','moon_traveler') or actor.title_level_reached<5) then result:='locked';
 elsif actor.equipped_character is not distinct from p_character then result:='equipped';
 elsif actor.equipped_character is distinct from p_expected_character then result:='changed';
 else
  update public.user_state set equipped_character=p_character where user_id=uid returning * into actor;
  result:='equipped';
 end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'outcome',result,'equipped_character',actor.equipped_character,'title_level_reached',actor.title_level_reached);
end;$$;
revoke all on function public.equip_lifequest_character(text,text,uuid) from public,anon,authenticated;
grant execute on function public.equip_lifequest_character(text,text,uuid) to authenticated;
-- New title clients must bind to the account shown in the UI too.
create function public.equip_lifequest_title(p_title text,p_expected_title text,expected_owner uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 result:=public.equip_lifequest_title(p_title,p_expected_title);
 return result||pg_catalog.jsonb_build_object('owner_id',uid);
end;$$;
revoke all on function public.equip_lifequest_title(text,text,uuid) from public,anon,authenticated;
grant execute on function public.equip_lifequest_title(text,text,uuid) to authenticated;
