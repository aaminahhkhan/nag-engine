-- Explicit conflict review for timed manual creation; exact durable receipt or cancellation.
create or replace function public.save_reviewed_task_creation(expected_owner uuid,expected_zone text,expected_today date,
 p_request_id uuid,p_review jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); old public.reviewed_task_creation_receipts%rowtype;
 identity jsonb; result jsonb; title text; kind text; effort smallint; important boolean;
 duration integer; clock time; target date; days jsonb; first_day date; instant timestamptz;
 tid uuid; oid uuid; n timestamptz; review_day date; starts_at timestamptz; ends_at timestamptz; policy text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_review) is distinct from 'object' then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 identity:=jsonb_build_object('zone',expected_zone,'today',expected_today,'task',p_review);
 select * into old from public.reviewed_task_creation_receipts r where r.user_id=uid and r.request_id=p_request_id;
 if found then
   if old.review is distinct from identity then raise exception 'request_identity_changed' using errcode='23505';end if;
   return old.result;
 end if;
 -- Check the receipt first: midnight, travel and elapsed reminders must not
 -- hide a committed task from a client recovering its original request.
 if not exists(select 1 from public.profiles p where p.user_id=uid and p.timezone=expected_zone
   and (public._now() at time zone p.timezone)::date=expected_today) then
   return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','calendar_changed');
 end if;
 if (select count(*) from jsonb_object_keys(p_review))<>(7+case when p_review ? 'target_day' then 1 else 0 end+case when p_review ? 'conflict_policy' then 1 else 0 end) or not p_review ?& array['title','kind','effort','important','duration','clock','days']
   or (p_review ? 'conflict_policy' and (jsonb_typeof(p_review->'conflict_policy') is distinct from 'string' or coalesce(p_review->>'conflict_policy','') not in ('check','allow')))
   or jsonb_typeof(p_review->'title') is distinct from 'string'
   or length(btrim(p_review->>'title')) not between 1 and 120
   or coalesce(p_review->>'kind','') not in ('one_off','routine')
   or jsonb_typeof(p_review->'effort') is distinct from 'number' or coalesce(p_review->>'effort','') !~ '^[1-5]$'
   or jsonb_typeof(p_review->'important') is distinct from 'boolean'
   or (p_review->'duration'<>'null'::jsonb and (jsonb_typeof(p_review->'duration') is distinct from 'number' or coalesce(p_review->>'duration','') !~ '^[0-9]{1,4}$'))
   or (p_review->'clock'<>'null'::jsonb and (jsonb_typeof(p_review->'clock') is distinct from 'string' or coalesce(p_review->>'clock','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
 then raise exception 'invalid_review' using errcode='22023';end if;
 title:=btrim(p_review->>'title');kind:=p_review->>'kind';effort:=(p_review->>'effort')::smallint;
 important:=(p_review->>'important')::boolean;duration:=(p_review->>'duration')::integer;clock:=(p_review->>'clock')::time;
 if duration is not null and duration not between 1 and 1440 then raise exception 'invalid_duration' using errcode='22023';end if;
 n:=public._now();policy:=p_review->>'conflict_policy';
 target:=expected_today;
 if p_review ? 'target_day' then
   if jsonb_typeof(p_review->'target_day') is distinct from 'string' or coalesce(p_review->>'target_day','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'invalid_target_date' using errcode='22023';end if;
   target:=(p_review->>'target_day')::date;
   if not isfinite(target) or target not between expected_today and expected_today+365 then
    return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','date_unavailable');
   end if;
 end if;
 if kind='one_off' then
   if p_review->'days'<>'null'::jsonb then raise exception 'invalid_recurrence' using errcode='22023';end if;
   if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=target) then
      return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','day_closed');
   end if;
   first_day:=target;
 else
   days:=p_review->'days';
   if jsonb_typeof(days) is distinct from 'array' then raise exception 'invalid_recurrence' using errcode='22023';end if;
   if jsonb_array_length(days) not between 1 and 7 or exists(select 1 from jsonb_array_elements(days) d(v) where jsonb_typeof(d.v)<>'number' or d.v::text !~ '^[1-7]$')
     or (select count(distinct v) from jsonb_array_elements(days) d(v))<>jsonb_array_length(days) then raise exception 'invalid_recurrence' using errcode='22023';end if;
   select min(target+i) into first_day from generate_series(0,6) i
    where exists(select 1 from jsonb_array_elements_text(days) d(v) where d.v=extract(isodow from target+i)::integer::text);
 end if;
 if clock is not null then
   instant:=lifequest_private.task_wall_instant(first_day,clock,expected_zone);
   if instant is null or instant<=n then
      return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','clock_unavailable');
   end if;
   -- Reject an ambiguous or nonexistent wall time in the first reviewed
   -- week; future DST changes remain handled by the routine clock safeguards.
   if kind='routine' and exists(select 1 from generate_series(0,6) i
      where exists(select 1 from jsonb_array_elements_text(days) d(v) where d.v=extract(isodow from target+i)::integer::text)
        and lifequest_private.task_wall_instant(target+i,clock,expected_zone) is null) then
      return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','clock_unavailable');
   end if;
 end if;
 -- Current interactive callers opt into explicit overlap review. Legacy
 -- seven/eight-field requests remain valid for exact pre-existing clients.
 if clock is not null and policy='check' then
  for review_day in select target+i from generate_series(0,case when kind='routine' then 6 else 0 end) i
      where kind='one_off' or exists(select 1 from jsonb_array_elements_text(days) d(v) where d.v=extract(isodow from target+i)::integer::text)
  loop
   starts_at:=lifequest_private.task_wall_instant(review_day,clock,expected_zone);
   ends_at:=starts_at+make_interval(mins=>coalesce(duration,1));
   if exists(select 1 from lifequest_private.agenda_plan_rows(uid,expected_zone,expected_today,review_day) f
      where (f.clock is not null or f."at" is not null) and (f."at" is null or (f."at"<ends_at and (f.minutes is null or f."at"+make_interval(mins=>f.minutes)>starts_at))))
     or (((ends_at-interval '1 microsecond') at time zone expected_zone)::date>review_day and exists(
      select 1 from lifequest_private.agenda_plan_rows(uid,expected_zone,expected_today,review_day+1) f
      where f.day=review_day+1 and (f.clock is not null or f."at" is not null) and (f."at" is null or (f."at"<ends_at and (f.minutes is null or f."at"+make_interval(mins=>f.minutes)>starts_at)))))
   then
    result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','conflict','review',identity);
    insert into public.reviewed_task_creation_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
    return result;
   end if;
  end loop;
 end if;
 select c.task_id,c.occurrence_id into tid,oid from lifequest_private._calendar_base_create_task(title,kind,effort,important,clock,duration,
    case when kind='routine' then jsonb_build_object('days',days) else null end,case when kind='one_off' then target else null end) c;
 if kind='routine' and p_review ? 'target_day' then
  update public.tasks set routine_start_date=target where id=tid and user_id=uid;
 end if;
 result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','saved','task_id',tid,'occurrence_id',oid,'review',identity);
 insert into public.reviewed_task_creation_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
 return result;
end;$$;

-- A read-only status check recovers results without revalidating subsequently
-- changed local private commitments. Cancellation is decisive under the same
-- owner lock: return a prior receipt, or reserve the identity as cancelled.
create function public.reviewed_task_creation_status(expected_owner uuid,p_request_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null then raise exception 'request_required' using errcode='22023';end if;
 select r.result into result from public.reviewed_task_creation_receipts r where r.user_id=uid and r.request_id=p_request_id;
 return coalesce(result,jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','none'));
end;$$;
revoke all on function public.reviewed_task_creation_status(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.reviewed_task_creation_status(uuid,uuid) to authenticated;

create function public.cancel_reviewed_task_creation(expected_owner uuid,expected_zone text,expected_today date,p_request_id uuid,p_review jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();identity jsonb;old public.reviewed_task_creation_receipts%rowtype; result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_review) is distinct from 'object' then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 identity:=jsonb_build_object('zone',expected_zone,'today',expected_today,'task',p_review);
 select * into old from public.reviewed_task_creation_receipts where user_id=uid and request_id=p_request_id;
 if found then
  if old.review is distinct from identity then raise exception 'request_identity_changed' using errcode='23505';end if;
  return old.result;
 end if;
 result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','cancelled','review',identity);
 insert into public.reviewed_task_creation_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
 return result;
end;$$;
revoke all on function public.cancel_reviewed_task_creation(uuid,text,date,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cancel_reviewed_task_creation(uuid,text,date,uuid,jsonb) to authenticated;
