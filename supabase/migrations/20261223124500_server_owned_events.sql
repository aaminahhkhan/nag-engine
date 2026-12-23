-- Server-owned actions must originate in their canonical RPCs. The old
-- table-level revoke did not eliminate explicit column privileges; remove
-- those as defense in depth even though RLS already denies raw insertion.
revoke insert(user_id,client_event_id,type,payload,screen,occurred_at)
  on public.events from public,anon,authenticated;
create or replace function public.log_event(
  p_client_event_id uuid,
  p_type text,
  p_payload jsonb default '{}'::jsonb,
  p_screen text default 'unknown',
  p_occurred_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_event_id uuid;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_client_event_id is null then
    raise exception 'Client event id is required' using errcode = '22023';
  end if;

  if p_type is null or not (p_type = any(public.allowed_event_types())) then
    raise exception 'Invalid event type: %', p_type using errcode = '22023';
  end if;

  -- A client may report its UI activity, but must never fabricate a
  -- completion, prayer mark, promise result, reward, lock or day closure.
  -- Old queued events of server-owned types receive a terminal explicit
  -- non-recording receipt, so one legacy duplicate cannot jam offline sync.
  if p_type <> all(array['app_opened','app_closed','screen_viewed','x_poked',
    'task_created','task_edited','task_rescheduled','nag_shown','nag_dismissed']::text[]) then
    return pg_catalog.jsonb_build_object('client_event_id',p_client_event_id,'logged',false,
      'outcome','server_owned_event');
  end if;

  if pg_catalog.octet_length(v_payload::text) > 4096 then
    raise exception 'Payload size exceeds 4 KB limit' using errcode = '22023';
  end if;

  insert into public.events (
    user_id, client_event_id, type, payload, screen, occurred_at
  ) values (
    v_user_id,
    p_client_event_id,
    p_type,
    v_payload,
    coalesce(p_screen, 'unknown'),
    coalesce(p_occurred_at, public._now())
  )
  on conflict (user_id, client_event_id) do nothing
  returning id into v_event_id;

  return pg_catalog.jsonb_build_object(
    'client_event_id', p_client_event_id,
    'logged', v_event_id is not null
  );
end;
$function$;
