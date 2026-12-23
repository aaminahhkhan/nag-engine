-- Background refresh is allowed to create dated records and settle past days.
-- A delayed request from a previous account/profile clock must not mutate the
-- newly signed-in account. Keep existing signatures for older clients.
create function lifequest_private.guard_refresh_calendar(expected_owner uuid,expected_zone text,expected_today date)
returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();tz text;
begin
 if uid is null or uid is distinct from expected_owner then
  raise exception 'account_changed' using errcode='42501';
 end if;
 perform lifequest_private.lock_calendar(uid);
 select timezone into tz from public.profiles where user_id=uid;
 if tz is null or tz is distinct from expected_zone or not exists(select 1 from pg_catalog.pg_timezone_names where name=tz) then
  raise exception 'calendar_changed' using errcode='22023';
 end if;
 if (public._now() at time zone tz)::date is distinct from expected_today then
  raise exception 'calendar_changed' using errcode='22023';
 end if;
end;
$$;
revoke all on function lifequest_private.guard_refresh_calendar(uuid,text,date) from public,anon,authenticated,service_role;

create function public.ensure_occurrences(p_date date,expected_owner uuid,expected_zone text,expected_today date)
returns integer language plpgsql security definer set search_path='' as $$
begin
 perform lifequest_private.guard_refresh_calendar(expected_owner,expected_zone,expected_today);
 if p_date is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 return public.ensure_occurrences(p_date);
end;
$$;
revoke all on function public.ensure_occurrences(date,uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.ensure_occurrences(date,uuid,text,date) to authenticated;

create function public.prepare_routine_week(p_date date,expected_owner uuid,expected_zone text,expected_today date)
returns integer language plpgsql security definer set search_path='' as $$
begin
 perform lifequest_private.guard_refresh_calendar(expected_owner,expected_zone,expected_today);
 if p_date is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 return public.prepare_routine_week(p_date);
end;
$$;
revoke all on function public.prepare_routine_week(date,uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.prepare_routine_week(date,uuid,text,date) to authenticated;

create function public.ensure_prayer_occurrences(p_date date,expected_owner uuid,expected_zone text,expected_today date)
returns integer language plpgsql security definer set search_path='' as $$
begin
 perform lifequest_private.guard_refresh_calendar(expected_owner,expected_zone,expected_today);
 if p_date is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 return public.ensure_prayer_occurrences(p_date);
end;
$$;
revoke all on function public.ensure_prayer_occurrences(date,uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.ensure_prayer_occurrences(date,uuid,text,date) to authenticated;

create function public.evaluate_promises(p_date date,expected_owner uuid,expected_zone text,expected_today date)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform lifequest_private.guard_refresh_calendar(expected_owner,expected_zone,expected_today);
 if p_date is distinct from expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 return public.evaluate_promises(p_date);
end;
$$;
revoke all on function public.evaluate_promises(date,uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.evaluate_promises(date,uuid,text,date) to authenticated;

create function public.close_day(p_date date,expected_owner uuid,expected_zone text,expected_today date)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform lifequest_private.guard_refresh_calendar(expected_owner,expected_zone,expected_today);
 if p_date is null or p_date < expected_today-7 or p_date >= expected_today then raise exception 'calendar_changed' using errcode='22023';end if;
 return public.close_day(p_date);
end;
$$;
revoke all on function public.close_day(date,uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.close_day(date,uuid,text,date) to authenticated;

