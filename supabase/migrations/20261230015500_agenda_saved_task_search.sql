-- Owner-scoped literal search of saved task occurrences. Reuse the exact
-- existing read contract for X; no projection, write or new data grant.
create function public.agenda_saved_task_search(expected_owner uuid,expected_zone text,expected_today date,
 p_title text,start_day date,end_day date,p_match text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;normalized text;matches jsonb;n integer;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_title is null or length(p_title)>120 then raise exception 'invalid_title' using errcode='22023';end if;
 normalized:=lower(btrim(regexp_replace(p_title,'[[:space:]]+',' ','g')));
 if p_match is null or p_match not in ('exact','contains') or normalized='' or (p_match='contains' and char_length(normalized)<2) then raise exception 'invalid_title' using errcode='22023';end if;
 select p.timezone into tz from public.profiles p where p.user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
  raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today or start_day is null or end_day is null or not isfinite(start_day) or not isfinite(end_day)
  or start_day not between today-30 and today+365 or end_day not between start_day and today+365 then
  raise exception 'calendar_changed' using errcode='22023';end if;
 select count(*)::int,coalesce(jsonb_agg(to_jsonb(s) order by s."day",s.id),'[]'::jsonb) into n,matches from (
  select o.id,o.task_id,o.occurrence_date as "day",t.title,t.kind::text as kind,o.status::text as status,
   (t.archived_at is not null) as archived,t.important,t.duration_min as minutes,
   left(o.planned_clock::text,5) as clock,o.scheduled_at as "at",
   c.reported_status as corrected_status,r.target_day as carried_on
  from public.task_occurrences o join public.tasks t on t.id=o.task_id and t.user_id=uid
  left join public.task_carry_forward_receipts r on r.source_occurrence_id=o.id and r.user_id=uid
  left join lateral (select h.reported_status from public.task_history_corrections h
    where h.user_id=uid and h.occurrence_id=o.id order by h.revision desc limit 1) c on true
  where o.user_id=uid and o.occurrence_date between start_day and end_day
   and (t.archived_at is null or o.occurrence_date<today)
   and case when p_match='exact' then lower(btrim(regexp_replace(t.title,'[[:space:]]+',' ','g')))=normalized
     else strpos(lower(btrim(regexp_replace(t.title,'[[:space:]]+',' ','g'))),normalized)>0 end
  order by o.occurrence_date,o.id limit 25
 ) s;
 return jsonb_build_object('owner_id',uid,'today',today,'zone',tz,'title',p_title,
   'start',start_day,'end',end_day,'match',p_match,'outcome',case when n>24 then 'too_many' else 'found' end,
   'rows',case when n>24 then '[]'::jsonb else matches end);
end;$$;
revoke all on function public.agenda_saved_task_search(uuid,text,date,text,date,date,text) from public,anon,authenticated,service_role;
grant execute on function public.agenda_saved_task_search(uuid,text,date,text,date,date,text) to authenticated;

-- Preserve the original exact X lookup signature, permissions and JSON shape.
create or replace function public.chat_saved_task_lookup(expected_owner uuid,expected_zone text,expected_today date,
 p_title text,start_day date,end_day date)
returns jsonb language sql stable security invoker set search_path='' as $$
 select public.agenda_saved_task_search(expected_owner,expected_zone,expected_today,p_title,start_day,end_day,'exact') - 'match';
$$;
