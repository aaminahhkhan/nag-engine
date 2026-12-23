-- Immutable v2 receipts survive ordinary canonical task edits/deletion and
-- prevent a changed offline draft from reusing an accepted request.
create table lifequest_private.guest_import_review_receipts(
  user_id uuid not null references auth.users(id) on delete cascade,
  import_id uuid not null,
  request_payload jsonb not null,
  task_id uuid not null,
  occurrence_id uuid,
  created_at timestamptz not null default now(),
  primary key(user_id,import_id)
);
alter table lifequest_private.guest_import_review_receipts enable row level security;
revoke all on lifequest_private.guest_import_review_receipts from public,anon,authenticated,service_role;

create function public.import_guest_plan_v2(
  p_expected_owner uuid,p_expected_timezone text,p_expected_day date,p_import_id uuid,p_title text,p_kind text,p_effort smallint,
  p_important boolean,p_schedule_time time,p_duration_min integer,p_recurrence jsonb,p_occurrence_date date
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); v_request jsonb; v_old lifequest_private.guest_import_review_receipts%rowtype; v_task uuid; v_occurrence uuid;
begin
  if uid is null or uid is distinct from p_expected_owner then raise exception 'account_changed' using errcode='42501';end if;
  if p_import_id is null then raise exception 'review_required' using errcode='22023';end if;
  perform lifequest_private.lock_calendar(uid);
  v_request:=pg_catalog.jsonb_build_object('title',p_title,'kind',p_kind,'effort',p_effort,'important',p_important,
    'schedule_time',case when p_schedule_time is null then null else p_schedule_time::text end,
    'duration_min',p_duration_min,'recurrence',p_recurrence,'occurrence_date',p_occurrence_date);
  select * into v_old from lifequest_private.guest_import_review_receipts r where r.user_id=uid and r.import_id=p_import_id;
  if found then
    if v_old.request_payload is distinct from v_request then raise exception 'review_changed' using errcode='22023';end if;
    return pg_catalog.jsonb_build_object('owner_id',uid,'import_id',p_import_id,'task_id',v_old.task_id,'occurrence_id',v_old.occurrence_id,'request',v_old.request_payload,'imported',false);
  end if;
  -- Never assume an old id-only receipt proves an exact draft, nor create a
  -- duplicate. The client keeps the local task for explicit reconciliation.
  if exists(select 1 from public.guest_task_import_receipts r where r.user_id=uid and r.import_id=p_import_id) then
    raise exception 'legacy_receipt_requires_review' using errcode='22023';
  end if;
  perform lifequest_private.assert_reviewed_calendar(uid,p_expected_timezone,p_expected_day);
  if p_occurrence_date is null or not isfinite(p_occurrence_date) or p_occurrence_date<p_expected_day then raise exception 'review_date_required' using errcode='22023';end if;
  select c.task_id,c.occurrence_id into v_task,v_occurrence
  from lifequest_private._calendar_base_import_guest_task(p_import_id,p_title,p_kind,p_effort,p_important,p_schedule_time,p_duration_min,p_recurrence,p_occurrence_date)c;
  if v_task is null then raise exception 'unconfirmed_import' using errcode='22023';end if;
  -- No routine occurrence is materialized on create. Preserve the reviewed
  -- start anchor (including a future start) before making the task visible.
  if p_kind='routine' then update public.tasks set routine_start_date=p_occurrence_date where id=v_task and user_id=uid;end if;
  insert into lifequest_private.guest_import_review_receipts(user_id,import_id,request_payload,task_id,occurrence_id)
  values(uid,p_import_id,v_request,v_task,v_occurrence);
  return pg_catalog.jsonb_build_object('owner_id',uid,'import_id',p_import_id,'task_id',v_task,'occurrence_id',v_occurrence,'request',v_request,'imported',true);
end;$$;
revoke all on function public.import_guest_plan_v2(uuid,text,date,uuid,text,text,smallint,boolean,time,integer,jsonb,date) from public,anon,authenticated,service_role;
grant execute on function public.import_guest_plan_v2(uuid,text,date,uuid,text,text,smallint,boolean,time,integer,jsonb,date) to authenticated;

-- Resolve an uncertain response without guessing or writing a second task.
create function public.check_guest_plan_import_v2(p_expected_owner uuid,p_import_id uuid,p_request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); saved lifequest_private.guest_import_review_receipts%rowtype;
begin
  if uid is null or uid is distinct from p_expected_owner then raise exception 'account_changed' using errcode='42501';end if;
  if p_import_id is null or pg_catalog.jsonb_typeof(p_request) is distinct from 'object' then raise exception 'review_required' using errcode='22023';end if;
  perform lifequest_private.lock_calendar(uid);
  select * into saved from lifequest_private.guest_import_review_receipts r where r.user_id=uid and r.import_id=p_import_id;
  if found then
    if saved.request_payload is distinct from p_request then return pg_catalog.jsonb_build_object('owner_id',uid,'import_id',p_import_id,'status','changed');end if;
    return pg_catalog.jsonb_build_object('owner_id',uid,'import_id',p_import_id,'status','confirmed','task_id',saved.task_id,'occurrence_id',saved.occurrence_id,'request',saved.request_payload,'imported',false);
  end if;
  if exists(select 1 from public.guest_task_import_receipts r where r.user_id=uid and r.import_id=p_import_id) then
    return pg_catalog.jsonb_build_object('owner_id',uid,'import_id',p_import_id,'status','legacy');
  end if;
  return pg_catalog.jsonb_build_object('owner_id',uid,'import_id',p_import_id,'status','not_found');
end;$$;
revoke all on function public.check_guest_plan_import_v2(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.check_guest_plan_import_v2(uuid,uuid,jsonb) to authenticated;

-- An older client cannot resurrect a task after a v2 import and deletion.
create or replace function public.import_reviewed_guest_task(
 p_expected_timezone text,p_expected_day date,p_import_id uuid,p_title text,p_kind text,p_effort smallint,
 p_important boolean,p_schedule_time time,p_duration_min integer,p_recurrence jsonb,p_occurrence_date date
) returns table(task_id uuid,occurrence_id uuid,imported boolean) language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  if exists(select 1 from lifequest_private.guest_import_review_receipts r where r.user_id=auth.uid() and r.import_id=p_import_id) then
    raise exception 'exact_receipt_requires_current_client' using errcode='22023';
  end if;
  -- A confirmed old import receipt remains recoverable even after travel.
  if exists(select 1 from public.guest_task_import_receipts where user_id=auth.uid() and import_id=p_import_id) then
    return query select * from lifequest_private._calendar_base_import_guest_task(p_import_id,p_title,p_kind,p_effort,p_important,p_schedule_time,p_duration_min,p_recurrence,p_occurrence_date);
    return;
  end if;
  perform lifequest_private.assert_reviewed_calendar(auth.uid(),p_expected_timezone,p_expected_day);
  return query select * from lifequest_private._calendar_base_import_guest_task(p_import_id,p_title,p_kind,p_effort,p_important,p_schedule_time,p_duration_min,p_recurrence,p_occurrence_date);
end;$$;

-- An older client cannot resurrect a task after a v2 import and deletion.
create or replace function public.import_guest_task(p_import_id uuid, p_title text, p_kind text, p_effort smallint, p_important boolean, p_schedule_time time without time zone, p_duration_min integer, p_recurrence jsonb, p_occurrence_date date)
returns TABLE(task_id uuid, occurrence_id uuid, imported boolean) language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  if exists(select 1 from lifequest_private.guest_import_review_receipts r where r.user_id=auth.uid() and r.import_id=p_import_id) then
    raise exception 'exact_receipt_requires_current_client' using errcode='22023';
  end if;
  if exists(select 1 from public.profiles where user_id=auth.uid() and timezone_changed_at is not null) then
    raise exception 'The calendar clock changed. Update LifeQuest and review this task again.' using errcode='40001';
  end if;
  return query select * from lifequest_private._calendar_base_import_guest_task(p_import_id, p_title, p_kind, p_effort, p_important, p_schedule_time, p_duration_min, p_recurrence, p_occurrence_date);
end;
$$;
