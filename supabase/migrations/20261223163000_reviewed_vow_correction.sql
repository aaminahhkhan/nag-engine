-- A self-reported vow can be corrected once on its own profile day.
-- An original result remains immutable; a correction can undo a credited
-- point, never create a new award or penalize a previously uncredited vow.
create table public.vow_result_corrections(
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 promise_id uuid not null,
 result_id uuid not null unique references public.promise_results(id) on delete cascade,
 result_date date not null,
 review_zone text not null,
 original_result text not null check(original_result in ('kept','broken')),
 original_trust_delta integer not null check(original_trust_delta between 0 and 1 and (original_result='kept' or original_trust_delta=0)),
 result text not null check(result in ('kept','broken') and result<>original_result),
 trust_delta integer not null check(trust_delta between -1 and 0),
 created_at timestamptz not null,
 foreign key(promise_id,user_id) references public.promises(id,user_id) on delete cascade,
 unique(user_id,id)
);
alter table public.vow_result_corrections enable row level security;
create policy vow_corrections_read_own on public.vow_result_corrections for select to authenticated using(auth.uid()=user_id);
revoke all on public.vow_result_corrections from public,anon,authenticated;
grant select on public.vow_result_corrections to authenticated;
grant all on public.vow_result_corrections to service_role;
create index vow_corrections_owner_day on public.vow_result_corrections(user_id,result_date);
create function public.correct_vow_result(expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid,expected_result_id uuid,expected_result text,expected_delta integer,request_id uuid)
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
  if saved.promise_id is distinct from expected_promise or saved.result_id is distinct from expected_result_id or saved.result_date is distinct from expected_day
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
revoke all on function public.correct_vow_result(uuid,text,date,uuid,uuid,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.correct_vow_result(uuid,text,date,uuid,uuid,text,integer,uuid) to authenticated;

-- A delayed old-screen tap must never record a vow on a different account/day.
create function public.reviewed_vow_checkin(expected_owner uuid,expected_zone text,expected_day date,p_promise_id uuid,p_kept boolean,p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 perform lifequest_private.lock_calendar(uid);
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or (public._now() at time zone tz)::date is distinct from expected_day then raise exception 'calendar_changed' using errcode='22023';end if;
 if p_kept is null or p_client_event_id is null then raise exception 'invalid_checkin' using errcode='22023';end if;
 if exists(select 1 from public.events e where e.user_id=uid and e.client_event_id=p_client_event_id and
  (e.type<>'vow_checked_in' or e.payload->>'promise_id' is distinct from p_promise_id::text or e.payload->>'kept' is distinct from p_kept::text or (e.occurred_at at time zone tz)::date is distinct from expected_day)) then
  raise exception 'checkin_request_reused' using errcode='22023';end if;
 return public.vow_checkin(p_promise_id,p_kept,p_client_event_id);
end;$$;
revoke all on function public.reviewed_vow_checkin(uuid,text,date,uuid,boolean,uuid) from public,anon,authenticated;
grant execute on function public.reviewed_vow_checkin(uuid,text,date,uuid,boolean,uuid) to authenticated;
