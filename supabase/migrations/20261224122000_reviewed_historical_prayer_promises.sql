-- Explicit older prayer history: saved marks, not inferred worship or new Trust.
create function lifequest_private.missed_prayer_promise_candidate(uid uuid,tz text,today date,pid uuid,period_end date)
returns jsonb language plpgsql stable set search_path='' as $$
declare p public.promises%rowtype; row public.prayer_occurrences%rowtype;
 names text[]; item text; rule text; previous_end timestamptz; marks jsonb:='[]'; now_at timestamptz:=public._now();
begin
 if period_end is null or not isfinite(period_end) or period_end not between today-30 and today-2 then return null;end if;
 select * into p from public.promises where user_id=uid and id=pid and status='active' and check_type='prayer_linked';
 if not found or p.starts_at is null then return null;end if;
 if not exists(select 1 from public.profiles where user_id=uid and coalesce(prayer_location->>'enabled','true')='true') then return null;end if;
 if exists(select 1 from public.promise_results r join public.promises other on other.id=r.promise_id and other.user_id=uid
  where r.user_id=uid and r.result_date=period_end and other.check_type='prayer_linked') then return null;end if;
 if p.params='{}'::jsonb then names:=array['fajr','dhuhr','asr','maghrib','isha'];rule:='all_prayers';
 elsif p.params->>'prayer_goal'='selected' and p.params->>'prayer' in ('fajr','dhuhr','asr','maghrib','isha') and p.params->>'timing' in ('marked','in_window') then
  names:=array[p.params->>'prayer'];rule:=p.params->>'timing';
 else return null;end if;
 foreach item in array names loop
  select * into row from public.prayer_occurrences where user_id=uid and occurrence_date=period_end and prayer=item;
  if not found or row.status<>'done' or row.marked_at is null or row.within_window is null
    or (row.window_start at time zone tz)::date<>period_end
    or (row.window_end at time zone tz)::date>period_end+1
    or row.window_end<=row.window_start or row.window_end>now_at
    or row.window_start<p.starts_at or row.marked_at<row.window_start or row.marked_at>now_at
    or (p.ends_at is not null and (row.window_end>p.ends_at or row.marked_at>p.ends_at))
    or (previous_end is not null and row.window_start<previous_end)
    or row.within_window is distinct from (row.marked_at<=row.window_end)
    or (rule='in_window' and not row.within_window) then return null;end if;
  previous_end:=row.window_end;
  marks:=marks||jsonb_build_array(jsonb_build_object('occurrence_id',row.id,'prayer',row.prayer,
   'window_start',row.window_start,'window_end',row.window_end,'marked_at',row.marked_at,'within_window',row.within_window));
 end loop;
 return jsonb_build_object('kind','prayer_period','owner_id',uid,'promise_id',pid,'review_day',today,'zone',tz,
  'source_start',period_end,'source_day',period_end,'rule',rule,'target',cardinality(names),'completed',cardinality(names),
  'contract_start',p.starts_at,'contract_end',p.ends_at,'marks',marks);
end;$$;
revoke all on function lifequest_private.missed_prayer_promise_candidate(uuid,text,date,uuid,date) from public,anon,authenticated,service_role;

create function public.list_missed_prayer_promise_dates(expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); candidate jsonb; items jsonb:='[]';source date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 if not exists(select 1 from public.promises where user_id=uid and id=expected_promise) then raise exception 'promise_not_found' using errcode='42501';end if;
 -- Only actual saved prayer dates with elapsed relevant windows can produce a candidate.
 for source in select distinct occurrence_date from public.prayer_occurrences where user_id=uid and occurrence_date between expected_day-30 and expected_day-2 order by occurrence_date desc
 loop
  candidate:=lifequest_private.missed_prayer_promise_candidate(uid,expected_zone,expected_day,expected_promise,source);
  if candidate is not null then
   items:=items||jsonb_build_array(jsonb_build_object('source_start',candidate->'source_start','source_day',candidate->'source_day',
   'rule',candidate->'rule','target',candidate->'target','completed',candidate->'completed'));
  end if;
 end loop;
 return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'today',expected_day,'zone',expected_zone,'dates',items);
end;$$;
revoke all on function public.list_missed_prayer_promise_dates(uuid,text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.list_missed_prayer_promise_dates(uuid,text,date,uuid) to authenticated;

create function public.review_missed_prayer_promise(expected_owner uuid,expected_zone text,expected_day date,expected_promise uuid,p_source_day date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 if not exists(select 1 from public.promises where user_id=uid and id=expected_promise) then raise exception 'promise_not_found' using errcode='42501';end if;
 return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'today',expected_day,'zone',expected_zone,
  'source_day',p_source_day,'candidate',lifequest_private.missed_prayer_promise_candidate(uid,expected_zone,expected_day,expected_promise,p_source_day));
end;$$;
revoke all on function public.review_missed_prayer_promise(uuid,text,date,uuid,date) from public,anon,authenticated,service_role;
grant execute on function public.review_missed_prayer_promise(uuid,text,date,uuid,date) to authenticated;

create function public.confirm_missed_prayer_promise(expected_owner uuid,expected_zone text,expected_day date,
 expected_promise uuid,p_request_id uuid,p_evidence jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();candidate jsonb;saved public.promise_results%rowtype;source date;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_request_id is null or jsonb_typeof(p_evidence) is distinct from 'object' or p_evidence->>'kind' is distinct from 'prayer_period'
   or coalesce(p_evidence->>'source_day','') !~ '^\d{4}-\d{2}-\d{2}$' or octet_length(p_evidence::text)>100000 then
  raise exception 'review_required' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into saved from public.promise_results where user_id=uid and id=p_request_id;
 if found then
  if saved.promise_id is distinct from expected_promise or saved.recovery_evidence is distinct from p_evidence
    or p_evidence->>'review_day' is distinct from expected_day::text or p_evidence->>'zone' is distinct from expected_zone
  then raise exception 'request_identity_changed' using errcode='23505';end if;
  return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'request_id',p_request_id,'outcome','saved','result',to_jsonb(saved));
 end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 source:=(p_evidence->>'source_day')::date;
 candidate:=lifequest_private.missed_prayer_promise_candidate(uid,expected_zone,expected_day,expected_promise,source);
 if candidate is null or candidate is distinct from p_evidence then
  return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'request_id',p_request_id,'outcome','changed');end if;
 insert into public.promise_results(id,user_id,promise_id,result_date,result,trust_delta,recovery_evidence)
 values(p_request_id,uid,expected_promise,source,'kept',0,candidate) returning * into saved;
 return jsonb_build_object('owner_id',uid,'promise_id',expected_promise,'request_id',p_request_id,'outcome','saved','result',to_jsonb(saved));
end;$$;
revoke all on function public.confirm_missed_prayer_promise(uuid,text,date,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.confirm_missed_prayer_promise(uuid,text,date,uuid,uuid,jsonb) to authenticated;
