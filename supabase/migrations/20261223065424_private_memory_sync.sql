-- Opt-in memory sync. Exposed functions are invoker wrappers over private, owner-checked definer functions. No production application is implied.
create schema if not exists lifequest_private;
revoke all on schema lifequest_private from public, anon, authenticated;
-- The public invoker wrappers need usage of the private schema and execute on its guarded functions only.
grant usage on schema lifequest_private to authenticated;

create table lifequest_private.memory_sync (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  revision integer not null default 0 check (revision >= 0),
  notes jsonb not null default '[]'::jsonb check (jsonb_typeof(notes) = 'array')
);
alter table lifequest_private.memory_sync enable row level security;
revoke all on lifequest_private.memory_sync from public, anon, authenticated;

create function lifequest_private.memory_sync_day(caller uuid)
returns date language plpgsql stable security invoker set search_path = ''
as $$
declare
  profile_zone text;
begin
  select p.timezone into profile_zone from public.profiles p where p.user_id = caller;
  if profile_zone is null or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = profile_zone) then
    profile_zone := 'UTC';
  end if;
  return (pg_catalog.now() at time zone profile_zone)::date;
end;
$$;
revoke all on function lifequest_private.memory_sync_day(uuid) from public, anon, authenticated;

create function lifequest_private.memory_sync_read(expected_owner uuid)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_state lifequest_private.memory_sync%rowtype;
  active_notes jsonb;
  day_local date;
begin
  if caller is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  if expected_owner is distinct from caller then raise exception 'account_changed' using errcode = '42501'; end if;
  day_local := lifequest_private.memory_sync_day(caller);
  select * into current_state from lifequest_private.memory_sync where owner_id = caller for update;
  if not found then
    return pg_catalog.jsonb_build_object('revision', 0, 'enabled', false, 'notes', '[]'::jsonb);
  end if;
  select coalesce(pg_catalog.jsonb_agg(n.note order by n.position), '[]'::jsonb)
    into active_notes
    from pg_catalog.jsonb_array_elements(current_state.notes) with ordinality as n(note, position)
    where current_state.enabled and
      (n.note->>'kind' <> 'temporary' or (n.note->>'expiresOn')::date >= day_local);
  -- Lazy purge for this owner: expired/revoked material cannot remain in a
  -- collection once it is checked, and any old review becomes stale.
  if active_notes is distinct from current_state.notes then
    update lifequest_private.memory_sync set notes=active_notes, revision=revision+1 where owner_id=caller;
    current_state.revision := current_state.revision+1;
  end if;
  return pg_catalog.jsonb_build_object('revision', current_state.revision, 'enabled', current_state.enabled, 'notes', active_notes);
end;
$$;

create function lifequest_private.memory_sync_write(
  expected_owner uuid, action text, reviewed_revision integer default null, selected_notes jsonb default null
)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_state lifequest_private.memory_sync%rowtype;
  day_local date;
  note jsonb;
  cleaned jsonb := '[]'::jsonb;
  clean_note jsonb;
  id text;
  ids text[] := '{}'::text[];
  note_text text;
  expiry date;
  rest_minutes numeric;
begin
  if caller is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  if expected_owner is distinct from caller then raise exception 'account_changed' using errcode = '42501'; end if;
  day_local := lifequest_private.memory_sync_day(caller);
  if action is null or action not in ('enable', 'replace', 'disable') then
    raise exception 'invalid_action' using errcode = '22023';
  end if;
  insert into lifequest_private.memory_sync(owner_id) values (caller) on conflict do nothing;
  select * into strict current_state from lifequest_private.memory_sync where owner_id = caller for update;

  if action = 'disable' then
    update lifequest_private.memory_sync
      set revision = revision + 1, enabled = false, notes = '[]'::jsonb where owner_id = caller;
    return pg_catalog.jsonb_build_object('revision', current_state.revision + 1, 'enabled', false);
  end if;
  if reviewed_revision is distinct from current_state.revision then
    raise exception 'stale_review' using errcode = 'P0001';
  end if;
  if action = 'enable' then
    if current_state.enabled then
      return pg_catalog.jsonb_build_object('revision', current_state.revision, 'enabled', true);
    end if;
    update lifequest_private.memory_sync
      set revision = revision + 1, enabled = true where owner_id = caller;
    return pg_catalog.jsonb_build_object('revision', current_state.revision + 1, 'enabled', true);
  end if;
  if not current_state.enabled then raise exception 'sync_not_enabled' using errcode = '22023'; end if;
  if pg_catalog.jsonb_typeof(selected_notes) is distinct from 'array' then
    raise exception 'invalid_selection' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(selected_notes) > 50 or pg_catalog.octet_length(selected_notes::text) > 80000 then
    raise exception 'invalid_selection' using errcode = '22023';
  end if;

  for note in select pg_catalog.jsonb_array_elements(selected_notes) loop
    id := note->>'id';
    note_text := pg_catalog.regexp_replace(note->>'text', '^[[:space:]]+|[[:space:]]+$', '', 'g');
    if pg_catalog.jsonb_typeof(note) is distinct from 'object'
      or pg_catalog.jsonb_typeof(note->'id') is distinct from 'string'
      or pg_catalog.jsonb_typeof(note->'text') is distinct from 'string'
      or pg_catalog.jsonb_typeof(note->'scope') is distinct from 'string'
      or pg_catalog.jsonb_typeof(note->'kind') is distinct from 'string'
      or pg_catalog.jsonb_typeof(note->'updatedAt') is distinct from 'string'
      or pg_catalog.jsonb_typeof(note->'useInChat') is distinct from 'boolean'
      or id !~ '^[a-zA-Z0-9_-]{1,96}$' or id = any(ids)
      or pg_catalog.char_length(note_text) not between 1 and 180
      or (note->>'scope') not in ('study','routine','rest')
      or (note->>'kind') not in ('preference','commitment','temporary')
      or (note->>'updatedAt') !~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$'
    then raise exception 'invalid_selection' using errcode = '22023'; end if;

    expiry := null;
    begin
      perform (note->>'updatedAt')::timestamptz;
      if note->>'kind' = 'temporary' then
        if pg_catalog.jsonb_typeof(note->'expiresOn') is distinct from 'string'
          or (note->>'expiresOn') !~ '^\d{4}-\d{2}-\d{2}$'
        then raise exception 'invalid_selection' using errcode = '22023'; end if;
        expiry := (note->>'expiresOn')::date;
        if expiry < day_local then raise exception 'invalid_selection' using errcode = '22023'; end if;
      end if;
    exception when invalid_datetime_format or datetime_field_overflow then
      raise exception 'invalid_selection' using errcode = '22023';
    end;
    ids := pg_catalog.array_append(ids, id);
    clean_note := pg_catalog.jsonb_build_object('id', id, 'text', note_text, 'scope', note->>'scope',
      'kind', note->>'kind', 'updatedAt', note->>'updatedAt', 'expiresOn', expiry, 'useInChat', note->'useInChat');
    if note ? 'plannerRestMinutes' then
      if pg_catalog.jsonb_typeof(note->'plannerRestMinutes') is distinct from 'number'
        or note->>'scope' <> 'rest' or note->>'kind' = 'commitment'
      then raise exception 'invalid_selection' using errcode = '22023'; end if;
      rest_minutes := (note->>'plannerRestMinutes')::numeric;
      if rest_minutes not between 1 and 120 or pg_catalog.trunc(rest_minutes) <> rest_minutes then
        raise exception 'invalid_selection' using errcode = '22023';
      end if;
      clean_note := clean_note || pg_catalog.jsonb_build_object('plannerRestMinutes', rest_minutes);
    end if;
    cleaned := cleaned || pg_catalog.jsonb_build_array(clean_note);
  end loop;

  update lifequest_private.memory_sync set revision = revision + 1, notes = cleaned where owner_id = caller;
  return pg_catalog.jsonb_build_object('revision', current_state.revision + 1, 'enabled', true);
end;
$$;

-- Only the authenticated owner can read/write; public wrappers run as invoker.
revoke all on function lifequest_private.memory_sync_read(uuid) from public, anon, authenticated;
revoke all on function lifequest_private.memory_sync_write(uuid, text, integer, jsonb) from public, anon, authenticated;
grant execute on function lifequest_private.memory_sync_read(uuid) to authenticated;
grant execute on function lifequest_private.memory_sync_write(uuid, text, integer, jsonb) to authenticated;

create function public.lifequest_memory_sync_read(expected_owner uuid)
returns jsonb language sql volatile security invoker set search_path = ''
as $$ select lifequest_private.memory_sync_read(expected_owner) $$;

create function public.lifequest_memory_sync_write(
  expected_owner uuid, action text, reviewed_revision integer default null, selected_notes jsonb default null
)
returns jsonb language sql volatile security invoker set search_path = ''
as $$ select lifequest_private.memory_sync_write(expected_owner, action, reviewed_revision, selected_notes) $$;

revoke all on function public.lifequest_memory_sync_read(uuid) from public, anon, authenticated;
revoke all on function public.lifequest_memory_sync_write(uuid, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.lifequest_memory_sync_read(uuid) to authenticated;
grant execute on function public.lifequest_memory_sync_write(uuid, text, integer, jsonb) to authenticated;
