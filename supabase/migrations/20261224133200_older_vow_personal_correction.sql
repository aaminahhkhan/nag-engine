-- A past self-reported vow can be corrected once for personal history only.
-- Never retroactively award or debit Trust, Coins, XP, streaks or game state.
-- Old same-day receipts and their existing bounded-credit reversal stay intact.
alter table public.vow_result_corrections add column personal_review_day date;
alter table public.vow_result_corrections add constraint vow_past_personal_review_guard
 check(personal_review_day is null or (personal_review_day>result_date and personal_review_day<=result_date+30 and trust_delta=0));

create function public.correct_older_vow_result(expected_owner uuid,expected_zone text,expected_day date,
 expected_promise uuid,expected_result_id uuid,expected_source_day date,expected_result text,expected_delta integer,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();p public.promises%rowtype;r public.promise_results%rowtype;saved public.vow_result_corrections%rowtype;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if request_id is null or expected_result_id is null or expected_promise is null or expected_day is null or expected_source_day is null
  or not isfinite(expected_day) or not isfinite(expected_source_day) or expected_zone is null
  or expected_result is null or expected_result not in ('kept','broken') or expected_delta is null or expected_delta not between 0 and 1
  or (expected_result='broken' and expected_delta<>0) then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into saved from public.vow_result_corrections where user_id=uid and id=request_id;
 if found then
  if saved.promise_id is distinct from expected_promise or saved.result_id is distinct from expected_result_id
    or saved.result_date is distinct from expected_source_day or saved.personal_review_day is distinct from expected_day
    or saved.review_zone is distinct from expected_zone or saved.original_result is distinct from expected_result
    or saved.original_trust_delta is distinct from expected_delta or saved.trust_delta<>0
  then raise exception 'review_request_reused' using errcode='22023';end if;
  return to_jsonb(saved);
 end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 if expected_source_day not between expected_day-30 and expected_day-1 then raise exception 'older_date_required' using errcode='22023';end if;
 select * into p from public.promises where user_id=uid and id=expected_promise and check_type='vow';
 if not found then raise exception 'vow_required' using errcode='42501';end if;
 select * into r from public.promise_results where user_id=uid and promise_id=p.id and id=expected_result_id;
 if not found or r.result_date is distinct from expected_source_day or r.result is distinct from expected_result or r.trust_delta is distinct from expected_delta
 then raise exception 'result_changed' using errcode='22023';end if;
 if exists(select 1 from public.vow_result_corrections where user_id=uid and result_id=r.id) then raise exception 'already_corrected' using errcode='22023';end if;
 insert into public.vow_result_corrections(id,user_id,promise_id,result_id,result_date,review_zone,original_result,original_trust_delta,result,trust_delta,created_at,personal_review_day)
 values(request_id,uid,p.id,r.id,r.result_date,expected_zone,r.result,r.trust_delta,case when r.result='kept' then 'broken' else 'kept' end,0,public._now(),expected_day) returning * into saved;
 return to_jsonb(saved);
end;$$;
revoke all on function public.correct_older_vow_result(uuid,text,date,uuid,uuid,date,text,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.correct_older_vow_result(uuid,text,date,uuid,uuid,date,text,integer,uuid) to authenticated;

-- A past personal receipt cannot be replayed as a same-day game correction.
create or replace function public.correct_vow_result(expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid,expected_result_id uuid,expected_result text,expected_delta integer,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tz text; now_at timestamptz; p public.promises%rowtype; r public.promise_results%rowtype; saved public.vow_result_corrections%rowtype; reversal integer:=0; next_result text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if request_id is null or expected_result_id is null or expected_promise is null or expected_day is null or expected_zone is null
  or expected_result is null or expected_result not in ('kept','broken') or expected_delta is null or expected_delta not between 0 and 1 then
  raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into saved from public.vow_result_corrections c where c.user_id=uid and c.id=request_id;
 if found then
  if saved.personal_review_day is not null or saved.promise_id is distinct from expected_promise or saved.result_id is distinct from expected_result_id or saved.result_date is distinct from expected_day
   or saved.review_zone is distinct from expected_zone or saved.original_result is distinct from expected_result or saved.original_trust_delta is distinct from expected_delta then
   raise exception 'review_request_reused' using errcode='22023';end if;
  return to_jsonb(saved);
 end if;
 now_at:=public._now();
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or (now_at at time zone tz)::date is distinct from expected_day then
  raise exception 'calendar_changed' using errcode='22023';end if;
 select * into p from public.promises where id=expected_promise and user_id=uid for update;
 if not found or p.check_type<>'vow' or p.status<>'active' then raise exception 'active_vow_required' using errcode='22023';end if;
 select * into r from public.promise_results where id=expected_result_id and user_id=uid and promise_id=p.id and result_date=expected_day;
 if not found or r.result is distinct from expected_result or r.trust_delta is distinct from expected_delta then
  raise exception 'result_changed' using errcode='22023';end if;
 if exists(select 1 from public.vow_result_corrections c where c.result_id=r.id) then raise exception 'already_corrected' using errcode='22023';end if;
 next_result:=case r.result when 'kept' then 'broken' else 'kept' end;
 if r.result='kept' and r.trust_delta=1 then
  -- Do not debit a point unless the original canonical paid receipt exists.
  if not exists(select 1 from public.trust_ledger l where l.user_id=uid and l.reason='vow_checkin' and l.ref_id=p.id and l.delta=1
    and (l.created_at at time zone tz)::date=expected_day) then raise exception 'unverified_trust_receipt' using errcode='22023';end if;
  reversal:=coalesce((public.adjust_trust(uid,-1,'vow_correction','promise',p.id)->>'trust_delta')::integer,0);
 end if;
 insert into public.vow_result_corrections(id,user_id,promise_id,result_id,result_date,review_zone,original_result,original_trust_delta,result,trust_delta,created_at)
 values(request_id,uid,p.id,r.id,expected_day,tz,r.result,r.trust_delta,next_result,reversal,now_at) returning * into saved;
 return to_jsonb(saved);
end;$$;
