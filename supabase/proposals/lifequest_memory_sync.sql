-- Candidate migration. Test in an isolated database before enabling any client.
create schema if not exists lifequest_private;
revoke all on schema lifequest_private from public, anon, authenticated;

create table lifequest_private.memory_sync (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  revision integer not null default 0 check (revision >= 0),
  notes jsonb not null default '[]'::jsonb check (jsonb_typeof(notes) = 'array')
);
alter table lifequest_private.memory_sync enable row level security;
revoke all on lifequest_private.memory_sync from public, anon, authenticated;

create function public.lifequest_memory_sync_read()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_state lifequest_private.memory_sync%rowtype;
  active_notes jsonb;
  day_utc date := (pg_catalog.now() at time zone 'UTC')::date;
begin
  if caller is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  select * into current_state from lifequest_private.memory_sync where owner_id = caller;
  if not found then
    return pg_catalog.jsonb_build_object('revision', 0, 'enabled', false, 'notes', '[]'::jsonb);
  end if;
  select coalesce(pg_catalog.jsonb_agg(n.note order by n.position), '[]'::jsonb)
    into active_notes
    from pg_catalog.jsonb_array_elements(current_state.notes) with ordinality as n(note, position)
    where current_state.enabled and
      (n.note->>'kind' <> 'temporary' or (n.note->>'expiresOn')::date >= day_utc);
  return pg_catalog.jsonb_build_object('revision', current_state.revision, 'enabled', current_state.enabled, 'notes', active_notes);
end;
$$;

create function public.lifequest_memory_sync_write(
  action text, reviewed_revision integer default null, selected_notes jsonb default null
)
returns jsonb language plpgsql volatile security definer set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  current_state lifequest_private.memory_sync%rowtype;
  day_utc date := (pg_catalog.now() at time zone 'UTC')::date;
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
  if pg_catalog.jsonb_array_length(selected_notes) > 50 then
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
        if expiry < day_utc then raise exception 'invalid_selection' using errcode = '22023'; end if;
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

revoke all on function public.lifequest_memory_sync_read() from public, anon, authenticated;
revoke all on function public.lifequest_memory_sync_write(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.lifequest_memory_sync_read() to authenticated;
grant execute on function public.lifequest_memory_sync_write(text, integer, jsonb) to authenticated;
