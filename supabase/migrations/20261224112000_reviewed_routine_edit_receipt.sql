-- Series edits share the same exact request/recovery journal as reviewed
-- creation. No second journal, no duplicate task, and cancellation and save
-- use the same owner calendar lock. Old app builds keep their original RPC.
alter function public.save_reviewed_task_creation(uuid,text,date,uuid,jsonb) set schema lifequest_private;
alter function lifequest_private.save_reviewed_task_creation(uuid,text,date,uuid,jsonb) rename to _save_reviewed_task_creation_base;
revoke all on function lifequest_private._save_reviewed_task_creation_base(uuid,text,date,uuid,jsonb) from public,anon,authenticated,service_role;

create function public.save_reviewed_task_creation(expected_owner uuid,expected_zone text,expected_today date,
 p_request_id uuid,p_review jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();identity jsonb;old public.reviewed_task_creation_receipts%rowtype;
 t public.tasks%rowtype;s jsonb;tid uuid;clock time;days jsonb;duration integer;effort smallint;outcome text;result jsonb;
begin
 if not coalesce(p_review?'series',false) then
  return lifequest_private._save_reviewed_task_creation_base(expected_owner,expected_zone,expected_today,p_request_id,p_review);
 end if;
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_review) is distinct from 'object' then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 identity:=jsonb_build_object('zone',expected_zone,'today',expected_today,'task',p_review);
 select * into old from public.reviewed_task_creation_receipts where user_id=uid and request_id=p_request_id;
 if found then
  if old.review is distinct from identity then raise exception 'request_identity_changed' using errcode='23505';end if;
  return old.result;
 end if;
 if not exists(select 1 from public.profiles p where p.user_id=uid and p.timezone=expected_zone and
  (public._now() at time zone p.timezone)::date=expected_today) then
  return jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome','calendar_changed');
 end if;
 s:=p_review->'series';
 if (select count(*) from jsonb_object_keys(p_review))<>8 or not p_review?&array['series','title','kind','effort','important','duration','clock','days']
   or jsonb_typeof(s) is distinct from 'object' or not s?&array['id','revision','start','title','effort','important','duration','clock','days']
   or (select count(*) from jsonb_object_keys(s))<>9
   or p_review->>'kind' is distinct from 'routine'
   or jsonb_typeof(p_review->'title') is distinct from 'string' or length(btrim(p_review->>'title')) not between 1 and 120
   or jsonb_typeof(p_review->'effort') is distinct from 'number' or coalesce(p_review->>'effort','') !~ '^[1-5]$'
   or jsonb_typeof(p_review->'important') is distinct from 'boolean'
   or (p_review->'duration'<>'null'::jsonb and (jsonb_typeof(p_review->'duration') is distinct from 'number' or coalesce(p_review->>'duration','') !~ '^[0-9]{1,4}$'))
   or (p_review->'clock'<>'null'::jsonb and (jsonb_typeof(p_review->'clock') is distinct from 'string' or coalesce(p_review->>'clock','') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
 then raise exception 'invalid_series_review' using errcode='22023';end if;
 tid:=(s->>'id')::uuid;duration:=(p_review->>'duration')::integer;effort:=(p_review->>'effort')::smallint;
 if duration is not null and duration not between 1 and 1440 then raise exception 'invalid_duration' using errcode='22023';end if;
 days:=public._lifequest_routine_days(p_review->'days');
 if days is null or days is distinct from p_review->'days' then raise exception 'invalid_days' using errcode='22023';end if;
 select * into t from public.tasks where id=tid and user_id=uid and kind='routine' and archived_at is null for update;
 if not found or s is distinct from jsonb_build_object('id',t.id,'revision',t.offline_revision,'start',t.routine_start_date,
  'title',t.title,'effort',t.effort,'important',t.important,'duration',t.duration_min,'clock',t.schedule_time::text,
  'days',public._lifequest_routine_days(t.recurrence->'days')) then
  outcome:='series_changed';
 else
  -- Preserve seconds in legacy clocks when the displayed minute is unchanged.
  clock:=case when p_review->>'clock'=left(t.schedule_time::text,5) then t.schedule_time else (p_review->>'clock')::time end;
  outcome:=lifequest_private._calendar_base_edit_reviewed_routine_clock(tid,
   jsonb_build_object('title',t.title,'effort',t.effort,'important',t.important,'duration_min',t.duration_min,
      'days',public._lifequest_routine_days(t.recurrence->'days'),'clock',t.schedule_time::text),
   expected_zone,expected_today,p_review->>'title',effort,(p_review->>'important')::boolean,duration,days,clock);
  if outcome='stale' then outcome:='series_changed';end if;
 end if;
 result:=jsonb_build_object('owner_id',uid,'request_id',p_request_id,'outcome',outcome,'review',identity);
 if outcome='saved' then
  result:=result||jsonb_build_object('task_id',tid,'occurrence_id',null);
  perform public.log_event(p_request_id,'task_edited',jsonb_build_object('task_id',tid),'agenda',null);
 end if;
 insert into public.reviewed_task_creation_receipts(user_id,request_id,review,result) values(uid,p_request_id,identity,result);
 return result;
end;$$;
revoke all on function public.save_reviewed_task_creation(uuid,text,date,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_reviewed_task_creation(uuid,text,date,uuid,jsonb) to authenticated;
