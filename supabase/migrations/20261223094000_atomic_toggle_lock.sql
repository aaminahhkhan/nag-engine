-- A flip lock and its canonical ledger reversal either both commit or neither
-- does. A request is tied to the confirmed action that triggered it.
create table public.toggle_lock_receipts(
  user_id uuid not null references auth.users(id) on delete cascade,
  trigger_event_id uuid not null,
  occurrence_id uuid not null,
  revert_event_id uuid not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(user_id,trigger_event_id)
);
alter table public.toggle_lock_receipts enable row level security;
revoke all on public.toggle_lock_receipts from public,anon,authenticated;
grant all on public.toggle_lock_receipts to service_role;

create function public.apply_owned_toggle_lock(
  p_expected_owner uuid,p_trigger_event_id uuid,p_occurrence_id uuid,p_revert_event_id uuid
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  v_now timestamptz:=public._now();
  prior public.toggle_lock_receipts%rowtype;
  v_action text;
  v_task uuid;
  v_status text;
  v_completed_at timestamptz;
  trigger_at timestamptz;
  latest_id uuid;
  flips int;
  enabled boolean;
  locked jsonb;
  result jsonb;
  reverted boolean:=false;
begin
  if uid is null or uid is distinct from p_expected_owner then
    raise exception 'Account does not own this lock request' using errcode='28000';
  end if;
  if p_trigger_event_id is null or p_occurrence_id is null or p_revert_event_id is null or p_trigger_event_id=p_revert_event_id then
    raise exception 'Invalid toggle lock request' using errcode='22023';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||':toggle-lock:'||p_trigger_event_id::text,0));
  select * into prior from public.toggle_lock_receipts where user_id=uid and trigger_event_id=p_trigger_event_id;
  if found then
    if prior.occurrence_id<>p_occurrence_id or prior.revert_event_id<>p_revert_event_id then
      raise exception 'Lock request was already used for another action' using errcode='22023';
    end if;
    return prior.result;
  end if;
  -- Reserve the reversal ID in the canonical action namespace before taking
  -- the occurrence row lock. A pre-existing ID must never masquerade as undo.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(uid::text||':'||p_revert_event_id::text,0));
  if exists(select 1 from public.occurrence_action_results where user_id=uid and client_event_id=p_revert_event_id)
    or exists(select 1 from public.events where user_id=uid and client_event_id=p_revert_event_id) then
    raise exception 'Reversal event id already used' using errcode='23505';
  end if;
  -- Lock the exact occurrence before inspecting the trigger or applying the
  -- canonical undo. Concurrent normal task toggles also lock this row.
  select task_id,status,completed_at into v_task,v_status,v_completed_at
  from public.task_occurrences where user_id=uid and id=p_occurrence_id for update;
  if not found then raise exception 'Occurrence not owned by caller' using errcode='P0002';end if;
  select action into v_action from public.occurrence_action_results
  where user_id=uid and client_event_id=p_trigger_event_id and occurrence_id=p_occurrence_id;
  if not found then raise exception 'Confirmed trigger action not found' using errcode='P0002';end if;
  select occurred_at into trigger_at from public.events
  where user_id=uid and client_event_id=p_trigger_event_id
    and type in ('task_completed','task_uncompleted');
  if not found then raise exception 'Confirmed trigger event not found' using errcode='P0002';end if;
  select e.client_event_id into latest_id from public.events e
    join public.occurrence_action_results a on a.user_id=e.user_id
      and a.client_event_id=e.client_event_id and a.occurrence_id=p_occurrence_id
      and ((a.action='complete' and e.type='task_completed') or (a.action='uncomplete' and e.type='task_uncompleted'))
    where e.user_id=uid and e.payload->>'occurrence_id'=p_occurrence_id::text
    order by e.occurred_at desc,e.received_at desc,e.id desc limit 1;
  select count(*)::int into flips from public.events e
    join public.occurrence_action_results a on a.user_id=e.user_id
      and a.client_event_id=e.client_event_id and a.occurrence_id=p_occurrence_id
      and ((a.action='complete' and e.type='task_completed') or (a.action='uncomplete' and e.type='task_uncompleted'))
    where e.user_id=uid and e.payload->>'occurrence_id'=p_occurrence_id::text
      and coalesce(e.payload->>'reason','')<>'flip_lock_revert'
      and e.occurred_at between trigger_at-interval '60 seconds' and trigger_at;
  select nags_enabled into enabled from public.profiles where user_id=uid;
  if trigger_at>v_now or trigger_at<v_now-interval '90 seconds' then
    result:=jsonb_build_object('outcome','expired','trigger_event_id',p_trigger_event_id,'task_id',v_task);
  elsif latest_id is distinct from p_trigger_event_id or
    (v_action='complete' and (v_status<>'done' or v_completed_at is distinct from trigger_at))
    or (v_action='uncomplete' and v_status<>'pending') or flips<3 or (not coalesce(enabled,false) and flips<6) then
    result:=jsonb_build_object('outcome','changed','trigger_event_id',p_trigger_event_id,'task_id',v_task);
  elsif exists(select 1 from public.task_locks where user_id=uid and task_id=v_task and locked_until>v_now) then
    select jsonb_build_object('outcome','locked','trigger_event_id',p_trigger_event_id,'task_id',v_task,
      'locked_until',locked_until,'reverted',false) into result from public.task_locks where user_id=uid and task_id=v_task;
  else
    if v_status='done' then
      perform public.uncomplete_occurrence(p_occurrence_id,p_revert_event_id);
      update public.events set payload=payload||jsonb_build_object('reason','flip_lock_revert','task_id',v_task)
        where user_id=uid and client_event_id=p_revert_event_id;
      reverted:=true;
    end if;
    locked:=public.apply_task_lock(v_task,120,'toggle_loop');
    result:=jsonb_build_object('outcome','locked','trigger_event_id',p_trigger_event_id,'task_id',v_task,
      'locked_until',locked->>'locked_until','reverted',reverted);
  end if;
  insert into public.toggle_lock_receipts(user_id,trigger_event_id,occurrence_id,revert_event_id,result)
    values(uid,p_trigger_event_id,p_occurrence_id,p_revert_event_id,result);
  return result;
end;
$$;
revoke all on function public.apply_owned_toggle_lock(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.apply_owned_toggle_lock(uuid,uuid,uuid,uuid) to authenticated;
