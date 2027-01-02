-- Stop a reviewed routine, not whichever series happens to have that ID
-- when a delayed/peer-mutated confirmation arrives. Keep the original archive
-- operation's immutable settled/closed history and one event semantics.
create table lifequest_private.routine_stop_receipts(
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, review jsonb not null, result jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(user_id,request_id)
);
alter table lifequest_private.routine_stop_receipts enable row level security;
revoke all on lifequest_private.routine_stop_receipts from public,anon,authenticated,service_role;

create function public.stop_reviewed_routine(expected_owner uuid,expected_zone text,expected_today date,p_request_id uuid,p_source jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;tid uuid;revision uuid;
 identity jsonb;old lifequest_private.routine_stop_receipts%rowtype;task public.tasks%rowtype;
 result jsonb;deleted jsonb;outcome text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or expected_zone is null or expected_today is null or jsonb_typeof(p_source) is distinct from 'object' or length(expected_zone)>100 or pg_column_size(p_source)>2048 then raise exception 'invalid_review' using errcode='22023';end if;
 tid:=(p_source->>'id')::uuid;revision:=(p_source->>'revision')::uuid;
 if tid is null or revision is null then raise exception 'invalid_routine_source' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 identity:=jsonb_build_object('zone',expected_zone,'day',expected_today,'source',p_source);
 select * into old from lifequest_private.routine_stop_receipts r where r.user_id=uid and r.request_id=p_request_id;
 if found then
  if old.review is distinct from identity then raise exception 'request_identity_changed' using errcode='23505';end if;
  return old.result;
 end if;
 -- Do not let a different event's identifier silently suppress the archive event.
 if exists(select 1 from public.events e where e.user_id=uid and e.client_event_id=p_request_id) then raise exception 'request_identity_changed' using errcode='23505';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then outcome:='calendar_changed';
 else
  today:=(public._now() at time zone tz)::date;
  if today is distinct from expected_today then outcome:='calendar_changed';end if;
 end if;
 if outcome is null then
  select * into task from public.tasks where id=tid and user_id=uid and kind='routine' and archived_at is null for update;
  if not found or p_source is distinct from jsonb_build_object('id',task.id,'revision',task.offline_revision,'start',task.routine_start_date,
    'title',task.title,'effort',task.effort,'important',task.important,'duration',task.duration_min,'clock',task.schedule_time::text,
    'days',public._lifequest_routine_days(task.recurrence->'days')) then outcome:='series_changed';
  else
   deleted:=lifequest_private._calendar_base_delete_task(tid,p_request_id);
   if (deleted->>'task_id')::uuid is distinct from tid or deleted->>'logged' is distinct from 'true' then
    raise exception 'archive_receipt_unverified' using errcode='40001';
   end if;
   outcome:='stopped';
  end if;
 end if;
 result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'task_id',tid,'revision',revision,
   'zone',expected_zone,'day',expected_today,'outcome',outcome);
 if outcome='stopped' then result:=result||jsonb_build_object('pending_removed',(deleted->>'pending_occurrences_deleted')::integer);end if;
 insert into lifequest_private.routine_stop_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
 return result;
end;$$;
revoke all on function public.stop_reviewed_routine(uuid,text,date,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.stop_reviewed_routine(uuid,text,date,uuid,jsonb) to authenticated;
