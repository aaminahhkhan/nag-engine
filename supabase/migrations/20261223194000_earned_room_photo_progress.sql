-- Original in-world photo IDs only; no personal image, note, file or content
-- upload. Current canonical level and trust determine new account unlocks.
alter table public.user_state add column earned_room_photos text[] not null default '{}'::text[];
alter table public.user_state add column viewed_room_photos text[] not null default '{}'::text[];
alter table public.user_state add constraint room_photo_progress_valid check (
 earned_room_photos <@ array['nap','mic','caught']::text[] and viewed_room_photos <@ earned_room_photos and
 cardinality(earned_room_photos)<=3 and cardinality(viewed_room_photos)<=3 and
 array_position(earned_room_photos,null) is null and array_position(viewed_room_photos,null) is null);
create function public.x_room_photo_progress(p_view text,expected_owner uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); actor public.user_state%rowtype; earned text[]; viewed text[]; outcome text:='view'; first_view boolean:=false;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 if p_view is not null and p_view not in ('nap','mic','caught') then raise exception 'unknown_photo' using errcode='22023'; end if;
 select * into actor from public.user_state where user_id=uid for update;
 if not found then raise exception 'Finish onboarding first'; end if;
 earned:=actor.earned_room_photos;viewed:=actor.viewed_room_photos;
 if actor.level>=5 and actor.trust>=25 and not ('nap'=any(earned)) then earned:=array_append(earned,'nap');end if;
 if actor.level>=15 and actor.trust>=50 and not ('mic'=any(earned)) then earned:=array_append(earned,'mic');end if;
 if actor.level>=20 and actor.trust>=75 and not ('caught'=any(earned)) then earned:=array_append(earned,'caught');end if;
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
