-- Serialize ledger inserts with wallet operations which already lock user_state.
-- Without this lock, a task/prayer transaction can sum its ledger before an
-- uncommitted gift or purchase and then overwrite the newer wallet total.
create function public._lock_reward_state_for_ledger_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  perform 1
  from public.user_state
  where user_id = new.user_id
  for update;

  return new;
end;
$function$;

revoke all on function public._lock_reward_state_for_ledger_insert()
from public, anon, authenticated, service_role;

create trigger lock_reward_state_before_xp_ledger_insert
before insert on public.xp_ledger
for each row execute function public._lock_reward_state_for_ledger_insert();

create trigger lock_reward_state_before_coin_ledger_insert
before insert on public.coin_ledger
for each row execute function public._lock_reward_state_for_ledger_insert();
