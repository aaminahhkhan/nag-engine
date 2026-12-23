create function public.log_owned_event(
  p_expected_owner uuid,
  p_client_event_id uuid,
  p_type text,
  p_payload jsonb,
  p_screen text,
  p_occurred_at timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path=''
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_expected_owner then
    raise exception 'Event account is no longer signed in' using errcode='28000';
  end if;
  return public.log_event(p_client_event_id,p_type,p_payload,p_screen,p_occurred_at);
end;
$$;
revoke all on function public.log_owned_event(uuid,uuid,text,jsonb,text,timestamptz) from public,anon,authenticated;
grant execute on function public.log_owned_event(uuid,uuid,text,jsonb,text,timestamptz) to authenticated;
