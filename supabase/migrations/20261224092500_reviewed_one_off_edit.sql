-- A single reviewed path for pending near and later one-offs. Keep the exact
-- occurrence ID and account-owned history; receipt survives lost responses
-- including an account clock change or a task archived by this request.
create table public.one_off_edit_receipts(
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, review jsonb not null, result jsonb not null,
 created_at timestamptz not null default clock_timestamp(), primary key(user_id,request_id)
);
alter table public.one_off_edit_receipts enable row level security;
revoke all on public.one_off_edit_receipts from public,anon,authenticated,service_role;

create function lifequest_private.one_off_edit_source(uid uuid,oid uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',o.id,'task_id',t.id,'day',o.occurrence_date,'title',t.title,
 'effort',t.effort,'important',t.important,'minutes',t.duration_min,'status',o.status::text,
 'clock',o.planned_clock::text,'task_clock',t.schedule_time::text,'at',o.scheduled_at,'override',o.clock_override)
 from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid
 where o.id=oid and o.user_id=uid and t.kind='one_off' and t.archived_at is null
$$;
revoke all on function lifequest_private.one_off_edit_source(uuid,uuid) from public,anon,authenticated,service_role;

create function public.review_one_off_edit(expected_owner uuid,expected_zone text,expected_today date,occurrence_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tz text;today date;source jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 source:=lifequest_private.one_off_edit_source(uid,occurrence_id);
 if source is null or source->>'status'<>'pending' or (source->>'day')::date not between today and today+365 then
  return jsonb_build_object('owner_id',uid,'today',today,'zone',tz,'occurrence_id',occurrence_id,'outcome','unavailable');
 end if;
 return jsonb_build_object('owner_id',uid,'today',today,'zone',tz,'occurrence_id',occurrence_id,'outcome','review','source',source);
end;$$;
revoke all on function public.review_one_off_edit(uuid,text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.review_one_off_edit(uuid,text,date,uuid) to authenticated;

create function public.reviewed_one_off_edit_status(expected_owner uuid,p_request_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null then raise exception 'request_required' using errcode='22023';end if;
 select r.result into result from public.one_off_edit_receipts r where r.user_id=uid and r.request_id=p_request_id;
 return coalesce(result,jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','none'));
end;$$;
revoke all on function public.reviewed_one_off_edit_status(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.reviewed_one_off_edit_status(uuid,uuid) to authenticated;

create function public.save_reviewed_one_off_edit(expected_owner uuid,expected_zone text,expected_today date,p_request_id uuid,
 p_source jsonb,p_change jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;now_at timestamptz;identity jsonb;old public.one_off_edit_receipts%rowtype;
 oid uuid;tid uuid;occ public.task_occurrences%rowtype;task public.tasks%rowtype;source jsonb;
 target date;clock time;target_at timestamptz;finish_at timestamptz;duration integer;new_title text;new_effort smallint;new_important boolean;
 result jsonb;base jsonb;reason text;changing_schedule boolean;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_source) is distinct from 'object' or jsonb_typeof(p_change) is distinct from 'object' then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 identity:=jsonb_build_object('zone',expected_zone,'today',expected_today,'source',p_source,'change',p_change);
 select * into old from public.one_off_edit_receipts where user_id=uid and request_id=p_request_id;
 if found then
   if old.review is distinct from identity then raise exception 'request_identity_changed' using errcode='23505';end if;
   return old.result;
 end if;
 base:=jsonb_build_object('owner_id',uid,'request_id',p_request_id);
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then return base||jsonb_build_object('outcome','calendar_changed');end if;
 now_at:=public._now();today:=(now_at at time zone tz)::date;
 if today is distinct from expected_today then return base||jsonb_build_object('outcome','calendar_changed');end if;
 oid:=(p_source->>'id')::uuid;tid:=(p_source->>'task_id')::uuid;
 -- Same ordering as canonical move: lock the task before the occurrence.
 select * into task from public.tasks where id=tid and user_id=uid and kind='one_off' and archived_at is null for update;
 if not found then return base||jsonb_build_object('outcome','changed');end if;
 select * into occ from public.task_occurrences where id=oid and user_id=uid and task_id=tid for update;
 if not found or occ.status<>'pending' or occ.occurrence_date not between today and today+365 then return base||jsonb_build_object('outcome','changed');end if;
 source:=lifequest_private.one_off_edit_source(uid,oid);
 if source is distinct from p_source or exists(select 1 from public.task_occurrences o where o.task_id=tid and o.user_id=uid and o.id<>oid) then
  return base||jsonb_build_object('outcome','changed');
 end if;
 if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=occ.occurrence_date) then return base||jsonb_build_object('outcome','day_closed');end if;
 if exists(select 1 from public.task_locks l where l.user_id=uid and l.task_id=tid and l.locked_until>now_at) then return base||jsonb_build_object('outcome','locked');end if;
 perform public._assert_not_in_cooldown(uid);
 if p_change=jsonb_build_object('action','archive') then
  perform lifequest_private._calendar_base_delete_task(tid,p_request_id);
  result:=base||jsonb_build_object('outcome','archived','task_id',tid,'occurrence_id',oid,'review',identity);
 else
  if (select count(*) from jsonb_object_keys(p_change))<>7 or not p_change ?& array['action','title','effort','important','minutes','day','clock']
    or p_change->>'action' is distinct from 'edit'
    or jsonb_typeof(p_change->'title') is distinct from 'string' or length(btrim(p_change->>'title')) not between 1 and 120
    or jsonb_typeof(p_change->'effort') is distinct from 'number' or (p_change->>'effort') !~ '^[1-5]$'
    or jsonb_typeof(p_change->'important') is distinct from 'boolean'
    or (p_change->'minutes'<>'null'::jsonb and (jsonb_typeof(p_change->'minutes') is distinct from 'number' or coalesce(p_change->>'minutes','') !~ '^[0-9]{1,4}$'))
    or jsonb_typeof(p_change->'day') is distinct from 'string' or coalesce(p_change->>'day','') !~ '^\d{4}-\d{2}-\d{2}$'
    or (p_change->'clock'<>'null'::jsonb and (jsonb_typeof(p_change->'clock') is distinct from 'string' or coalesce(p_change->>'clock','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9](\.[0-9]{1,6})?)?$'))
  then raise exception 'invalid_review' using errcode='22023';end if;
  new_title:=btrim(p_change->>'title');new_effort:=(p_change->>'effort')::smallint;new_important:=(p_change->>'important')::boolean;
  duration:=(p_change->>'minutes')::integer;target:=(p_change->>'day')::date;clock:=(p_change->>'clock')::time;
  if duration is not null and duration not between 1 and 1440 then raise exception 'invalid_duration' using errcode='22023';end if;
  if not isfinite(target) or target not between today and today+365 then return base||jsonb_build_object('outcome','date_unavailable');end if;
  if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=target) then return base||jsonb_build_object('outcome','day_closed');end if;
  changing_schedule:=target is distinct from occ.occurrence_date or clock is distinct from occ.planned_clock or duration is distinct from task.duration_min;
  if changing_schedule and clock is null and occ.planned_clock is null and occ.scheduled_at is not null and target=occ.occurrence_date then return base||jsonb_build_object('outcome','clock_unavailable');end if;
  if changing_schedule and clock is not null then
   if extract(second from clock)<>0 then return base||jsonb_build_object('outcome','clock_unavailable');end if;
   target_at:=lifequest_private.task_wall_instant(target,clock,tz);
   if target_at is null or target_at<=now_at then return base||jsonb_build_object('outcome','clock_unavailable');end if;
   -- A start-only reminder occupies one calendar minute, not a fabricated
   -- work duration. For longer intervals use the actual reviewed minutes.
   finish_at:=target_at+make_interval(mins=>coalesce(duration,1));
   if ((finish_at-interval '1 microsecond') at time zone tz)::date<>target then return base||jsonb_build_object('outcome','clock_unavailable');end if;
   if exists(select 1 from lifequest_private.agenda_plan_rows(uid,tz,today,target) f where f.id<>oid::text and (f.clock is not null or f."at" is not null)
     and (f."at" is null or (f."at"<finish_at and (f.minutes is null or f."at"+make_interval(mins=>f.minutes)>target_at))))
   then return base||jsonb_build_object('outcome','conflict');end if;
  elsif changing_schedule then target_at:=null;
  else target_at:=occ.scheduled_at;
  end if;
  update public.tasks t set title=new_title,effort=new_effort,important=new_important,duration_min=duration,schedule_time=case when changing_schedule then clock else t.schedule_time end where t.id=tid and t.user_id=uid;
  if changing_schedule then update public.task_occurrences o set occurrence_date=target,planned_clock=clock,scheduled_at=target_at where o.id=oid and o.user_id=uid;end if;
  result:=base||jsonb_build_object('outcome','saved','task_id',tid,'occurrence_id',oid,'day',target,'clock',clock::text,'at',target_at,'review',identity);
 end if;
 insert into public.one_off_edit_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
 return result;
end;$$;
revoke all on function public.save_reviewed_one_off_edit(uuid,text,date,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_reviewed_one_off_edit(uuid,text,date,uuid,jsonb,jsonb) to authenticated;

-- Close an uncertain local request only after the same owner lock has
-- decided whether it saved. If save already won, return that receipt;
-- otherwise record cancellation so a delayed retry cannot mutate anything.
create function public.cancel_reviewed_one_off_edit(expected_owner uuid,expected_zone text,expected_today date,p_request_id uuid,
 p_source jsonb,p_change jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();identity jsonb;old public.one_off_edit_receipts%rowtype;result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_source) is distinct from 'object' or jsonb_typeof(p_change) is distinct from 'object' then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 identity:=jsonb_build_object('zone',expected_zone,'today',expected_today,'source',p_source,'change',p_change);
 select * into old from public.one_off_edit_receipts where user_id=uid and request_id=p_request_id;
 if found then
   if old.review is distinct from identity then raise exception 'request_identity_changed' using errcode='23505';end if;
   return old.result;
 end if;
 result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','cancelled','review',identity);
 insert into public.one_off_edit_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
 return result;
end;$$;
revoke all on function public.cancel_reviewed_one_off_edit(uuid,text,date,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cancel_reviewed_one_off_edit(uuid,text,date,uuid,jsonb,jsonb) to authenticated;
