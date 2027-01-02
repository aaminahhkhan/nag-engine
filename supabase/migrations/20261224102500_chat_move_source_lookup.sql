-- Explicit exact-name lookup for a user-requested task move. No fuzzy or
-- global task search, mutation, implicit materialization or private data.
create index tasks_chat_move_exact_title_idx on public.tasks
 (user_id,(lower(btrim(regexp_replace(title,'[[:space:]]+',' ','g')))))
 where kind='one_off' and archived_at is null;
create function public.review_chat_move_sources(expected_owner uuid,expected_zone text,expected_today date,
 p_title text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;normalized text;matches jsonb;n integer;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 if p_title is null or length(p_title)>120 then raise exception 'invalid_title' using errcode='22023';end if;
 normalized:=lower(btrim(regexp_replace(p_title,'[[:space:]]+',' ','g')));
 if length(btrim(normalized))=0 then raise exception 'invalid_title' using errcode='22023';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
   raise exception 'calendar_changed' using errcode='22023';end if;
 today:=(public._now() at time zone tz)::date;
 if today is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 select count(*)::int,coalesce(jsonb_agg(lifequest_private.one_off_edit_source(uid,q.id) order by q.occurrence_date,q.id),'[]'::jsonb)
 into n,matches from (
   select o.id,o.occurrence_date from public.task_occurrences o
     join public.tasks t on t.id=o.task_id and t.user_id=uid
     where o.user_id=uid and o.status='pending' and o.occurrence_date between today and today+365
       and t.kind='one_off' and t.archived_at is null
       and lower(btrim(regexp_replace(t.title,'[[:space:]]+',' ','g')))=normalized
     order by o.occurrence_date,o.id limit 13
 ) q;
 return jsonb_build_object('owner_id',uid,'today',today,'zone',tz,'title',p_title,
    'outcome',case when n>12 then 'too_many' else 'review' end,
    'sources',case when n>12 then '[]'::jsonb else matches end);
end;$$;
revoke all on function public.review_chat_move_sources(uuid,text,date,text) from public,anon,authenticated,service_role;
grant execute on function public.review_chat_move_sources(uuid,text,date,text) to authenticated;
