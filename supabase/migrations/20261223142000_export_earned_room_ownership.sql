-- Account archives may read their own saved room ownership. All mutations
-- remain restricted to the canonical x_rewards_action RPC.
create policy x_rewards_read_own_archive on public.x_rewards for select to authenticated
 using (user_id=(select auth.uid()));
grant select on public.x_rewards to authenticated;
