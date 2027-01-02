-- One explicitly shared encrypted folder snapshot, not a remote folder grant.
-- The browser/phone keeps the key; this table receives ONLY bounded ciphertext.
create table lifequest_private.folder_handoff (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  offer_id uuid not null default gen_random_uuid(),
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$'),
  sealed text not null check (char_length(sealed) between 40 and 21884 and sealed ~ '^[A-Za-z0-9+/]+={0,2}$' and char_length(sealed)%4=0),
  expires_at timestamptz not null
);
alter table lifequest_private.folder_handoff enable row level security;
revoke all on lifequest_private.folder_handoff from public,anon,authenticated,service_role;

create function lifequest_private.lifequest_folder_handoff(
  expected_owner uuid, operation text, token_hash text default null, sealed text default null, offer_id uuid default null
) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
  caller uuid := auth.uid();
  entry lifequest_private.folder_handoff%rowtype;
  expires timestamptz;
begin
  if caller is null or expected_owner is distinct from caller then
    raise exception 'account_changed' using errcode='42501';
  end if;
  if operation is null or operation not in ('status','create','claim','revoke') then
    raise exception 'invalid_operation' using errcode='22023';
  end if;
  if operation='revoke' then
    if offer_id is null or token_hash is not null or sealed is not null then raise exception 'invalid_operation' using errcode='22023'; end if;
  elsif operation='status' then
    if offer_id is not null or sealed is not null or (token_hash is not null and token_hash !~ '^[0-9a-f]{64}$') then raise exception 'invalid_operation' using errcode='22023'; end if;
  else
    if offer_id is not null or token_hash is null or token_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_code' using errcode='22023'; end if;
  end if;
  if operation='create' then
    if sealed is null or pg_catalog.char_length(sealed) not between 40 and 21884 or
       sealed !~ '^[A-Za-z0-9+/]+={0,2}$' or pg_catalog.char_length(sealed)%4<>0 then
      raise exception 'invalid_ciphertext' using errcode='22023';
    end if;
    -- Validate decoding and the AES-GCM combined payload bounds. Never decrypt.
    if pg_catalog.octet_length(pg_catalog.decode(sealed,'base64')) not between 29 and 16412 then
      raise exception 'invalid_ciphertext' using errcode='22023';
    end if;
  elsif sealed is not null then raise exception 'invalid_operation' using errcode='22023';
  end if;
  -- Serialize one owner's one-slot offer, never another user's transfer.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lifequest-folder-handoff:'||caller::text,0));
  delete from lifequest_private.folder_handoff f where f.owner_id=caller and f.expires_at<=pg_catalog.clock_timestamp();
  if operation='create' then
    expires:=pg_catalog.clock_timestamp()+interval '10 minutes';
    insert into lifequest_private.folder_handoff(owner_id,token_hash,sealed,expires_at)
      values(caller,lifequest_folder_handoff.token_hash,lifequest_folder_handoff.sealed,expires)
      on conflict(owner_id) do nothing returning * into entry;
    if found then return pg_catalog.jsonb_build_object('owner_id',caller,'status','created','offer_id',entry.offer_id,'matches_code',true,'expires_at',entry.expires_at); end if;
    select * into entry from lifequest_private.folder_handoff f where f.owner_id=caller;
    return pg_catalog.jsonb_build_object('owner_id',caller,'status','pending','offer_id',entry.offer_id,'matches_code',coalesce(entry.token_hash=lifequest_folder_handoff.token_hash,false),'expires_at',entry.expires_at);
  elsif operation='status' then
    select * into entry from lifequest_private.folder_handoff f where f.owner_id=caller;
    if found then return pg_catalog.jsonb_build_object('owner_id',caller,'status','pending','offer_id',entry.offer_id,'matches_code',coalesce(entry.token_hash=lifequest_folder_handoff.token_hash,false),'expires_at',entry.expires_at); end if;
  elsif operation='claim' then
    delete from lifequest_private.folder_handoff f
      where f.owner_id=caller and f.token_hash=lifequest_folder_handoff.token_hash and f.expires_at>pg_catalog.clock_timestamp() returning * into entry;
    if found then return pg_catalog.jsonb_build_object('owner_id',caller,'status','claimed','token_hash',entry.token_hash,'sealed',entry.sealed); end if;
  else
    delete from lifequest_private.folder_handoff f where f.owner_id=caller and f.offer_id=lifequest_folder_handoff.offer_id returning * into entry;
    if found then return pg_catalog.jsonb_build_object('owner_id',caller,'status','revoked','offer_id',entry.offer_id); end if;
  end if;
  return pg_catalog.jsonb_build_object('owner_id',caller,'status','unavailable');
end $$;
revoke all on function lifequest_private.lifequest_folder_handoff(uuid,text,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function lifequest_private.lifequest_folder_handoff(uuid,text,text,text,uuid) to authenticated;
-- The API wrapper runs as invoker. The limited privileged implementation
-- stays in the nonexposed schema, with auth.uid() and exact owner predicates.
create function public.lifequest_folder_handoff(
  expected_owner uuid, operation text, token_hash text default null, sealed text default null, offer_id uuid default null
) returns jsonb language sql volatile security invoker set search_path='' as $$
  select lifequest_private.lifequest_folder_handoff(expected_owner,operation,token_hash,sealed,offer_id)
$$;
revoke all on function public.lifequest_folder_handoff(uuid,text,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.lifequest_folder_handoff(uuid,text,text,text,uuid) to authenticated;
