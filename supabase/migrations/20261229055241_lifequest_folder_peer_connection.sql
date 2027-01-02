-- Explicit, directional computer -> receiver connection. This endpoint NEVER
-- receives the folder path, name, plaintext metadata, private encryption key,
-- or the raw invitation secret. A single owner row includes a generation CAS
-- so a delayed invitation cannot undo a revoke or overwrite a replacement.
create table lifequest_private.folder_peer_connection (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 generation bigint not null default 0 check(generation>=0),
 phase text not null default 'none' check(phase in ('none','invited','requested','active')),
 pair_id uuid, scope_id uuid,
 sender_device uuid, sender_hash text check(sender_hash ~ '^[0-9a-f]{64}$'),
 receiver_device uuid, receiver_hash text check(receiver_hash ~ '^[0-9a-f]{64}$'),
 invite_hash text check(invite_hash ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz,
 last_sequence integer not null default 0 check(last_sequence between 0 and 1000000000),
 last_message uuid, last_digest text check(last_digest ~ '^[0-9a-f]{64}$'),
 last_outcome text check(last_outcome in ('pending','received','expired','discarded')),
 sealed text check(char_length(sealed) between 40 and 21884 and sealed ~ '^[A-Za-z0-9+/]+={0,2}$' and char_length(sealed)%4=0),
 pending_expires_at timestamptz,
 check((phase='none' and pair_id is null and scope_id is null and sender_device is null and sender_hash is null and receiver_device is null and receiver_hash is null and invite_hash is null and expires_at is null and last_sequence=0) or
       (phase<>'none' and pair_id is not null and scope_id is not null and sender_device is not null and sender_hash is not null and expires_at is not null)),
 check((phase='invited' and invite_hash is not null and receiver_device is null and receiver_hash is null) or
       (phase in ('requested','active') and invite_hash is null and receiver_device is not null and receiver_hash is not null and receiver_device<>sender_device) or phase='none'),
 check((last_sequence=0 and last_message is null and last_digest is null and last_outcome is null and sealed is null and pending_expires_at is null) or
       (last_sequence>0 and phase='active' and last_message is not null and last_digest is not null and last_outcome is not null and
        ((last_outcome='pending' and sealed is not null and pending_expires_at is not null) or
         (last_outcome<>'pending' and sealed is null and pending_expires_at is null))))
);
alter table lifequest_private.folder_peer_connection enable row level security;
revoke all on lifequest_private.folder_peer_connection from public,anon,authenticated,service_role;

create function lifequest_private.lifequest_folder_peer(expected_owner uuid,operation text,request jsonb default '{}'::jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare
 caller uuid:=auth.uid();
 entry lifequest_private.folder_peer_connection%rowtype;
 keys text[];
 p_pair uuid; p_scope uuid; p_device uuid; p_message uuid; p_receiver uuid;
 p_proof text; p_hash text; p_sealed text;
 p_generation bigint; p_sequence integer; actor text;
 now_at timestamptz;
 status_result text;
begin
 if caller is null or expected_owner is distinct from caller then raise exception 'account_changed' using errcode='42501'; end if;
 keys:=case operation
  when 'list' then array[]::text[]
  when 'invite' then array['generation','pair_id','scope_id','device_id','proof','invite_hash']
  when 'join' then array['pair_id','device_id','proof','join_proof']
  when 'status' then array['pair_id','device_id','proof']
  when 'approve' then array['pair_id','device_id','proof','receiver_id']
  when 'revoke' then array['pair_id']
  when 'publish' then array['pair_id','scope_id','device_id','proof','sequence','message_id','sealed']
  when 'receive' then array['pair_id','device_id','proof','sequence','message_id']
  when 'discard' then array['pair_id','device_id','proof','sequence','message_id']
  else null end;
 if keys is null or request is null or pg_catalog.jsonb_typeof(request)<>'object' or not (request ?& keys) or
   (select pg_catalog.count(*) from pg_catalog.jsonb_object_keys(request))<>pg_catalog.cardinality(keys)
   or exists(select 1 from pg_catalog.jsonb_each(request) v where pg_catalog.jsonb_typeof(v.value) not in ('string','number'))
 then raise exception 'invalid_operation' using errcode='22023';end if;
 if request ? 'pair_id' then p_pair:=(request->>'pair_id')::uuid;if p_pair is null then raise exception 'invalid_pair' using errcode='22023';end if;end if;
 if request ? 'scope_id' then p_scope:=(request->>'scope_id')::uuid;end if;
 if request ? 'device_id' then p_device:=(request->>'device_id')::uuid;end if;
 if request ? 'message_id' then p_message:=(request->>'message_id')::uuid;end if;
 if request ? 'receiver_id' then p_receiver:=(request->>'receiver_id')::uuid;end if;
 if request ? 'proof' then
  p_proof:=request->>'proof';if p_proof is null or pg_catalog.jsonb_typeof(request->'proof')<>'string' or p_proof !~ '^[0-9a-f]{64}$' then raise exception 'invalid_device_proof' using errcode='22023';end if;
  -- This capability is independent of the encryption key and invitation.
  p_hash:=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_proof,'UTF8')),'hex');
 end if;
 if operation='invite' then
  if p_scope is null or p_device is null or request->>'invite_hash' !~ '^[0-9a-f]{64}$' or
      pg_catalog.jsonb_typeof(request->'invite_hash')<>'string' or pg_catalog.jsonb_typeof(request->'generation')<>'number' or request->>'generation' !~ '^(0|[1-9][0-9]{0,14})$'
  then raise exception 'invalid_invitation' using errcode='22023';end if;
  p_generation:=(request->>'generation')::bigint;
 elsif operation='join' then
  if p_device is null or pg_catalog.jsonb_typeof(request->'join_proof')<>'string' or request->>'join_proof' !~ '^[0-9a-f]{64}$' then raise exception 'invalid_invitation' using errcode='22023';end if;
 elsif operation in ('publish','receive','discard') then
  if p_device is null or p_message is null or pg_catalog.jsonb_typeof(request->'sequence')<>'number' or request->>'sequence' !~ '^[1-9][0-9]{0,9}$' or (request->>'sequence')::bigint>1000000000
  then raise exception 'invalid_message' using errcode='22023';end if;
  p_sequence:=(request->>'sequence')::integer;
  if operation='publish' then
   p_sealed:=request->>'sealed';
   if p_scope is null or pg_catalog.jsonb_typeof(request->'sealed')<>'string' or pg_catalog.char_length(p_sealed) not between 40 and 21884 or
       p_sealed !~ '^[A-Za-z0-9+/]+={0,2}$' or pg_catalog.char_length(p_sealed)%4<>0 then raise exception 'invalid_ciphertext' using errcode='22023';end if;
   if pg_catalog.octet_length(pg_catalog.decode(p_sealed,'base64')) not between 29 and 16412 then raise exception 'invalid_ciphertext' using errcode='22023';end if;
  end if;
 elsif operation in ('status','approve') and p_device is null then raise exception 'invalid_device' using errcode='22023';
 end if;
 -- A stale access token for a deleted auth user cannot recreate a row.
 if not exists(select 1 from auth.users u where u.id=caller) then raise exception 'account_changed' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lifequest-folder-peer:'||caller::text,0));
 now_at:=pg_catalog.clock_timestamp();
 -- Erase all private capabilities and any queued ciphertext when the pair
 -- expires, but retain the generation tombstone for stale-request rejection.
 update lifequest_private.folder_peer_connection f set generation=f.generation+1,phase='none',pair_id=null,scope_id=null,
  sender_device=null,sender_hash=null,receiver_device=null,receiver_hash=null,invite_hash=null,expires_at=null,
  last_sequence=0,last_message=null,last_digest=null,last_outcome=null,sealed=null,pending_expires_at=null
 where f.owner_id=caller and f.phase<>'none' and f.expires_at<=now_at;
 update lifequest_private.folder_peer_connection f set sealed=null,pending_expires_at=null,last_outcome='expired'
 where f.owner_id=caller and f.last_outcome='pending' and f.pending_expires_at<=now_at;
 select * into entry from lifequest_private.folder_peer_connection f where f.owner_id=caller;
 if not found then entry.generation:=0;entry.phase:='none';end if;
 if operation='list' then
  -- Any current session of this account may revoke the exact connection, but
  -- cannot publish or open data without the separate device capability.
  return pg_catalog.jsonb_build_object('owner_id',caller,'status',entry.phase,'generation',entry.generation,
    'pair_id',entry.pair_id,'expires_at',entry.expires_at);
 elsif operation='invite' then
  if entry.phase<>'none' or entry.generation<>p_generation then
   return pg_catalog.jsonb_build_object('owner_id',caller,'status','changed');
  end if;
  insert into lifequest_private.folder_peer_connection(owner_id,generation,phase,pair_id,scope_id,sender_device,sender_hash,invite_hash,expires_at)
   values(caller,p_generation+1,'invited',p_pair,p_scope,p_device,p_hash,request->>'invite_hash',now_at+interval '10 minutes')
   on conflict(owner_id) do update set generation=excluded.generation,phase=excluded.phase,pair_id=excluded.pair_id,
    scope_id=excluded.scope_id,sender_device=excluded.sender_device,sender_hash=excluded.sender_hash,
    invite_hash=excluded.invite_hash,expires_at=excluded.expires_at returning * into entry;
  actor:='sender';
 elsif entry.phase='none' or entry.pair_id is distinct from p_pair then
  return pg_catalog.jsonb_build_object('owner_id',caller,'status','unavailable');
 elsif operation='revoke' then
  update lifequest_private.folder_peer_connection f set generation=f.generation+1,phase='none',pair_id=null,scope_id=null,
   sender_device=null,sender_hash=null,receiver_device=null,receiver_hash=null,invite_hash=null,expires_at=null,
   last_sequence=0,last_message=null,last_digest=null,last_outcome=null,sealed=null,pending_expires_at=null
   where f.owner_id=caller and f.pair_id=p_pair;
  return pg_catalog.jsonb_build_object('owner_id',caller,'status','revoked','pair_id',p_pair);
 elsif operation='join' and entry.phase='invited' then
  if p_device=entry.sender_device or pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(request->>'join_proof','UTF8')),'hex') is distinct from entry.invite_hash then
   return pg_catalog.jsonb_build_object('owner_id',caller,'status','unavailable');
  end if;
  update lifequest_private.folder_peer_connection f set phase='requested',receiver_device=p_device,receiver_hash=p_hash,invite_hash=null
   where f.owner_id=caller returning * into entry;
  actor:='receiver';
 else
  if p_device=entry.sender_device and p_hash=entry.sender_hash then actor:='sender';
  elsif p_device=entry.receiver_device and p_hash=entry.receiver_hash then actor:='receiver';
  else return pg_catalog.jsonb_build_object('owner_id',caller,'status','unavailable');end if;
  if operation='join' and actor<>'receiver' then return pg_catalog.jsonb_build_object('owner_id',caller,'status','unavailable');
  elsif operation='approve' then
   if actor<>'sender' or entry.phase not in ('requested','active') or p_receiver is distinct from entry.receiver_device then return pg_catalog.jsonb_build_object('owner_id',caller,'status','unavailable');end if;
   if entry.phase='requested' then
    update lifequest_private.folder_peer_connection f set phase='active',expires_at=now_at+interval '90 days'
     where f.owner_id=caller returning * into entry;
   end if;
  elsif operation='publish' then
   if actor<>'sender' or entry.phase<>'active' or p_scope is distinct from entry.scope_id then return pg_catalog.jsonb_build_object('owner_id',caller,'status','unavailable');end if;
   if p_sequence=entry.last_sequence and p_message=entry.last_message and
    pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_sealed,'UTF8')),'hex')=entry.last_digest then
    status_result:='known_message';
   elsif entry.last_outcome='pending' or p_sequence<>entry.last_sequence+1 or p_message=entry.last_message then
    return pg_catalog.jsonb_build_object('owner_id',caller,'status','changed');
   else
    update lifequest_private.folder_peer_connection f set last_sequence=p_sequence,last_message=p_message,
     last_digest=pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(p_sealed,'UTF8')),'hex'),
     last_outcome='pending',sealed=p_sealed,pending_expires_at=least(now_at+interval '10 minutes',f.expires_at)
     where f.owner_id=caller returning * into entry;
    status_result:='published';
   end if;
  elsif operation in ('receive','discard') then
   if entry.phase<>'active' or (operation='receive' and actor<>'receiver') or (operation='discard' and actor<>'sender') or
    entry.last_outcome is distinct from 'pending' or entry.last_sequence<>p_sequence or entry.last_message is distinct from p_message
   then return pg_catalog.jsonb_build_object('owner_id',caller,'status','unavailable');end if;
   p_sealed:=entry.sealed;
   update lifequest_private.folder_peer_connection f set sealed=null,pending_expires_at=null,last_outcome=case operation when 'receive' then 'received' else 'discarded' end
    where f.owner_id=caller returning * into entry;
   if operation='receive' then
    return pg_catalog.jsonb_build_object('owner_id',caller,'status','received','pair_id',entry.pair_id,'scope_id',entry.scope_id,
     'sequence',entry.last_sequence,'message_id',entry.last_message,'sealed',p_sealed);
   end if;
   status_result:='discarded';
  end if;
 end if;
 -- No plaintext metadata, device secret, invitation verifier, or ciphertext
 -- in status receipts. Only the exact receiving device gets a payload once.
 return pg_catalog.jsonb_build_object('owner_id',caller,'status',coalesce(status_result,entry.phase),'phase',entry.phase,'role',actor,
  'pair_id',entry.pair_id,'scope_id',entry.scope_id,'receiver_id',entry.receiver_device,'generation',entry.generation,'expires_at',entry.expires_at,
  'sequence',entry.last_sequence,'message_id',entry.last_message,'message_outcome',entry.last_outcome,'pending_expires_at',entry.pending_expires_at);
end $$;
revoke all on function lifequest_private.lifequest_folder_peer(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function lifequest_private.lifequest_folder_peer(uuid,text,jsonb) to authenticated;
create function public.lifequest_folder_peer(expected_owner uuid,operation text,request jsonb default '{}'::jsonb)
returns jsonb language sql volatile security invoker set search_path='' as $$
 select lifequest_private.lifequest_folder_peer(expected_owner,operation,request)
$$;
revoke all on function public.lifequest_folder_peer(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.lifequest_folder_peer(uuid,text,jsonb) to authenticated;
