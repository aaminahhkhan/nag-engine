-- Self-reported late checkmarks are separate from the original game ledger.
-- They never mutate closed-day counts, task occurrences, promises or rewards.
-- A new correction takes a versioned review; exact retries return old receipts.
create table public.task_history_corrections(
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 occurrence_id uuid not null,
 task_id uuid not null,
 source_day date not null,
 review_day date not null,
 review_zone text not null,
 reviewed_title text not null,
 original_status text not null check(original_status in ('pending','done','skipped')),
 reported_status text not null check(reported_status in ('pending','done','skipped')),
 revision integer not null check(revision>0),
 created_at timestamptz not null,
 unique(user_id,occurrence_id,revision),
 check(source_day<review_day)
);
alter table public.task_history_corrections enable row level security;
create policy task_history_correction_read_own on public.task_history_corrections for select to authenticated using ((select auth.uid())=user_id);
revoke all on public.task_history_corrections from public,anon,authenticated,service_role;
grant select on public.task_history_corrections to authenticated;

create function public.correct_closed_task_history(expected_owner uuid,expected_zone text,expected_today date,
 expected_day date,source_id uuid,expected_title text,expected_original text,expected_revision integer,
 reported text,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();tz text;now_at timestamptz;today date;
 source public.task_occurrences%rowtype;task public.tasks%rowtype;
 previous public.task_history_corrections%rowtype;receipt public.task_history_corrections%rowtype;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if request_id is null or source_id is null or expected_revision is null or expected_revision<0
  or reported is null or reported not in ('pending','done','skipped') then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into receipt from public.task_history_corrections c where c.user_id=uid and c.id=request_id;
 if found then
  if receipt.occurrence_id is distinct from source_id or receipt.review_zone is distinct from expected_zone
   or receipt.review_day is distinct from expected_today or receipt.source_day is distinct from expected_day
   or receipt.reviewed_title is distinct from expected_title or receipt.original_status is distinct from expected_original
   or receipt.revision is distinct from expected_revision+1 or receipt.reported_status is distinct from reported
  then raise exception 'review_request_reused' using errcode='22023';end if;
  return jsonb_build_object('outcome','saved','receipt',to_jsonb(receipt));
 end if;
 now_at:=public._now();
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz)
 then return jsonb_build_object('outcome','calendar_changed');end if;
 today:=(now_at at time zone tz)::date;
 if today is distinct from expected_today or expected_day is null or expected_day not between today-7 and today-1
 then return jsonb_build_object('outcome','calendar_changed');end if;
 if not exists(select 1 from public.day_closures d where d.user_id=uid and d.date=expected_day)
 then return jsonb_build_object('outcome','day_unavailable');end if;
 select * into source from public.task_occurrences o where o.user_id=uid and o.id=source_id for update;
 if not found or source.occurrence_date is distinct from expected_day or source.status::text is distinct from expected_original
 then return jsonb_build_object('outcome','source_changed');end if;
 select * into task from public.tasks t where t.user_id=uid and t.id=source.task_id for share;
 if not found or task.title is distinct from expected_title then return jsonb_build_object('outcome','source_changed');end if;
 if exists(select 1 from public.task_carry_forward_receipts r where r.user_id=uid and r.source_occurrence_id=source_id)
 then return jsonb_build_object('outcome','already_carried');end if;
 select * into previous from public.task_history_corrections c where c.user_id=uid and c.occurrence_id=source_id order by revision desc limit 1;
 if coalesce(previous.revision,0)<>expected_revision or reported=coalesce(previous.reported_status,source.status::text)
 then return jsonb_build_object('outcome','source_changed');end if;
 insert into public.task_history_corrections(id,user_id,occurrence_id,task_id,source_day,review_day,review_zone,reviewed_title,original_status,reported_status,revision,created_at)
 values(request_id,uid,source_id,source.task_id,expected_day,today,tz,task.title,source.status::text,reported,expected_revision+1,now_at) returning * into receipt;
 return jsonb_build_object('outcome','saved','receipt',to_jsonb(receipt));
end;$$;
revoke all on function public.correct_closed_task_history(uuid,text,date,date,uuid,text,text,integer,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.correct_closed_task_history(uuid,text,date,date,uuid,text,text,integer,text,uuid) to authenticated;

create or replace function public.carry_forward_one_off_task(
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
 if exists(select 1 from (select c.reported_status from public.task_history_corrections c
  where c.user_id=uid and c.occurrence_id=source_id order by c.revision desc limit 1) latest
  where latest.reported_status<>'pending') then return jsonb_build_object('outcome','source_changed');end if;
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
   coalesce(closed and r.source_occurrence_id is null and t.id is not null,false) as can_correct,
   c.revision as correction_revision,c.reported_status as corrected_status,c.review_day as corrected_on,
   t.effort,t.important,t.duration_min,
   coalesce(closed and r.source_occurrence_id is null and coalesce(c.reported_status,o.status::text)='pending' and t.kind='one_off' and t.archived_at is null
    and o.status='pending' and o.xp_awarded=0 and o.coins_awarded=0 and o.completed_at is null
    and not exists(select 1 from public.task_occurrences other where other.user_id=uid and other.task_id=o.task_id and other.id<>o.id)
    and not exists(select 1 from public.day_closures d where d.user_id=uid and d.date=today),false) as can_carry
  from public.task_occurrences o
  left join public.tasks t on t.id=o.task_id and t.user_id=uid
  left join public.task_carry_forward_receipts r on r.source_occurrence_id=o.id and r.user_id=uid
  left join lateral (select h.revision,h.reported_status,h.review_day from public.task_history_corrections h
   where h.user_id=uid and h.occurrence_id=o.id order by h.revision desc limit 1) c on true
  where o.user_id=uid and o.occurrence_date=requested_day order by o.id limit 1001
 ) s;
 if jsonb_array_length(saved_rows)>1000 then raise exception 'recovery_too_many_records' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'profile_day',today,'profile_timezone',tz,'day',requested_day,'closed',closed,'rows',saved_rows);
end;$$;
revoke all on function public.recovery_day_snapshot(uuid,text,date) from public,anon,authenticated;
grant execute on function public.recovery_day_snapshot(uuid,text,date) to authenticated;
