-- Starter companion concepts are separate from X, own avatar, titles, Coins,
-- trust and progression; the reached level is a durable earned gate.
alter table public.user_state add column equipped_companion text;
alter table public.user_state add constraint earned_companion_valid check (
 equipped_companion is null or (equipped_companion in ('mochi','moss') and title_level_reached>=10));
create function public.equip_lifequest_companion(p_companion text,p_expected_companion text,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; result text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 if p_companion is not null and (p_companion not in ('mochi','moss') or actor.title_level_reached<10) then result:='locked';
 elsif actor.equipped_companion is not distinct from p_companion then result:='equipped';
 elsif actor.equipped_companion is distinct from p_expected_companion then result:='changed';
 else
  update public.user_state set equipped_companion=p_companion where user_id=uid returning * into actor;
  result:='equipped';
 end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'outcome',result,'equipped_companion',actor.equipped_companion,'title_level_reached',actor.title_level_reached);
end;$$;
revoke all on function public.equip_lifequest_companion(text,text,uuid) from public,anon,authenticated;
grant execute on function public.equip_lifequest_companion(text,text,uuid) to authenticated;
