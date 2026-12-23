-- Carry forward a named, unfinished one-off from a closed day. Preserve the
-- source occurrence's historical status/time/rewards and closed day exactly.
-- A separate successor task avoids violating the one-off single-occurrence
-- invariant used by the reviewed timezone operation. Retire the predecessor
-- without the normal delete_task operation (which removes pending history).
-- The durable receipt is user-readable, never writable by clients, and
-- survives ordinary task/occurrence cleanup; account deletion cascades it.
create table public.task_carry_forward_receipts (
 user_id uuid not null references auth.users(id) on delete cascade,
 source_task_id uuid not null,
 source_occurrence_id uuid not null,
 successor_task_id uuid not null,
 successor_occurrence_id uuid not null,
 source_day date not null,
 target_day date not null,
 review_zone text not null,
 reviewed_title text not null,
 reviewed_effort smallint not null check(reviewed_effort between 1 and 5),
 reviewed_important boolean not null,
 reviewed_duration integer,
 created_at timestamptz not null default now(),
 primary key(user_id,source_occurrence_id),
 unique(user_id,source_task_id),
 unique(user_id,successor_task_id),
 unique(user_id,successor_occurrence_id),
 check(source_task_id<>successor_task_id and source_occurrence_id<>successor_occurrence_id and source_day<target_day)
);
alter table public.task_carry_forward_receipts enable row level security;
create policy carry_forward_select_own on public.task_carry_forward_receipts
 for select to authenticated using ((select auth.uid())=user_id);
revoke all on public.task_carry_forward_receipts from public,anon,authenticated,service_role;
grant select on public.task_carry_forward_receipts to authenticated;

-- Retrying a previously committed canonical completion is still allowed and
-- returns its immutable receipt. A new completion of a retired source is not
-- allowed, even from a stale client or within the historical edit window.
create or replace function public.complete_occurrence(p_occurrence_id uuid,p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 perform lifequest_private.lock_calendar(uid);
 if exists(select 1 from public.task_carry_forward_receipts
  where user_id=uid and source_occurrence_id=p_occurrence_id)
  and not exists(select 1 from public.occurrence_action_results
   where user_id=uid and client_event_id=p_client_event_id and occurrence_id=p_occurrence_id and action='complete')
 then raise exception 'This older task was already brought forward; complete its successor instead.' using errcode='55000';end if;
 return lifequest_private._calendar_base_complete_occurrence(p_occurrence_id,p_client_event_id);
end;$$;
revoke all on function public.complete_occurrence(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.complete_occurrence(uuid,uuid) to authenticated;

-- An old client must not remove the historical pending occurrence when it
-- tries to delete the already-retired predecessor. Account deletion still
-- cascades the account's complete history.
create or replace function public.delete_task(p_task_id uuid,p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 perform lifequest_private.lock_calendar(uid);
 if exists(select 1 from public.task_carry_forward_receipts where user_id=uid and source_task_id=p_task_id)
 then raise exception 'This older task was already brought forward; its original history is preserved.' using errcode='55000';end if;
 return lifequest_private._calendar_base_delete_task(p_task_id,p_client_event_id);
end;$$;
revoke all on function public.delete_task(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_task(uuid,uuid) to authenticated,service_role;

create function public.carry_forward_one_off_task(
 expected_owner uuid, expected_zone text, expected_today date,
 source_id uuid, expected_day date, expected_title text, expected_effort smallint,
 expected_important boolean, expected_duration integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 tz text;
 now_at timestamptz;
 today date;
 source_row public.task_occurrences%rowtype;
 source_task public.tasks%rowtype;
 receipt public.task_carry_forward_receipts%rowtype;
 next_task uuid;
 next_occurrence uuid;
begin
 if uid is null then raise exception 'authentication_required' using errcode='42501';end if;
 if uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if source_id is null then raise exception 'Choose the original task' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 -- Exact immutable retry, even after a day change or later successor edit.
 select * into receipt from public.task_carry_forward_receipts r where r.user_id=uid and r.source_occurrence_id=source_id;
 if found then
  if receipt.review_zone is distinct from expected_zone or receipt.target_day is distinct from expected_today
   or receipt.source_day is distinct from expected_day or receipt.reviewed_title is distinct from expected_title
   or receipt.reviewed_effort is distinct from expected_effort or receipt.reviewed_important is distinct from expected_important
   or receipt.reviewed_duration is distinct from expected_duration
  then return jsonb_build_object('outcome','already_carried');end if;
  return jsonb_build_object('outcome','carried','owner_id',uid,'source_occurrence_id',source_id,
   'successor_task_id',receipt.successor_task_id,'successor_occurrence_id',receipt.successor_occurrence_id,'target_day',receipt.target_day);
 end if;
 perform public._assert_not_in_cooldown(uid);
 now_at:=public._now();
 select p.timezone into tz from public.profiles p where p.user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz)
 then return jsonb_build_object('outcome','calendar_changed');end if;
 today:=(now_at at time zone tz)::date;
 if today is distinct from expected_today or expected_day is null or expected_day not between today-7 and today-1
 then return jsonb_build_object('outcome','calendar_changed');end if;
 if not exists(select 1 from public.day_closures d where d.user_id=uid and d.date=expected_day)
  or exists(select 1 from public.day_closures d where d.user_id=uid and d.date=today)
 then return jsonb_build_object('outcome','day_unavailable');end if;
 select * into source_row from public.task_occurrences o where o.user_id=uid and o.id=source_id for update;
 if not found or source_row.occurrence_date is distinct from expected_day or source_row.status<>'pending'
  or source_row.xp_awarded<>0 or source_row.coins_awarded<>0 or source_row.completed_at is not null
 then return jsonb_build_object('outcome','source_changed');end if;
 select * into source_task from public.tasks t where t.id=source_row.task_id and t.user_id=uid for update;
 if not found or source_task.kind<>'one_off' or source_task.archived_at is not null
 then return jsonb_build_object('outcome','source_changed');end if;
 if source_task.title is distinct from expected_title or source_task.effort is distinct from expected_effort
  or source_task.important is distinct from expected_important or source_task.duration_min is distinct from expected_duration
 then return jsonb_build_object('outcome','source_changed');end if;
 if exists(select 1 from public.task_occurrences o where o.user_id=uid and o.task_id=source_task.id and o.id<>source_id)
  or exists(select 1 from public.task_carry_forward_receipts r where r.user_id=uid and r.source_task_id=source_task.id)
 then return jsonb_build_object('outcome','source_changed');end if;
 if exists(select 1 from public.task_locks l where l.user_id=uid and l.task_id=source_task.id and l.locked_until>now_at)
 then return jsonb_build_object('outcome','locked');end if;
 -- Do not perform a duplicate reward or historical completion. The normal
 -- canonical creation code creates a pending date-only successor, no alarm
 -- or reward. Everything below commits atomically under the calendar lock.
 select c.task_id,c.occurrence_id into next_task,next_occurrence
 from lifequest_private._calendar_base_create_task(source_task.title,'one_off',source_task.effort,source_task.important,null,source_task.duration_min,null,today) c;
 if next_task is null or next_occurrence is null then raise exception 'Could not create successor' using errcode='50000';end if;
 update public.tasks set archived_at=now_at where id=source_task.id and user_id=uid;
 insert into public.task_carry_forward_receipts(user_id,source_task_id,source_occurrence_id,successor_task_id,successor_occurrence_id,
  source_day,target_day,review_zone,reviewed_title,reviewed_effort,reviewed_important,reviewed_duration)
 values(uid,source_task.id,source_id,next_task,next_occurrence,expected_day,today,tz,source_task.title,source_task.effort,source_task.important,source_task.duration_min);
 return jsonb_build_object('outcome','carried','owner_id',uid,'source_occurrence_id',source_id,
  'successor_task_id',next_task,'successor_occurrence_id',next_occurrence,'target_day',today);
end;$$;
revoke all on function public.carry_forward_one_off_task(uuid,text,date,uuid,date,text,smallint,boolean,integer) from public,anon,authenticated,service_role;
grant execute on function public.carry_forward_one_off_task(uuid,text,date,uuid,date,text,smallint,boolean,integer) to authenticated;

-- Keep the existing owner/RLS-bound read. Eligibility is a hint only; the
-- mutation repeats every check under the lock. Historical status stays pending.
create or replace function public.recovery_day_snapshot(expected_owner uuid,expected_zone text,requested_day date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;now_at timestamptz;saved_rows jsonb;closed boolean;
begin
 if uid is null then raise exception 'authentication_required' using errcode='42501';end if;
 if uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
  raise exception 'calendar_changed' using errcode='22023';
 end if;
 now_at:=public._now();today:=(now_at at time zone tz)::date;
 if requested_day is null or requested_day not between today-7 and today-1 then raise exception 'day_outside_recovery' using errcode='22023';end if;
 select exists(select 1 from public.day_closures c where c.user_id=uid and c.date=requested_day) into closed;
 select coalesce(jsonb_agg(to_jsonb(s) order by s.id),'[]'::jsonb) into saved_rows from (
  select o.id,o.task_id,o.status::text as status,t.title,t.kind::text as kind,
   (t.id is null or t.archived_at is not null) as unavailable,
   r.target_day as carried_on,
   t.effort,t.important,t.duration_min,
   coalesce(closed and r.source_occurrence_id is null and t.kind='one_off' and t.archived_at is null
    and o.status='pending' and o.xp_awarded=0 and o.coins_awarded=0 and o.completed_at is null
    and not exists(select 1 from public.task_occurrences other where other.user_id=uid and other.task_id=o.task_id and other.id<>o.id)
    and not exists(select 1 from public.day_closures d where d.user_id=uid and d.date=today),false) as can_carry
  from public.task_occurrences o
  left join public.tasks t on t.id=o.task_id and t.user_id=uid
  left join public.task_carry_forward_receipts r on r.source_occurrence_id=o.id and r.user_id=uid
  where o.user_id=uid and o.occurrence_date=requested_day order by o.id limit 1001
 ) s;
 if jsonb_array_length(saved_rows)>1000 then raise exception 'recovery_too_many_records' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'profile_day',today,'profile_timezone',tz,'day',requested_day,'closed',closed,'rows',saved_rows);
end;$$;
revoke all on function public.recovery_day_snapshot(uuid,text,date) from public,anon,authenticated;
grant execute on function public.recovery_day_snapshot(uuid,text,date) to authenticated;
