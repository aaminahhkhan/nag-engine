-- A recorded prayer promise is historical evidence, not a judgment of faith.
-- An explicit corrected evidence review can neutralize only the original
-- actual Trust change once. It never adds new credit or a fresh penalty.
create table public.prayer_promise_corrections(
 id uuid primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 promise_id uuid not null,
 result_id uuid not null unique references public.promise_results(id) on delete cascade,
 result_date date not null,
 review_day date not null,
 review_zone text not null,
 original_result text not null check(original_result in ('kept','broken')),
 original_trust_delta integer not null check(original_trust_delta between -100 and 100),
 result text not null check(result in ('kept','broken') and result<>original_result),
 trust_delta integer not null,
 created_at timestamptz not null,
 foreign key(promise_id,user_id) references public.promises(id,user_id) on delete cascade,
 check((original_result='kept' and original_trust_delta>=0 and trust_delta between -original_trust_delta and 0)
   or (original_result='broken' and original_trust_delta<=0 and trust_delta between 0 and -original_trust_delta))
);
alter table public.prayer_promise_corrections enable row level security;
create policy prayer_promise_corrections_read_own on public.prayer_promise_corrections for select to authenticated using(auth.uid()=user_id);
revoke all on public.prayer_promise_corrections from public,anon,authenticated;
grant select on public.prayer_promise_corrections to authenticated;
grant all on public.prayer_promise_corrections to service_role;
create index prayer_promise_corrections_owner_day on public.prayer_promise_corrections(user_id,result_date);

create function lifequest_private.prayer_promise_current_evidence(uid uuid,p public.promises,day date,now_at timestamptz)
returns text language plpgsql stable set search_path='' as $$
declare total integer; done integer; last_end timestamptz;
begin
 if p.user_id is distinct from uid or p.check_type<>'prayer_linked' then return null;end if;
 if not exists(select 1 from public.profiles x where x.user_id=uid and coalesce(x.prayer_location->>'enabled','true')='true') then return null;end if;
 if p.params->>'prayer_goal'='selected' then
  return lifequest_private.selected_prayer_promise_evidence(uid,p.params,p.starts_at,day,now_at);
 end if;
 select count(*)::integer,count(*) filter(where status='done')::integer,max(window_end) into total,done,last_end
 from public.prayer_occurrences where user_id=uid and occurrence_date=day;
 if total<>5 or last_end is null or last_end>now_at then return null;end if;
 return case when done=5 then 'kept' else 'broken' end;
end;$$;
revoke all on function lifequest_private.prayer_promise_current_evidence(uuid,public.promises,date,timestamptz) from public,anon,authenticated,service_role;

create function public.review_prayer_promise_evidence(expected_owner uuid,expected_zone text,expected_day date,
 expected_promise uuid,expected_result_id uuid,expected_result text,expected_delta integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); tz text; now_at timestamptz:=public._now(); p public.promises%rowtype; r public.promise_results%rowtype; observed text;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or (now_at at time zone tz)::date is distinct from expected_day
 then raise exception 'calendar_changed' using errcode='22023';end if;
 select * into p from public.promises where id=expected_promise and user_id=uid;
 if not found or p.check_type<>'prayer_linked' then raise exception 'prayer_promise_required' using errcode='22023';end if;
 select * into r from public.promise_results where id=expected_result_id and user_id=uid and promise_id=p.id;
 if not found or r.result is distinct from expected_result or r.trust_delta is distinct from expected_delta or r.result_date>expected_day
  or r.trust_delta not between -100 and 100 or (r.result='kept' and r.trust_delta<0) or (r.result='broken' and r.trust_delta>0)
 then raise exception 'result_changed' using errcode='22023';end if;
 observed:=lifequest_private.prayer_promise_current_evidence(uid,p,r.result_date,now_at);
 return jsonb_build_object('owner_id',uid,'promise_id',p.id,'result_id',r.id,'result_date',r.result_date,
  'original_result',r.result,'original_trust_delta',r.trust_delta,'observed_result',observed,
  'already_corrected',exists(select 1 from public.prayer_promise_corrections c where c.user_id=uid and c.result_id=r.id),
  'max_compensation',case when observed is not null and observed<>r.result then -r.trust_delta else 0 end);
end;$$;
revoke all on function public.review_prayer_promise_evidence(uuid,text,date,uuid,uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.review_prayer_promise_evidence(uuid,text,date,uuid,uuid,text,integer) to authenticated;

create function public.correct_prayer_promise_evidence(expected_owner uuid,expected_zone text,expected_day date,
 expected_promise uuid,expected_result_id uuid,expected_result text,expected_delta integer,expected_observed text,request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); saved public.prayer_promise_corrections%rowtype; review jsonb; compensation integer; applied integer:=0;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if request_id is null or expected_observed is null or expected_observed not in ('kept','broken')
 then raise exception 'invalid_review' using errcode='22023';end if;
 perform lifequest_private.lock_calendar(uid);
 select * into saved from public.prayer_promise_corrections c where c.user_id=uid and c.id=request_id;
 if found then
  if saved.review_day is distinct from expected_day or saved.review_zone is distinct from expected_zone or saved.promise_id is distinct from expected_promise
   or saved.result_id is distinct from expected_result_id or saved.original_result is distinct from expected_result
   or saved.original_trust_delta is distinct from expected_delta or saved.result is distinct from expected_observed
  then raise exception 'review_request_reused' using errcode='22023';end if;
  return to_jsonb(saved);
 end if;
 review:=public.review_prayer_promise_evidence(uid,expected_zone,expected_day,expected_promise,expected_result_id,expected_result,expected_delta);
 if review->>'already_corrected'='true' then raise exception 'already_corrected' using errcode='22023';end if;
 if review->>'observed_result' is distinct from expected_observed or expected_observed=expected_result
 then raise exception 'evidence_changed' using errcode='22023';end if;
 compensation:=(review->>'max_compensation')::integer;
 if compensation<>0 then
  applied:=coalesce((public.adjust_trust(uid,compensation,'prayer_promise_correction','promise_result',expected_result_id)->>'trust_delta')::integer,0);
 end if;
 insert into public.prayer_promise_corrections(id,user_id,promise_id,result_id,result_date,review_day,review_zone,original_result,original_trust_delta,result,trust_delta,created_at)
 values(request_id,uid,expected_promise,expected_result_id,(review->>'result_date')::date,expected_day,expected_zone,expected_result,expected_delta,expected_observed,applied,public._now())
 returning * into saved;
 return to_jsonb(saved);
end;$$;
revoke all on function public.correct_prayer_promise_evidence(uuid,text,date,uuid,uuid,text,integer,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.correct_prayer_promise_evidence(uuid,text,date,uuid,uuid,text,integer,text,uuid) to authenticated;
