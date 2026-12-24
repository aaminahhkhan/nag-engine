-- Explicit opt-in personal export of actual earning history, not technical
-- claim receipts, inferred work, or an export of another account.
create function public.reviewed_focus_reward_archive(expected_owner uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); items jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(s) order by starts_at desc,id desc),'[]'::jsonb) into items
 from (select id,duration_minutes,starts_at,confirmed_at,closed_at,status,xp_awarded,coins_awarded
       from public.focus_reward_sessions where user_id=uid order by starts_at desc,id desc limit 5001) s;
 if jsonb_array_length(items)>5000 then raise exception 'focus_archive_too_large' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'rows',items);
end;$$;
revoke all on function public.reviewed_focus_reward_archive(uuid) from public,anon,authenticated,service_role;
grant execute on function public.reviewed_focus_reward_archive(uuid) to authenticated;
