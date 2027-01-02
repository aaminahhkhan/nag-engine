-- An explicit, bounded, read-only view of the owner's actual saved earning
-- sessions. Do not expire, confirm, claim, infer work, or update the ledger
-- merely because someone looks at their prior sessions.
create function public.reviewed_focus_reward_history(expected_owner uuid,p_limit integer default 20)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); items jsonb; more boolean;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_limit is null or p_limit not between 1 and 20 then raise exception 'Invalid history limit' using errcode='22023';end if;
 with recent as materialized (
  select id,duration_minutes,starts_at,confirmed_at,closed_at,status,xp_awarded,coins_awarded
  from public.focus_reward_sessions where user_id=uid order by starts_at desc,id desc limit p_limit+1
 ), selected as (
  select * from recent order by starts_at desc,id desc limit p_limit
 )
 select coalesce(jsonb_agg(to_jsonb(selected) order by starts_at desc,id desc),'[]'::jsonb),
   (select count(*)>p_limit from recent) into items,more from selected;
 return jsonb_build_object('owner_id',uid,'rows',items,'has_more',more);
end;$$;
revoke all on function public.reviewed_focus_reward_history(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.reviewed_focus_reward_history(uuid,integer) to authenticated;
create index focus_reward_owner_history on public.focus_reward_sessions(user_id,starts_at desc,id desc);
