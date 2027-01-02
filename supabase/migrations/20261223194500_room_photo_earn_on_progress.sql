-- Record a real canonical milestone when reached, not only when the user
-- happens to open the room before a later Trust/level change.
create function lifequest_private.room_photo_earned(existing text[],current_level integer,current_trust integer)
returns text[] language sql immutable set search_path='' as $$
 select existing
  || case when current_level>=5 and current_trust>=25 and not ('nap'=any(existing)) then array['nap']::text[] else '{}'::text[] end
  || case when current_level>=15 and current_trust>=50 and not ('mic'=any(existing)) then array['mic']::text[] else '{}'::text[] end
  || case when current_level>=20 and current_trust>=75 and not ('caught'=any(existing)) then array['caught']::text[] else '{}'::text[] end;
$$;
revoke all on function lifequest_private.room_photo_earned(text[],integer,integer) from public,anon,authenticated;
create function lifequest_private.preserve_earned_room_photos() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.earned_room_photos:=lifequest_private.room_photo_earned(new.earned_room_photos,new.level,new.trust);
 return new;
end;$$;
revoke all on function lifequest_private.preserve_earned_room_photos() from public,anon,authenticated;
create trigger preserve_earned_room_photos before insert or update of level,trust on public.user_state
 for each row execute function lifequest_private.preserve_earned_room_photos();
-- On a future reviewed migration, credit only accounts whose canonical
-- current state independently satisfies a gate; no local claims are imported.
update public.user_state set earned_room_photos=lifequest_private.room_photo_earned(earned_room_photos,level,trust)
 where earned_room_photos is distinct from lifequest_private.room_photo_earned(earned_room_photos,level,trust);
create or replace function public.x_room_photo_progress(p_view text,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; earned text[]; viewed text[]; outcome text:='view'; first_view boolean:=false;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_view is not null and p_view not in ('nap','mic','caught') then raise exception 'unknown_photo' using errcode='22023';end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first';end if;
 earned:=lifequest_private.room_photo_earned(actor.earned_room_photos,actor.level,actor.trust);viewed:=actor.viewed_room_photos;
 if p_view is not null then
  if not (p_view=any(earned)) then outcome:='locked';
  else outcome:='viewed';first_view:=not(p_view=any(viewed));if first_view then viewed:=array_append(viewed,p_view);end if;end if;
 end if;
 if earned is distinct from actor.earned_room_photos or viewed is distinct from actor.viewed_room_photos then
  update public.user_state set earned_room_photos=earned,viewed_room_photos=viewed where user_id=uid;
 end if;
 return pg_catalog.jsonb_build_object('owner_id',uid,'outcome',outcome,'first_view',first_view,'earned',earned,'viewed',viewed);
end;$$;
revoke all on function public.x_room_photo_progress(text,uuid) from public,anon,authenticated;
grant execute on function public.x_room_photo_progress(text,uuid) to authenticated;
