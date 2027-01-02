-- An explicit personal export must not call the sync-read path, which lazily
-- purges expired rows and increments their revision. Keep storage private and
-- return only the signed-in owner's currently available synced notes.
create function lifequest_private.memory_archive_read(expected_owner uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 caller uuid:=auth.uid();
 current_state lifequest_private.memory_sync%rowtype;
 day_local date;
 active_notes jsonb:='[]'::jsonb;
begin
 if caller is null then raise exception 'authentication_required' using errcode='42501'; end if;
 if caller is distinct from expected_owner then raise exception 'account_changed' using errcode='42501'; end if;
 day_local:=lifequest_private.memory_sync_day(caller);
 select * into current_state from lifequest_private.memory_sync where owner_id=caller;
 if not found then
  return jsonb_build_object('owner_id',caller,'profile_day',day_local,'enabled',false,'revision',0,'notes',active_notes);
 end if;
 if current_state.enabled then
  select coalesce(jsonb_agg(n.note order by n.position),'[]'::jsonb) into active_notes
  from jsonb_array_elements(current_state.notes) with ordinality as n(note,position)
  where (n.note->>'kind') is distinct from 'temporary' or (n.note->>'expiresOn')::date>=day_local or n.note->>'expiresOn' is null;
 end if;
 return jsonb_build_object('owner_id',caller,'profile_day',day_local,'enabled',current_state.enabled,'revision',current_state.revision,'notes',active_notes);
end;$$;
revoke all on function lifequest_private.memory_archive_read(uuid) from public,anon,authenticated;
grant execute on function lifequest_private.memory_archive_read(uuid) to authenticated;
create function public.lifequest_memory_archive_read(expected_owner uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select lifequest_private.memory_archive_read(expected_owner);
$$;
revoke all on function public.lifequest_memory_archive_read(uuid) from public,anon,authenticated;
grant execute on function public.lifequest_memory_archive_read(uuid) to authenticated;
