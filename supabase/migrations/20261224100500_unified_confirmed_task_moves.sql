-- A reviewed metadata editor and the original reviewed move must share one
-- canonical history; no UI telemetry or retry can count as a postponement.
create function lifequest_private.record_confirmed_task_move(
 uid uuid,before_row public.task_occurrences,after_row public.task_occurrences
) returns void language plpgsql security definer set search_path='' as $$
declare last_done timestamptz;later boolean;move_count integer;
begin
 if uid is null or uid is distinct from auth.uid()
   or before_row.id is null or after_row.id is distinct from before_row.id
   or before_row.user_id is distinct from uid or after_row.user_id is distinct from uid
   or before_row.task_id is distinct from after_row.task_id then
   raise exception 'Canonical move did not preserve the occurrence' using errcode='40001';
 end if;
 if after_row.scheduled_at is not distinct from before_row.scheduled_at
   and after_row.occurrence_date is not distinct from before_row.occurrence_date then return;end if;
 perform lifequest_private.lock_calendar(uid);
 -- Day-only moves and first assignments are real calendar changes, but not
 -- evidence of a timed task being postponed. Do not infer motive.
 later:=before_row.scheduled_at is not null and after_row.scheduled_at is not null
   and after_row.scheduled_at>before_row.scheduled_at;
 select max(e.occurred_at) into last_done from public.occurrence_action_results a
   join public.events e on e.user_id=a.user_id and e.client_event_id=a.client_event_id and e.type='task_completed'
   where a.user_id=uid and a.action='complete' and a.occurrence_id=before_row.id;
 select count(*)::integer into move_count from public.events
   where user_id=uid and type='task_move_confirmed' and payload->>'occurrence_id'=before_row.id::text
   and payload->>'later'='true' and (last_done is null or occurred_at>last_done);
 if later then move_count:=move_count+1;end if;
 insert into public.events(user_id,client_event_id,type,payload,screen,occurred_at,received_at)
 values(uid,pg_catalog.gen_random_uuid(),'task_move_confirmed',
   pg_catalog.jsonb_build_object('task_id',after_row.task_id,'occurrence_id',after_row.id,
     'from',before_row.scheduled_at,'to',after_row.scheduled_at,
     'from_day',before_row.occurrence_date,'to_day',after_row.occurrence_date,
     'later',later,'later_count',move_count),'agenda',public._now(),clock_timestamp());
end;$$;
revoke all on function lifequest_private.record_confirmed_task_move(uuid,public.task_occurrences,public.task_occurrences)
 from public,anon,authenticated,service_role;

create or replace function lifequest_private._move_one_off_before_prior_guard(
 p_occurrence_id uuid,p_expected_at timestamptz,p_expected_duration integer,
 p_expected_day date,p_target_day date,p_time time,p_study_blocks jsonb default '[]'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();before_row public.task_occurrences%rowtype;after_row public.task_occurrences%rowtype;result jsonb;
begin
 if uid is null then raise exception 'Authentication required' using errcode='28000'; end if;
 perform lifequest_private.lock_calendar(uid);
 select * into before_row from public.task_occurrences where user_id=uid and id=p_occurrence_id;
 result:=lifequest_private._move_one_off_with_calendar_checks(p_occurrence_id,p_expected_at,p_expected_duration,p_expected_day,p_target_day,p_time,p_study_blocks);
 if result->>'outcome' is distinct from 'moved' or before_row.id is null then return result; end if;
 select * into after_row from public.task_occurrences where user_id=uid and id=p_occurrence_id;
 if after_row.id is null or after_row.scheduled_at is null then
   raise exception 'Canonical move did not preserve the occurrence' using errcode='40001';
 end if;
 perform lifequest_private.record_confirmed_task_move(uid,before_row,after_row);
 return result;
end;$$;
revoke all on function lifequest_private._move_one_off_before_prior_guard(uuid,timestamptz,integer,date,date,time,jsonb)
 from public,anon,authenticated,service_role;

alter function public.save_reviewed_one_off_edit(uuid,text,date,uuid,jsonb,jsonb) set schema lifequest_private;
alter function lifequest_private.save_reviewed_one_off_edit(uuid,text,date,uuid,jsonb,jsonb) rename to _save_reviewed_one_off_edit_with_checks;
revoke all on function lifequest_private._save_reviewed_one_off_edit_with_checks(uuid,text,date,uuid,jsonb,jsonb)
 from public,anon,authenticated,service_role;

create function public.save_reviewed_one_off_edit(expected_owner uuid,expected_zone text,expected_today date,p_request_id uuid,
 p_source jsonb,p_change jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();oid uuid;before_row public.task_occurrences%rowtype;after_row public.task_occurrences%rowtype;result jsonb;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_source) is distinct from 'object' or jsonb_typeof(p_change) is distinct from 'object' then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 -- Existing save/cancel receipts are decided by the original exact identity
 -- checks. No source snapshot or additional event on a recovered request.
 if exists(select 1 from public.one_off_edit_receipts where user_id=uid and request_id=p_request_id) then
  return lifequest_private._save_reviewed_one_off_edit_with_checks(expected_owner,expected_zone,expected_today,p_request_id,p_source,p_change);
 end if;
 oid:=(p_source->>'id')::uuid;
 select * into before_row from public.task_occurrences where user_id=uid and id=oid;
 result:=lifequest_private._save_reviewed_one_off_edit_with_checks(expected_owner,expected_zone,expected_today,p_request_id,p_source,p_change);
 if result->>'outcome' is distinct from 'saved' then return result;end if;
 select * into after_row from public.task_occurrences where user_id=uid and id=oid;
 perform lifequest_private.record_confirmed_task_move(uid,before_row,after_row);
 return result;
end;$$;
revoke all on function public.save_reviewed_one_off_edit(uuid,text,date,uuid,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_reviewed_one_off_edit(uuid,text,date,uuid,jsonb,jsonb) to authenticated;
