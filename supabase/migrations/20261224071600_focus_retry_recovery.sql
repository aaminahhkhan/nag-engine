-- Inspect saved sessions when the device's technical retry pointer cannot be
-- decoded. This read does not expire, claim, start or cancel any session.
create function public.reviewed_focus_reward_recovery(expected_owner uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();active_row jsonb;latest_row jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select to_jsonb(s) into active_row from (
  select id,duration_minutes,starts_at,confirmed_at,closed_at,status,xp_awarded,coins_awarded
  from public.focus_reward_sessions where user_id=uid and status='active'
 ) s;
 select to_jsonb(s) into latest_row from (
  select id,duration_minutes,starts_at,confirmed_at,closed_at,status,xp_awarded,coins_awarded
  from public.focus_reward_sessions where user_id=uid order by starts_at desc,id desc limit 1
 ) s;
 return jsonb_build_object('owner_id',uid,'active',active_row,'latest',latest_row);
end;$$;
revoke all on function public.reviewed_focus_reward_recovery(uuid) from public,anon,authenticated,service_role;
grant execute on function public.reviewed_focus_reward_recovery(uuid) to authenticated;
