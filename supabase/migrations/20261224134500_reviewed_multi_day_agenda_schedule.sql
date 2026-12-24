-- Review existing untimed one-offs on several explicit days together.
-- Reuse the single-day canonical validator and calendar lock. One failed
-- day rolls back all earlier moves and child receipts in the same savepoint.
-- No private local commitments or new tasks/occurrences/rewards are uploaded.
create function public.reviewed_multi_agenda_plan_snapshot(expected_owner uuid,expected_zone text,expected_today date,target_days date[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();n timestamptz:=public._now();d date;items jsonb:='[]'::jsonb;r jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if expected_today is null or not isfinite(expected_today) or target_days is null or array_ndims(target_days) is distinct from 1
  or cardinality(target_days) not between 2 and 7
  or (select count(distinct x) from unnest(target_days) x)<>cardinality(target_days)
  or exists(select 1 from unnest(target_days) x where not isfinite(x) or x not between expected_today and expected_today+6)
 then raise exception 'invalid_review_days' using errcode='22023';end if;
 for d in select x from unnest(target_days) x order by x loop
  r:=public.reviewed_agenda_plan_snapshot(expected_owner,expected_zone,expected_today,d);
  items:=items||jsonb_build_array(jsonb_set(r,'{at}',to_jsonb(n)));
 end loop;
 return jsonb_build_object('owner_id',uid,'today',expected_today,'zone',expected_zone,'at',n,'snapshots',items);
end;$$;
revoke all on function public.reviewed_multi_agenda_plan_snapshot(uuid,text,date,date[]) from public,anon,authenticated,service_role;
grant execute on function public.reviewed_multi_agenda_plan_snapshot(uuid,text,date,date[]) to authenticated;

create function public.save_reviewed_multi_agenda_schedule(expected_owner uuid,expected_zone text,expected_today date,p_request_id uuid,p_plans jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();review jsonb;old public.agenda_schedule_receipts%rowtype;
 item jsonb;child uuid;day date;previous_day date;plan jsonb;r jsonb;results jsonb:='[]'::jsonb;outcome jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_plans) is distinct from 'array' or jsonb_array_length(p_plans) not between 2 and 7
 then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 review:=jsonb_build_object('zone',expected_zone,'today',expected_today,'plans',p_plans);
 select * into old from public.agenda_schedule_receipts where user_id=uid and request_id=p_request_id;
 if found then
  if old.review is distinct from review then raise exception 'request_identity_changed' using errcode='23505';end if;
  return old.result;
 end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_today);
 -- Validate the complete envelope before any daily operation. Every child
 -- is reserved for this new parent request; a prior standalone receipt may
 -- not be smuggled into the parent as a successful fresh move.
 for item in select value from jsonb_array_elements(p_plans) loop
  if jsonb_typeof(item) is distinct from 'object' or (select count(*) from jsonb_object_keys(item))<>2
   or not item ?& array['request_id','plan'] or jsonb_typeof(item->'request_id') is distinct from 'string'
   or jsonb_typeof(item->'plan') is distinct from 'object' then raise exception 'invalid_review' using errcode='22023';end if;
  child:=(item->>'request_id')::uuid;plan:=item->'plan';
  if child is null or child=p_request_id or exists(select 1 from public.agenda_schedule_receipts where user_id=uid and request_id=child)
   or plan->>'day' is null or plan->>'day' !~ '^\d{4}-\d{2}-\d{2}$'
   or jsonb_typeof(plan->'rows') is distinct from 'array' or jsonb_array_length(plan->'rows') not between 1 and 8
   then raise exception 'invalid_review' using errcode='22023';end if;
  day:=(plan->>'day')::date;
  if not isfinite(day) or day not between expected_today and expected_today+6 or (previous_day is not null and day<=previous_day)
   then raise exception 'invalid_review_days' using errcode='22023';end if;
  previous_day:=day;
 end loop;
 if (select count(distinct (x->>'request_id')::uuid) from jsonb_array_elements(p_plans) x)<>jsonb_array_length(p_plans)
  or (select count(distinct (row->>'id')::uuid)<>count(*) or count(distinct (row->>'task_id')::uuid)<>count(*) from jsonb_array_elements(p_plans) x cross join lateral jsonb_array_elements(x->'plan'->'rows') row)
  then raise exception 'duplicate_task_or_request' using errcode='22023';end if;
 begin
  for item in select value from jsonb_array_elements(p_plans) loop
   child:=(item->>'request_id')::uuid;plan:=item->'plan';
   r:=public.save_reviewed_agenda_schedule(expected_owner,expected_zone,expected_today,child,plan);
   if r->>'outcome' is distinct from 'saved' or r->>'owner_id' is distinct from uid::text or r->>'request_id' is distinct from child::text
    then raise exception 'day_changed' using errcode='LQ002';end if;
   results:=results||jsonb_build_array(r);
  end loop;
 exception when sqlstate 'LQ002' then
  return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','changed');
 end;
 outcome:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','saved','review',review,'results',results);
 insert into public.agenda_schedule_receipts(user_id,request_id,review,result) values(uid,p_request_id,review,outcome);
 return outcome;
end;$$;
revoke all on function public.save_reviewed_multi_agenda_schedule(uuid,text,date,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_reviewed_multi_agenda_schedule(uuid,text,date,uuid,jsonb) to authenticated;
