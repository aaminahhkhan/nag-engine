-- Collect one original illustrated photo fragment on the actual fifth gift.
-- Existing Coins, calendar, reward receipts and earlier history are unchanged.
alter table public.x_rewards add column gift_photo_pieces smallint not null default 0
 check (gift_photo_pieces between 0 and 3);
create function lifequest_private.record_gift_photo_fragment()
returns trigger language plpgsql set search_path='' as $$
begin
 -- The canonical reward operation locks user_state before changing x_rewards.
 -- Non-gift upserts keep the old gift date; retries cannot create a new piece.
 new.gift_photo_pieces:=old.gift_photo_pieces;
 if old.gift_day=4 and new.gift_day=5 and new.last_gift_date>old.last_gift_date then
  new.gift_photo_pieces:=least(3,old.gift_photo_pieces+1);
 end if;
 return new;
end;$$;
revoke all on function lifequest_private.record_gift_photo_fragment() from public,anon,authenticated,service_role;
create trigger earn_fifth_gift_photo_piece before update of gift_day,last_gift_date on public.x_rewards
 for each row execute function lifequest_private.record_gift_photo_fragment();

-- The legacy reward function still records fragments through the trigger. The
-- owner-bound API exposes only the currently authenticated user's progress.
create or replace function public.x_rewards_action(p_action text,p_item text,expected_owner uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb; pieces smallint;
begin
 if uid is null or uid is distinct from expected_owner then
  raise exception 'account_changed' using errcode='42501';
 end if;
 result:=public.x_rewards_action(p_action,p_item);
 select gift_photo_pieces into pieces from public.x_rewards where user_id=uid;
 return result||pg_catalog.jsonb_build_object('owner_id',uid,'gift_photo_pieces',coalesce(pieces,0));
end;$$;
revoke all on function public.x_rewards_action(text,text,uuid) from public,anon,authenticated;
grant execute on function public.x_rewards_action(text,text,uuid) to authenticated;
