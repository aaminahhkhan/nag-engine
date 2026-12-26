-- An offline check is a private intention, not a mutation. A device may
-- capture a real owner's current-day canonical source, then submit only
-- after an explicit fresh review. Revisions also detect edit/undo ABA.
alter table public.tasks add column offline_revision uuid not null default pg_catalog.gen_random_uuid();
alter table public.task_occurrences add column offline_revision uuid not null default pg_catalog.gen_random_uuid();
create function lifequest_private.rotate_offline_revision()
returns trigger language plpgsql set search_path='' as $$
begin
 new.offline_revision:=case when (to_jsonb(new)-'offline_revision') is distinct from (to_jsonb(old)-'offline_revision')
   then pg_catalog.gen_random_uuid() else old.offline_revision end;
 return new;
end;$$;
revoke all on function lifequest_private.rotate_offline_revision() from public,anon,authenticated,service_role;
create trigger task_offline_revision before update on public.tasks for each row execute function lifequest_private.rotate_offline_revision();
create trigger occurrence_offline_revision before update on public.task_occurrences for each row execute function lifequest_private.rotate_offline_revision();

create table lifequest_private.offline_status_receipts(
 user_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null, request jsonb not null, result jsonb not null,
 primary key(user_id,request_id)
);
alter table lifequest_private.offline_status_receipts enable row level security;
revoke all on lifequest_private.offline_status_receipts from public,anon,authenticated,service_role;

create function lifequest_private.offline_status_source(uid uuid,oid uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',o.id,'task_id',t.id,'title',t.title,'day',o.occurrence_date,
  'status',o.status,'clock',o.planned_clock::text,'at',o.scheduled_at,'minutes',t.duration_min,
  'task_revision',t.offline_revision,'occurrence_revision',o.offline_revision)
 from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid
 where o.user_id=uid and o.id=oid and t.archived_at is null and o.status in ('pending','done')
$$;
revoke all on function lifequest_private.offline_status_source(uuid,uuid) from public,anon,authenticated,service_role;

create function public.offline_status_snapshot(expected_owner uuid,expected_zone text,expected_today date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;rows jsonb;n integer;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=today) then
  return jsonb_build_object('owner_id',uid,'day',today,'zone',tz,'outcome','unavailable','rows','[]'::jsonb);end if;
 select count(*)::int,coalesce(jsonb_agg(lifequest_private.offline_status_source(uid,q.id) order by q.id),'[]'::jsonb)
 into n,rows from (select o.id from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid
  where o.user_id=uid and o.occurrence_date=today and o.status in ('pending','done') and t.archived_at is null
    and length(btrim(t.title)) between 1 and 120 and (t.duration_min is null or t.duration_min between 1 and 1440)
  order by o.id limit 501) q;
 return jsonb_build_object('owner_id',uid,'day',today,'zone',tz,'outcome',case when n>500 then 'unavailable' else 'snapshot' end,
  'rows',case when n>500 then '[]'::jsonb else rows end);
end;$$;
revoke all on function public.offline_status_snapshot(uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.offline_status_snapshot(uuid,text,date) to authenticated;

-- Check is read-only. Apply/Cancel share one owner lock and reserve a
-- terminal exact identity. They never replay a different task or change
-- history after the original day closes.
create function public.review_offline_task_status(p_mode text,p_request jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();rid uuid;oid uuid;day date;zone text;desired text;source jsonb;actual jsonb;
 prior lifequest_private.offline_status_receipts%rowtype;outcome text;result jsonb;canonical jsonb;tz text;
begin
 if uid is null or (p_request->>'owner_id')::uuid is distinct from uid then raise exception 'account_changed' using errcode='42501';end if;
 if p_mode is null or p_mode not in ('check','apply','cancel') or jsonb_typeof(p_request) is distinct from 'object'
   or pg_catalog.octet_length(p_request::text)>8192
   or (select count(*) from jsonb_object_keys(p_request))<>6 or not p_request ?& array['owner_id','request_id','day','zone','desired','source']
   then raise exception 'invalid_review' using errcode='22023';end if;
 rid:=(p_request->>'request_id')::uuid;day:=(p_request->>'day')::date;zone:=p_request->>'zone';desired:=p_request->>'desired';source:=p_request->'source';
 if rid is null or day is null or not isfinite(day) or zone is null or length(zone)>128
   or desired is null or desired not in ('done','pending') or jsonb_typeof(source) is distinct from 'object'
   or (select count(*) from jsonb_object_keys(source))<>10
   or not source ?& array['id','task_id','title','day','status','clock','at','minutes','task_revision','occurrence_revision']
   or jsonb_typeof(source->'title') is distinct from 'string' or length(btrim(source->>'title')) not between 1 and 120
   or (source->'clock'<>'null'::jsonb and jsonb_typeof(source->'clock') is distinct from 'string')
   or (source->'at'<>'null'::jsonb and jsonb_typeof(source->'at') is distinct from 'string')
   or (source->'minutes'<>'null'::jsonb and (jsonb_typeof(source->'minutes') is distinct from 'number' or coalesce(source->>'minutes','') !~ '^[0-9]{1,4}$' or (source->>'minutes')::integer not between 1 and 1440))
   or (source->>'task_id')::uuid is null or (source->>'task_revision')::uuid is null or (source->>'occurrence_revision')::uuid is null
   or (source->>'day')::date is distinct from day or source->>'status' is distinct from (case when desired='done' then 'pending' else 'done' end)
   then raise exception 'invalid_review' using errcode='22023';end if;
 oid:=(source->>'id')::uuid;
 if oid is null then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into prior from lifequest_private.offline_status_receipts r where r.user_id=uid and r.request_id=rid;
 if found then
  if prior.request is distinct from p_request then raise exception 'request_identity_changed' using errcode='23505';end if;
  return prior.result;
 end if;
 if exists(select 1 from public.occurrence_action_results a where a.user_id=uid and a.client_event_id=rid) then
  raise exception 'request_identity_changed' using errcode='23505';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if p_mode='cancel' then outcome:='cancelled';
 elsif tz is null or tz is distinct from zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz)
    or (public._now() at time zone tz)::date is distinct from day then outcome:='calendar_changed';
 elsif exists(select 1 from public.day_closures c where c.user_id=uid and c.date=day) then outcome:='day_closed';
 else
  actual:=lifequest_private.offline_status_source(uid,oid);
  if actual is null or actual is distinct from source then outcome:='changed';
  elsif exists(select 1 from public.task_locks l where l.user_id=uid and l.task_id=(source->>'task_id')::uuid and l.locked_until>public._now()) then outcome:='locked';
  elsif exists(select 1 from public.user_state s where s.user_id=uid and s.cooldown_until>public._now()) then outcome:='locked';
  elsif p_mode='check' then outcome:='ready';
  else
   if desired='done' then canonical:=public.complete_occurrence(oid,rid);
   else canonical:=public.uncomplete_occurrence(oid,rid);end if;
   if canonical->>'occurrence_id' is distinct from oid::text or not exists(select 1 from public.task_occurrences o where o.user_id=uid and o.id=oid and o.status=desired)
    then raise exception 'canonical_status_not_confirmed' using errcode='40001';end if;
   outcome:='saved';
  end if;
 end if;
 result:=jsonb_build_object('request',p_request,'outcome',outcome);
 if p_mode<>'check' and outcome<>'locked' then
  insert into lifequest_private.offline_status_receipts(user_id,request_id,request,result) values(uid,rid,p_request,result);
 end if;
 return result;
end;$$;
revoke all on function public.review_offline_task_status(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.review_offline_task_status(text,jsonb) to authenticated;
