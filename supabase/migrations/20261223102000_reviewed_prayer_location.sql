-- Reviewed prayer setup. Existing prayer occurrences/ledgers are never rewritten.
-- Coordinates used by the provider are rounded; shared cache is server-only.
revoke select on public.prayer_times_cache from authenticated;
create or replace function lifequest_private.prayer_wall_instant(p_day date,p_clock text,p_zone text)
returns timestamptz language plpgsql stable set search_path='' as $$
declare wall timestamp; candidate timestamptz; alternative timestamptz; probe timestamptz;
begin
  if p_day is null or p_clock is null or p_clock !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'Invalid verified prayer clock' using errcode='22023';
  end if;
  wall := p_day + p_clock::time;
  candidate := pg_catalog.timezone(p_zone,wall);
  if pg_catalog.timezone(p_zone,candidate)<>wall then
    raise exception 'Prayer clock is missing in the profile timezone' using errcode='22023';
  end if;
  -- Test offsets from both sides of a possible transition, not a hardcoded
  -- one-hour shift (some zones change by 30 minutes).
  foreach probe in array array[candidate-interval '1 day',candidate+interval '1 day'] loop
    alternative := pg_catalog.timezone('UTC',wall-(pg_catalog.timezone(p_zone,probe)-pg_catalog.timezone('UTC',probe)));
    if alternative<>candidate and pg_catalog.timezone(p_zone,alternative)=wall then
      raise exception 'Prayer clock is ambiguous in the profile timezone' using errcode='22023';
    end if;
  end loop;
  return candidate;
end; $$;
revoke all on function lifequest_private.prayer_wall_instant(date,text,text) from public,anon,authenticated,service_role;

create or replace function lifequest_private.verified_prayer_windows(p_day date,p_zone text,p_times jsonb)
returns timestamptz[] language plpgsql stable set search_path='' as $$
declare result timestamptz[]:='{}'; label text; instant timestamptz;
begin
  if p_times is null or p_times->>'TimeZone' is null or not
     (p_times->>'TimeZone'=p_zone or (p_zone in ('UTC','Etc/UTC') and p_times->>'TimeZone' in ('UTC','Etc/UTC'))) then
    raise exception 'Prayer location timezone does not match the profile timezone' using errcode='22023';
  end if;
  foreach label in array array['Fajr','Sunrise','Dhuhr','Asr','Maghrib','Isha','NextFajr'] loop
    instant := lifequest_private.prayer_wall_instant(p_day+case when label='NextFajr' then 1 else 0 end,p_times->>label,p_zone);
    if cardinality(result)>0 and result[cardinality(result)]>=instant then
      raise exception 'Prayer times must be in chronological order' using errcode='22023';
    end if;
    result:=array_append(result,instant);
  end loop;
  return result;
end; $$;
revoke all on function lifequest_private.verified_prayer_windows(date,text,jsonb) from public,anon,authenticated,service_role;

create or replace function public.ensure_prayer_occurrences(p_date date)
returns integer language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); zone text; loc jsonb; today date; existing_count integer;
  times jsonb; clocks timestamptz[]; offset_min integer:=0; dev boolean:=false;
begin
  if uid is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_date is null then raise exception 'Occurrence date is required' using errcode='22023'; end if;
  select timezone,prayer_location into zone,loc from public.profiles where user_id=uid for update;
  if not found then raise exception 'Profile not found' using errcode='P0002'; end if;
  select count(*)::integer into existing_count from public.prayer_occurrences where user_id=uid and occurrence_date=p_date;
  if existing_count=5 then return 0; end if;
  if existing_count<>0 then raise exception 'Incomplete existing prayer records; no times were replaced' using errcode='22023'; end if;
  today:=(public._now() at time zone zone)::date;
  if p_date<>today then raise exception 'Only the current profile day can be created' using errcode='22023'; end if;
  if loc is null or loc->>'lat' is null or loc->>'lng' is null or coalesce((loc->>'enabled')::boolean,true)=false then
    raise exception 'Prayer location not configured or tracker disabled' using errcode='22023';
  end if;
  if loc->>'effective_date' is not null and p_date<(loc->>'effective_date')::date then
    raise exception 'The new prayer location starts on a later day' using errcode='22023';
  end if;
  select c.times into times from public.prayer_times_cache c where c.occurrence_date=p_date
    and c.lat_rounded=round((loc->>'lat')::numeric,2) and c.lng_rounded=round((loc->>'lng')::numeric,2)
    and c.method_id=coalesce((loc->>'method')::smallint,1) and c.school=coalesce((loc->>'school')::smallint,1);
  if times is null then raise exception 'Verified prayer times unavailable' using errcode='P0002'; end if;
  select coalesce((value#>>'{}')::boolean,false) into dev from public.config where key='dev_tools_enabled';
  if times->>'Source'='dev-fixture' and not coalesce(dev,false) then
    raise exception 'Development prayer fixture is not a verified schedule' using errcode='22023';
  end if;
  clocks:=lifequest_private.verified_prayer_windows(p_date,zone,times);
  if coalesce(dev,false) then
    select coalesce((value#>>'{}')::integer,0) into offset_min from public.config where key='dev_prayer_offset_minutes';
    for i in 1..7 loop clocks[i]:=clocks[i]+pg_catalog.make_interval(mins=>coalesce(offset_min,0)); end loop;
  end if;
  insert into public.prayer_occurrences(user_id,prayer,occurrence_date,window_start,window_end)
  values (uid,'fajr',p_date,clocks[1],clocks[2]),(uid,'dhuhr',p_date,clocks[3],clocks[4]),
    (uid,'asr',p_date,clocks[4],clocks[5]),(uid,'maghrib',p_date,clocks[5],clocks[6]),
    (uid,'isha',p_date,clocks[6],clocks[7]);
  get diagnostics existing_count=row_count;
  return existing_count;
end; $$;
revoke all on function public.ensure_prayer_occurrences(date) from public,anon,authenticated,service_role;
grant execute on function public.ensure_prayer_occurrences(date) to authenticated,service_role;

-- The review identifies the first unsaved day. Saved current-day windows remain
-- exactly the same even when the city/calculation method changes.
create or replace function public.review_prayer_location()
returns jsonb language plpgsql security invoker set search_path='' as $$
declare uid uuid:=auth.uid(); zone text; loc jsonb; today date; target date;
begin
  if uid is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select timezone,prayer_location into zone,loc from public.profiles where user_id=uid;
  if not found then raise exception 'Profile not found' using errcode='P0002'; end if;
  today:=(public._now() at time zone zone)::date;
  if exists(select 1 from public.prayer_occurrences where user_id=uid and occurrence_date>today) then
    raise exception 'Existing future prayer records must remain unchanged. Review the location after those dates.' using errcode='22023';
  end if;
  target:=today+case when exists(select 1 from public.prayer_occurrences where user_id=uid and occurrence_date=today) then 1 else 0 end;
  return jsonb_build_object('user_id',uid,'timezone',zone,'location',loc,'today',today,'day',target);
end; $$;
revoke all on function public.review_prayer_location() from public,anon,authenticated,service_role;
grant execute on function public.review_prayer_location() to authenticated;

create or replace function public.save_reviewed_prayer_location(
  p_expected_timezone text,p_expected_location jsonb,p_day date,p_lat numeric,p_lng numeric,
  p_method integer,p_school integer,p_times jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); zone text; loc jsonb; next_loc jsonb; current_review jsonb; cached jsonb;
begin
  if uid is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180
     or p_lat<>round(p_lat,2) or p_lng<>round(p_lng,2) or p_method is null or p_method not between 1 and 5
     or p_school is null or p_school not in (0,1) or p_day is null then
    raise exception 'Invalid prayer location or calculation settings' using errcode='22023';
  end if;
  select timezone,prayer_location into zone,loc from public.profiles where user_id=uid for update;
  if not found then raise exception 'Profile not found' using errcode='P0002'; end if;
  if zone is distinct from p_expected_timezone or loc is distinct from p_expected_location then
    raise exception 'Prayer settings changed; review again before saving' using errcode='40001';
  end if;
  current_review:=public.review_prayer_location();
  if p_day<>(current_review->>'day')::date then
    raise exception 'Prayer schedule changed; review again before saving' using errcode='40001';
  end if;
  select c.times into cached from public.prayer_times_cache c where c.occurrence_date=p_day and c.lat_rounded=p_lat
    and c.lng_rounded=p_lng and c.method_id=p_method and c.school=p_school for share;
  if cached is null or cached is distinct from p_times or cached->>'Source'='dev-fixture' then
    raise exception 'Verified timetable changed or is missing; review again' using errcode='40001';
  end if;
  perform lifequest_private.verified_prayer_windows(p_day,zone,cached);
  next_loc:=jsonb_build_object('lat',p_lat,'lng',p_lng,'method',p_method,'school',p_school,
    'enabled',coalesce((loc->>'enabled')::boolean,true),'effective_date',p_day);
  update public.profiles set prayer_location=next_loc where user_id=uid;
  if p_day=(current_review->>'today')::date and (next_loc->>'enabled')::boolean then
    perform public.ensure_prayer_occurrences(p_day);
  end if;
  return jsonb_build_object('user_id',uid,'location',next_loc,'day',p_day);
end; $$;
revoke all on function public.save_reviewed_prayer_location(text,jsonb,date,numeric,numeric,integer,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_reviewed_prayer_location(text,jsonb,date,numeric,numeric,integer,integer,jsonb) to authenticated;

create or replace function public.dev_set_prayer_location_preset(p_preset text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := public._now();
  v_lat numeric(5,2);
  v_lng numeric(5,2);
  v_method smallint;
  v_school smallint;
  v_tz text;
  v_times jsonb;
  v_today date;
  v_d integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform public._assert_dev_tools_enabled();

  case lower(coalesce(p_preset, 'faisalabad'))
    when 'london' then
      v_lat := 51.51; v_lng := -0.13; v_method := 3; v_school := 0; v_tz := 'Europe/London';
      v_times := '{"Fajr":"05:30","Sunrise":"07:50","Dhuhr":"12:05","Asr":"14:15","Maghrib":"16:05","Isha":"17:45","NextFajr":"05:31"}'::jsonb;
    when 'new_york' then
      v_lat := 40.71; v_lng := -74.01; v_method := 2; v_school := 0; v_tz := 'America/New_York';
      v_times := '{"Fajr":"05:25","Sunrise":"07:10","Dhuhr":"11:50","Asr":"14:20","Maghrib":"16:35","Isha":"18:00","NextFajr":"05:26"}'::jsonb;
    else
      v_lat := 31.45; v_lng := 73.14; v_method := 1; v_school := 1; v_tz := 'Asia/Karachi';
      v_times := '{"Fajr":"05:10","Sunrise":"07:00","Dhuhr":"12:00","Asr":"15:25","Maghrib":"17:15","Isha":"18:45","NextFajr":"05:11"}'::jsonb;
  end case;

  v_times:=v_times||pg_catalog.jsonb_build_object('TimeZone',v_tz,'Source','dev-fixture');
  update public.profiles as p
  set timezone = v_tz,
      prayer_location = pg_catalog.jsonb_build_object(
        'lat', v_lat, 'lng', v_lng, 'method', v_method, 'school', v_school, 'enabled', true
      )
  where p.user_id = v_user_id;

  v_today := (v_now at time zone v_tz)::date;
  for v_d in -1..2 loop
    insert into public.prayer_times_cache (occurrence_date, lat_rounded, lng_rounded, method_id, school, times)
    values (v_today + v_d, v_lat, v_lng, v_method, v_school, v_times)
    on conflict (occurrence_date, lat_rounded, lng_rounded, method_id, school) do update
      set times = excluded.times;
  end loop;

  perform public.dev_clear_today_prayers(v_today);
  perform public.ensure_prayer_occurrences(v_today);

  return pg_catalog.jsonb_build_object('ok', true, 'preset', lower(coalesce(p_preset, 'faisalabad')), 'timezone', v_tz);
end;
$function$;

revoke all on function public.dev_set_prayer_location_preset(text) from public, anon, authenticated, service_role;
grant execute on function public.dev_set_prayer_location_preset(text) to authenticated, service_role;
