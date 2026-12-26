-- A seventh gift keeps one page of X's post. No extra wallet or Trust reward.
alter table public.x_rewards add column gift_note_pages smallint not null default 0
 check (gift_note_pages between 0 and 5);
create or replace function lifequest_private.record_gift_photo_fragment()
returns trigger language plpgsql set search_path='' as $$
begin
 new.gift_photo_pieces:=old.gift_photo_pieces;
 new.gift_note_pages:=old.gift_note_pages;
 if new.last_gift_date>old.last_gift_date then
  if old.gift_day=4 and new.gift_day=5 then
   new.gift_photo_pieces:=least(3,old.gift_photo_pieces+1);
  elsif old.gift_day=6 and new.gift_day=7 then
   new.gift_note_pages:=least(5,old.gift_note_pages+1);
  end if;
 end if;
 return new;
end;$$;
create or replace function public.x_rewards_action(p_action text,p_item text,expected_owner uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb; pieces smallint; pages smallint;
begin
 if uid is null or uid is distinct from expected_owner then
  raise exception 'account_changed' using errcode='42501';
 end if;
 result:=public.x_rewards_action(p_action,p_item);
 select gift_photo_pieces,gift_note_pages into pieces,pages from public.x_rewards where user_id=uid;
 return result||pg_catalog.jsonb_build_object('owner_id',uid,'gift_photo_pieces',coalesce(pieces,0),'gift_note_pages',coalesce(pages,0));
end;$$;
