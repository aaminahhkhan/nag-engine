-- Expand exact, owner-scoped saved-day reads from seven to thirty past dates.
-- The seven-day correction and carry windows are unchanged. This migration
-- does not rewrite any historical rows or progression.
create or replace function public.recovery_day_snapshot(expected_owner uuid,expected_zone text,requested_day date)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare uid uuid:=auth.uid();tz text;today date;now_at timestamptz;saved_rows jsonb;closed boolean;
begin
 if uid is null then raise exception 'authentication_required' using errcode='42501';end if;
 if uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
  raise exception 'calendar_changed' using errcode='22023';
 end if;
 now_at:=public._now();today:=(now_at at time zone tz)::date;
 if requested_day is null or requested_day not between today-30 and today-1 then raise exception 'day_outside_recovery' using errcode='22023';end if;
 select exists(select 1 from public.day_closures c where c.user_id=uid and c.date=requested_day) into closed;
 select coalesce(jsonb_agg(to_jsonb(s) order by s.id),'[]'::jsonb) into saved_rows from (
  select o.id,o.task_id,o.status::text as status,t.title,t.kind::text as kind,
   (t.id is null or t.archived_at is not null) as unavailable,
   r.target_day as carried_on,
   coalesce(requested_day>=today-7 and closed and r.source_occurrence_id is null and t.id is not null,false) as can_correct,
   c.revision as correction_revision,c.reported_status as corrected_status,c.review_day as corrected_on,
   t.effort,t.important,t.duration_min,
   coalesce(requested_day>=today-7 and closed and r.source_occurrence_id is null and coalesce(c.reported_status,o.status::text)='pending' and t.kind='one_off' and t.archived_at is null
    and o.status='pending' and o.xp_awarded=0 and o.coins_awarded=0 and o.completed_at is null
    and not exists(select 1 from public.task_occurrences other where other.user_id=uid and other.task_id=o.task_id and other.id<>o.id)
    and not exists(select 1 from public.day_closures d where d.user_id=uid and d.date=today),false) as can_carry
  from public.task_occurrences o
  left join public.tasks t on t.id=o.task_id and t.user_id=uid
  left join public.task_carry_forward_receipts r on r.source_occurrence_id=o.id and r.user_id=uid
  left join lateral (select h.revision,h.reported_status,h.review_day from public.task_history_corrections h
   where h.user_id=uid and h.occurrence_id=o.id order by h.revision desc limit 1) c on true
  where o.user_id=uid and o.occurrence_date=requested_day order by o.id limit 1001
 ) s;
 if jsonb_array_length(saved_rows)>1000 then raise exception 'recovery_too_many_records' using errcode='22023';end if;
 return jsonb_build_object('owner_id',uid,'profile_day',today,'profile_timezone',tz,'day',requested_day,'closed',closed,'rows',saved_rows);
end;$$;
revoke all on function public.recovery_day_snapshot(uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.recovery_day_snapshot(uuid,text,date) to authenticated;
