-- Titles are earned through level progression, never bought. A level correction
-- or undo can lower current level without taking away previously earned titles.
alter table public.user_state add column if not exists title_level_reached integer not null default 1;
alter table public.user_state add column if not exists equipped_title text;
update public.user_state set title_level_reached=greatest(title_level_reached,level)
 where title_level_reached<level;
alter table public.user_state add constraint earned_title_valid check (
 equipped_title is null or
 (equipped_title='steady_steps' and title_level_reached>=5) or
 (equipped_title='quiet_resolve' and title_level_reached>=10) or
 (equipped_title='own_rhythm' and title_level_reached>=20)
);
create function public.preserve_title_level() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then new.title_level_reached:=greatest(new.level,1);
 else new.title_level_reached:=greatest(old.title_level_reached,new.level); end if;
 return new;
end;$$;
create trigger preserve_title_level before insert or update of level on public.user_state
 for each row execute function public.preserve_title_level();
revoke all on function public.preserve_title_level() from public,anon,authenticated;
create function public.equip_lifequest_title(p_title text, p_expected_title text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; required integer;
begin
 if uid is null then raise exception 'Sign in first' using errcode='42501'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 required:=case p_title when 'steady_steps' then 5 when 'quiet_resolve' then 10 when 'own_rhythm' then 20 else null end;
 if p_title is not null and (required is null or actor.title_level_reached<required) then
  return jsonb_build_object('outcome','locked','equipped_title',actor.equipped_title,'title_level_reached',actor.title_level_reached);
 end if;
 if actor.equipped_title is not distinct from p_title then
  return jsonb_build_object('outcome','equipped','equipped_title',actor.equipped_title,'title_level_reached',actor.title_level_reached);
 end if;
 if actor.equipped_title is distinct from p_expected_title then
  return jsonb_build_object('outcome','changed','equipped_title',actor.equipped_title,'title_level_reached',actor.title_level_reached);
 end if;
 update public.user_state set equipped_title=p_title where user_id=uid returning * into actor;
 return jsonb_build_object('outcome','equipped','equipped_title',actor.equipped_title,'title_level_reached',actor.title_level_reached);
end;$$;
revoke all on function public.equip_lifequest_title(text,text) from public,anon,authenticated;
grant execute on function public.equip_lifequest_title(text,text) to authenticated;
