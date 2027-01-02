-- One read-only stable statement for several explicitly selected free days.
-- This does not create task occurrences, reserve time remotely or enable alarms.
create function public.multi_day_study_slot_snapshot(expected_owner uuid, expected_zone text, expected_day date, target_days date[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); target date; snapshots jsonb:='[]'; snapshot jsonb; checked_at timestamptz;
begin
 if uid is null or uid is distinct from expected_owner then raise exception 'account_changed' using errcode='42501';end if;
 perform lifequest_private.assert_reviewed_calendar(uid,expected_zone,expected_day);
 if target_days is null or cardinality(target_days) not between 2 and 7
   or array_ndims(target_days)<>1
   or (select count(distinct d) from unnest(target_days) d)<>cardinality(target_days)
   or exists(select 1 from unnest(target_days) d where d is null or not isfinite(d) or d not between expected_day and expected_day+6)
 then raise exception 'invalid_selected_days' using errcode='22023';end if;
 for target in select d from unnest(target_days) d order by d loop
  snapshot:=case when target=expected_day then public.study_slot_snapshot(expected_owner,expected_zone,expected_day)
    else public.future_study_slot_snapshot(expected_owner,expected_zone,expected_day,target) end;
  snapshots:=snapshots||jsonb_build_array(snapshot);
 end loop;
 -- _now() uses the actual clock. Use the end of the one stable read
 -- for every date so the client can reject stale/past selected clocks.
 checked_at:=public._now();
 if (checked_at at time zone expected_zone)::date is distinct from expected_day then raise exception 'calendar_changed' using errcode='22023';end if;
 select jsonb_agg(jsonb_set(v,'{at}',to_jsonb(checked_at)) order by ord)
 into snapshots from jsonb_array_elements(snapshots) with ordinality x(v,ord);
 return jsonb_build_object('owner_id',uid,'today',expected_day,'zone',expected_zone,'snapshots',snapshots);
end;$$;
revoke all on function public.multi_day_study_slot_snapshot(uuid,text,date,date[]) from public,anon,authenticated,service_role;
grant execute on function public.multi_day_study_slot_snapshot(uuid,text,date,date[]) to authenticated;
