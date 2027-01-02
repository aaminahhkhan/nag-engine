-- A learning-path task remains an ordinary one-off, explicitly reviewed by
-- its owner. Private card/step data never leaves the device. Guard the
-- proposed exact title and profile date, including unmaterialized routines.
create function lifequest_private.learning_task_day_counts(p_owner uuid,p_day date,p_zone text,p_title text)
returns jsonb language sql stable set search_path='' as $$
 with matching as (
  select * from public.tasks t where t.user_id=p_owner and t.archived_at is null
   and lower(regexp_replace(btrim(t.title),'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim(p_title),'[[:space:]]+',' ','g'))
 ), saved as (
  select count(*) n from public.task_occurrences o join matching t on t.id=o.task_id and t.user_id=o.user_id
  where o.user_id=p_owner and o.occurrence_date=p_day
 ), projected as (
  select count(*) n from matching t where t.kind='routine'
   and p_day>=coalesce(t.routine_start_date,(t.created_at at time zone p_zone)::date)
   and exists(select 1 from jsonb_array_elements_text(coalesce(public._lifequest_routine_days(t.recurrence->'days'),'[]'::jsonb)) d(v)
     where d.v=extract(isodow from p_day)::integer::text)
   and not exists(select 1 from public.task_occurrences o where o.user_id=p_owner and o.task_id=t.id and o.occurrence_date=p_day)
 )
 select jsonb_build_object('saved',saved.n,'planned',projected.n,'outcome',case when saved.n+projected.n>0 then 'duplicate' else 'clear' end)
 from saved cross join projected;
$$;
revoke all on function lifequest_private.learning_task_day_counts(uuid,date,text,text) from public,anon,authenticated,service_role;

create function public.check_learning_task_day(expected_owner uuid,expected_zone text,expected_today date,target_day date,p_title text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today or target_day is null or not isfinite(target_day)
 or target_day not between today and today+365 or p_title is null or length(btrim(p_title)) not between 1 and 120 then raise exception 'invalid_learning_day' using errcode='22023';end if;
 if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=target_day) then raise exception 'day_closed' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'today',today,'zone',tz,'day',target_day,'title',p_title)
  ||lifequest_private.learning_task_day_counts(uid,target_day,tz,p_title);
end;$$;
revoke all on function public.check_learning_task_day(uuid,text,date,date,text) from public,anon,authenticated,service_role;
grant execute on function public.check_learning_task_day(uuid,text,date,date,text) to authenticated;

-- Existing reviewed creation receipt is the sole durable authority. The
-- explicit distinct_title marker is exact request identity, not project data.
-- Lock ownership and recheck duplicate before delegated creation under the
-- SAME transaction; update only that exact receipt to the full identity.
create function public.save_reviewed_learning_task_creation(expected_owner uuid,expected_zone text,expected_today date,p_request_id uuid,p_review jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();identity jsonb;old public.reviewed_task_creation_receipts%rowtype;target date;title text;v_result jsonb;counts jsonb;tz text;today date;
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
 if p_review->'distinct_title' is distinct from 'true'::jsonb or p_review->>'kind' is distinct from 'one_off' or p_review->'days' is distinct from 'null'::jsonb
 or (select count(*) from jsonb_object_keys(p_review))<>(8+case when p_review?'target_day' then 1 else 0 end+case when p_review?'conflict_policy' then 1 else 0 end)
 or not(p_review ?& array['distinct_title','title','kind','effort','important','duration','clock','days'])
 or jsonb_typeof(p_review->'title') is distinct from 'string' or length(btrim(p_review->>'title')) not between 1 and 120
 or jsonb_typeof(p_review->'effort') is distinct from 'number' or coalesce(p_review->>'effort','') !~ '^[1-5]$'
 or jsonb_typeof(p_review->'important') is distinct from 'boolean'
 or (p_review->'duration'<>'null'::jsonb and (jsonb_typeof(p_review->'duration') is distinct from 'number' or coalesce(p_review->>'duration','') !~ '^[0-9]{1,4}$'))
 or (p_review->'clock'<>'null'::jsonb and (jsonb_typeof(p_review->'clock') is distinct from 'string' or coalesce(p_review->>'clock','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
 or (p_review?'conflict_policy' and (p_review->'clock'='null'::jsonb or coalesce(p_review->>'conflict_policy','') not in ('check','allow')))
 then raise exception 'invalid_learning_review' using errcode='22023';end if;
 if (p_review->>'duration')::int is not null and (p_review->>'duration')::int not between 1 and 1440 then raise exception 'invalid_duration' using errcode='22023';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz)
 then return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','calendar_changed');end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today then return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','calendar_changed');end if;
 if p_review?'target_day' and (jsonb_typeof(p_review->'target_day') is distinct from 'string' or coalesce(p_review->>'target_day','') !~ '^\d{4}-\d{2}-\d{2}$')
 then raise exception 'invalid_target_date' using errcode='22023';end if;
 target:=coalesce((p_review->>'target_day')::date,today);
 if not isfinite(target) or target not between today and today+365 then return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','date_unavailable');end if;
 if exists(select 1 from public.day_closures c where c.user_id=uid and c.date=target) then return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','day_closed');end if;
 title:=p_review->>'title';
 counts:=lifequest_private.learning_task_day_counts(uid,target,tz,title);
 if counts->>'outcome'='duplicate' then
  v_result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','duplicate','review',identity);
  insert into public.reviewed_task_creation_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,v_result);
  return v_result;
 end if;
 v_result:=lifequest_private._save_reviewed_task_creation_base(uid,tz,today,p_request_id,p_review-'distinct_title');
 -- Base writes the ordinary receipt for a decisive save/conflict. Preserve
 -- exact augmented identity for both status and cancel, in this transaction.
 if exists(select 1 from public.reviewed_task_creation_receipts r where r.user_id=uid and r.request_id=p_request_id) then
  v_result:=v_result||jsonb_build_object('review',identity);
  update public.reviewed_task_creation_receipts set review=identity,result=v_result
   where user_id=uid and request_id=p_request_id;
 end if;
 return v_result;
end;$$;
revoke all on function public.save_reviewed_learning_task_creation(uuid,text,date,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_reviewed_learning_task_creation(uuid,text,date,uuid,jsonb) to authenticated;
