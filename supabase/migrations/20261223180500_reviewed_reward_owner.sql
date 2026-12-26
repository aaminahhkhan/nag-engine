-- New client calls bind the displayed account to the actual auth identity.
-- Keep the legacy two-argument API for older clients during rollout; all
-- ownership, wallet locking and idempotent reward logic stay in the base.
create function public.x_rewards_action(p_action text,p_item text,expected_owner uuid)
returns jsonb
language plpgsql security invoker set search_path=''
as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then
  raise exception 'account_changed' using errcode='42501';
 end if;
 result:=public.x_rewards_action(p_action,p_item);
 return result||pg_catalog.jsonb_build_object('owner_id',uid);
end;
$$;
revoke all on function public.x_rewards_action(text,text,uuid) from public,anon,authenticated;
grant execute on function public.x_rewards_action(text,text,uuid) to authenticated;
