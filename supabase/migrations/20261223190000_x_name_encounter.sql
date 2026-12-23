-- No real name or gate is specified yet. Only a future reviewed content
-- configuration can activate the encounter. Nothing is seeded here.
create table lifequest_private.x_name_content (
 singleton boolean primary key default true check(singleton),
 real_name text not null check(char_length(btrim(real_name)) between 1 and 48 and real_name=btrim(real_name) and real_name !~ '[[:cntrl:]]'),
 minimum_level integer not null check(minimum_level>0),
 minimum_trust integer not null check(minimum_trust between 1 and 100)
);
alter table lifequest_private.x_name_content enable row level security;
revoke all on lifequest_private.x_name_content from public,anon,authenticated;
alter table public.user_state add column revealed_x_name text;
alter table public.user_state add column x_name_reply text;
alter table public.user_state add constraint x_name_reveal_valid check (
 (revealed_x_name is null and x_name_reply is null) or
 (revealed_x_name is not null and x_name_reply in ('fine_without','please_tell') and x_name_reply is not null));
create function lifequest_private.x_name_encounter(p_choice text,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; content lifequest_private.x_name_content%rowtype; result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 if p_choice is not null and p_choice not in ('fine_without','please_tell') then raise exception 'invalid_choice' using errcode='22023'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 if actor.revealed_x_name is not null then
  return pg_catalog.jsonb_build_object('owner_id',uid,'status','revealed','name',actor.revealed_x_name,'choice',actor.x_name_reply);
 end if;
 select * into content from lifequest_private.x_name_content where singleton;
 if not found then return pg_catalog.jsonb_build_object('owner_id',uid,'status','unconfigured'); end if;
 result:=pg_catalog.jsonb_build_object('owner_id',uid,'minimum_level',content.minimum_level,'minimum_trust',content.minimum_trust);
 if actor.level<content.minimum_level or actor.trust<content.minimum_trust then return result||pg_catalog.jsonb_build_object('status','locked'); end if;
 if p_choice is null then return result||pg_catalog.jsonb_build_object('status','ready'); end if;
 update public.user_state set revealed_x_name=content.real_name,x_name_reply=p_choice where user_id=uid returning * into actor;
 return pg_catalog.jsonb_build_object('owner_id',uid,'status','revealed','name',actor.revealed_x_name,'choice',actor.x_name_reply);
end;$$;
revoke all on function lifequest_private.x_name_encounter(text,uuid) from public,anon,authenticated;
grant execute on function lifequest_private.x_name_encounter(text,uuid) to authenticated;
create function public.x_name_encounter(p_choice text,expected_owner uuid)
returns jsonb language sql security invoker set search_path='' as $$ select lifequest_private.x_name_encounter(p_choice,expected_owner); $$;
revoke all on function public.x_name_encounter(text,uuid) from public,anon,authenticated;
grant execute on function public.x_name_encounter(text,uuid) to authenticated;
