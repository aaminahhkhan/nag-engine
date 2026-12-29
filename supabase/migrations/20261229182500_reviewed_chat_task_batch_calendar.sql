-- New clients pin the profile day and timezone at the moment a review is
-- created. Legacy recovery bytes carry no calendar: allow a receipt check,
-- never a new write. The original three-argument endpoint stays compatible.
create function public.create_chat_task_batch(
  p_expected_owner uuid,p_request_id uuid,p_rows jsonb,
  p_expected_zone text,p_expected_day date
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  prior public.chat_task_batch_receipts%rowtype;
begin
  if uid is null or uid is distinct from p_expected_owner then
    raise exception 'Authentication required for this review' using errcode='28000';
  end if;
  if p_request_id is null or p_rows is null or jsonb_typeof(p_rows) is distinct from 'array'
    or jsonb_array_length(p_rows) not between 1 and 8 then
    raise exception 'A reviewed task list is required' using errcode='22023';
  end if;
  -- Same calendar-before-request order as the existing endpoint. No stale
  -- profile update can race with the assertion or the canonical creation.
  perform lifequest_private.lock_calendar(uid);
  select * into prior from public.chat_task_batch_receipts where user_id=uid and request_id=p_request_id;
  if found then
    if prior.request_fingerprint is distinct from pg_catalog.sha256(pg_catalog.convert_to(p_rows::text,'UTF8')) then
      raise exception 'This request ID belongs to a different review' using errcode='22023';
    end if;
    return jsonb_build_object('task_ids',prior.result_ids,'created',false);
  end if;
  if p_expected_zone is null or p_expected_day is null then
    raise exception 'The saved task batch has no verified calendar. Review the tasks again.' using errcode='40001';
  end if;
  perform lifequest_private.assert_reviewed_calendar(uid,p_expected_zone,p_expected_day);
  return lifequest_private._calendar_base_create_chat_task_batch(p_expected_owner,p_request_id,p_rows);
end;$$;
revoke all on function public.create_chat_task_batch(uuid,uuid,jsonb,text,date) from public,anon,authenticated,service_role;
grant execute on function public.create_chat_task_batch(uuid,uuid,jsonb,text,date) to authenticated;
