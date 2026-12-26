-- Extend the existing atomic, owner-scoped review receipt to explicit weekday routines.
-- Legacy chat lists omit kind and keep their unscheduled one-off behavior.
create or replace function public.create_chat_task_batch(p_expected_owner uuid, p_request_id uuid, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid := auth.uid();
  v_timezone text;
  v_today date;
  v_row jsonb;
  v_day date;
  v_kind text;
  v_days jsonb;
  v_fingerprint bytea;
  v_ids uuid[] := array[]::uuid[];
  v_task_id uuid;
  v_prior public.chat_task_batch_receipts%rowtype;
begin
  if v_user is null or v_user is distinct from p_expected_owner then raise exception 'Authentication required for this review' using errcode='28000'; end if;
  if p_request_id is null or p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'A reviewed task list is required' using errcode='22023';
  end if;
  if jsonb_array_length(p_rows) not between 1 and 8 then
    raise exception 'Review one to eight tasks' using errcode='22023';
  end if;
  v_fingerprint:=pg_catalog.sha256(pg_catalog.convert_to(p_rows::text,'UTF8'));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text||':chat:'||p_request_id::text,0));
  select * into v_prior from public.chat_task_batch_receipts where user_id=v_user and request_id=p_request_id;
  if found then
    if v_prior.request_fingerprint is distinct from v_fingerprint then
      raise exception 'This request ID belongs to a different review' using errcode='22023';
    end if;
    return jsonb_build_object('task_ids',v_prior.result_ids,'created',false);
  end if;
  select timezone into v_timezone from public.profiles where user_id=v_user;
  if not found then raise exception 'Profile not found' using errcode='P0002'; end if;
  v_today := (pg_catalog.timezone(v_timezone,public._now()))::date;
  for v_row in select value from pg_catalog.jsonb_array_elements(p_rows) loop
    if jsonb_typeof(v_row) is distinct from 'object' or jsonb_typeof(v_row->'title') is distinct from 'string'
      or length(btrim(v_row->>'title')) not between 1 and 120
      or jsonb_typeof(v_row->'effort') is distinct from 'number' or (v_row->>'effort') !~ '^[1-5]$'
      or jsonb_typeof(v_row->'important') is distinct from 'boolean'
      or (jsonb_typeof(v_row->'durationMinutes') is distinct from 'null' and
          (jsonb_typeof(v_row->'durationMinutes') is distinct from 'number' or (v_row->>'durationMinutes') !~ '^[0-9]{1,4}$' or (v_row->>'durationMinutes')::integer not between 1 and 1440))
      or jsonb_typeof(v_row->'day') is distinct from 'string' or (v_row->>'day') !~ '^\d{4}-\d{2}-\d{2}$' then
      raise exception 'Task review contains invalid details' using errcode='22023';
    end if;
    v_day := (v_row->>'day')::date;
    if v_day < v_today or v_day > v_today + 365 then
      raise exception 'Choose a date from today through the next year' using errcode='22023';
    end if;
    if v_row?'kind' and jsonb_typeof(v_row->'kind') is distinct from 'string' then
      raise exception 'Invalid reviewed task kind' using errcode='22023';
    end if;
    v_kind:=coalesce(v_row->>'kind','one_off');
    v_days:=null;
    if v_kind='routine' then
      if v_day<>v_today or jsonb_typeof(v_row->'routineDays') is distinct from 'array' then
        raise exception 'A starter routine begins on the current profile date with selected weekdays' using errcode='22023';
      end if;
      v_days:=v_row->'routineDays';
      if jsonb_array_length(v_days) not between 1 and 7 or exists(
        select 1 from jsonb_array_elements(v_days) d(value) where jsonb_typeof(d.value)<>'number' or d.value::text !~ '^[1-7]$'
      ) or (select count(distinct d.value) from jsonb_array_elements(v_days) d(value))<>jsonb_array_length(v_days) then
        raise exception 'Choose distinct ISO routine weekdays' using errcode='22023';
      end if;
    elsif v_kind<>'one_off' or v_row?'routineDays' then
      raise exception 'Invalid reviewed task kind or recurrence' using errcode='22023';
    end if;
    select c.task_id into v_task_id from public.create_task(
      v_row->>'title',v_kind,(v_row->>'effort')::smallint,(v_row->>'important')::boolean,
      null,(v_row->>'durationMinutes')::integer,case when v_kind='routine' then jsonb_build_object('days',v_days) else null end,
      case when v_kind='routine' then null else v_day end
    ) c;
    if v_task_id is null then raise exception 'Task creation was not confirmed'; end if;
    v_ids := pg_catalog.array_append(v_ids,v_task_id);
  end loop;
  insert into public.chat_task_batch_receipts(user_id,request_id,request_fingerprint,result_ids)
    values(v_user,p_request_id,v_fingerprint,v_ids);
  return jsonb_build_object('task_ids',v_ids,'created',true);
end; $$;
revoke all on function public.create_chat_task_batch(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.create_chat_task_batch(uuid,uuid,jsonb) to authenticated;
