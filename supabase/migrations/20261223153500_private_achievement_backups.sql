-- Private, explicitly selected copies only. No automatic synchronization,
-- no reward effect, no public photo table, no storage service/API key.
create table lifequest_private.achievement_backup_state(
 user_id uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null default 0 check(revision>=0)
);
create table lifequest_private.achievement_backups(
 user_id uuid not null references auth.users(id) on delete cascade,
 id text not null check(id ~ '^[a-zA-Z0-9-]{1,80}$'),
 token uuid not null default gen_random_uuid(),
 card jsonb not null check(jsonb_typeof(card)='object' and card->>'id'=id and octet_length(card::text)<=1300000),
 backed_up_at timestamptz not null default now(),
 primary key(user_id,id)
);
alter table lifequest_private.achievement_backup_state enable row level security;
alter table lifequest_private.achievement_backups enable row level security;
revoke all on lifequest_private.achievement_backup_state,lifequest_private.achievement_backups from public,anon,authenticated;
-- There are deliberately no direct data grants; owner-checked private
-- functions below expose the minimal list/individual read/write surfaces.
create function lifequest_private.check_achievement_owner(expected_owner uuid)
returns uuid language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or uid is distinct from expected_owner or not exists(select 1 from auth.users u where u.id=uid) then
  raise exception 'account_changed' using errcode='42501';
 end if;
 return uid;
end;$$;
revoke all on function lifequest_private.check_achievement_owner(uuid) from public,anon,authenticated;

create function lifequest_private.achievement_backup_list(expected_owner uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=lifequest_private.check_achievement_owner(expected_owner); rev bigint; rows jsonb; used bigint;
begin
 select revision into rev from lifequest_private.achievement_backup_state s where s.user_id=uid;
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'token',b.token,'title',b.card->>'title',
   'created_at',b.card->>'createdAt','backed_up_at',b.backed_up_at,'photo_chars',length(b.card->'photo'->>'base64'))
   order by b.backed_up_at desc,b.id),'[]'::jsonb),coalesce(sum(octet_length(b.card::text)),0)
 into rows,used from lifequest_private.achievement_backups b where b.user_id=uid;
 return jsonb_build_object('owner_id',uid,'revision',coalesce(rev,0),'used_bytes',used,'rows',rows);
end;$$;

create function lifequest_private.achievement_backup_save(expected_owner uuid, expected_revision bigint, selected_card jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=lifequest_private.check_achievement_owner(expected_owner);
 rev bigint; prior lifequest_private.achievement_backups%rowtype; new_token uuid;
 p jsonb; mime text; image text; title text; note text; created text; card_id text; n integer; used bigint;
begin
 if selected_card is null or jsonb_typeof(selected_card) is distinct from 'object' or octet_length(selected_card::text)>1300000
    or selected_card-array['id','title','note','createdAt','photo']<>'{}'::jsonb then
  raise exception 'invalid_achievement' using errcode='22023';end if;
 p:=selected_card->'photo';card_id:=selected_card->>'id';title:=selected_card->>'title';note:=selected_card->>'note';created:=selected_card->>'createdAt';
 if jsonb_typeof(selected_card->'id') is distinct from 'string' or jsonb_typeof(selected_card->'title') is distinct from 'string'
  or jsonb_typeof(selected_card->'note') is distinct from 'string' or jsonb_typeof(selected_card->'createdAt') is distinct from 'string'
  or jsonb_typeof(p) is distinct from 'object' or p-array['mime','base64']<>'{}'::jsonb
  or card_id !~ '^[a-zA-Z0-9-]{1,80}$' or length(title) not between 1 and 80 or btrim(title)<>title
  or length(note) not between 1 and 500 or btrim(note)<>note
  or created !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$'
  then raise exception 'invalid_achievement' using errcode='22023';end if;
 begin
  if to_char(created::timestamptz at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')<>created then raise exception 'bad timestamp';end if;
 exception when others then raise exception 'invalid_achievement' using errcode='22023';end;
 mime:=p->>'mime';image:=p->>'base64';
 if jsonb_typeof(p->'mime') is distinct from 'string' or jsonb_typeof(p->'base64') is distinct from 'string'
    or length(image) not between 16 and 1200000 or length(image)%4<>0 or image !~ '^[A-Za-z0-9+/]+={0,2}$'
    or not ((mime='image/jpeg' and left(image,4)='/9j/') or (mime='image/png' and left(image,11)='iVBORw0KGgo'))
 then raise exception 'invalid_achievement_photo' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('achievement-backup:'||uid::text,0));
 select revision into rev from lifequest_private.achievement_backup_state s where s.user_id=uid;
 rev:=coalesce(rev,0);
 select * into prior from lifequest_private.achievement_backups b where b.user_id=uid and b.id=card_id;
 -- An exact retry may return the existing immutable copy; a late retry after
 -- deletion must not recreate it with an obsolete review revision.
 if found then
  if prior.card=selected_card then return jsonb_build_object('owner_id',uid,'id',card_id,'token',prior.token,'revision',rev,'outcome','already_saved');end if;
  return jsonb_build_object('owner_id',uid,'id',card_id,'revision',rev,'outcome','conflict');
 end if;
 if expected_revision is distinct from rev then return jsonb_build_object('owner_id',uid,'id',card_id,'revision',rev,'outcome','stale');end if;
 select count(*)::int,coalesce(sum(octet_length(card::text)),0) into n,used from lifequest_private.achievement_backups where user_id=uid;
 if n>=20 or used+octet_length(selected_card::text)>6000000 then
  return jsonb_build_object('owner_id',uid,'id',card_id,'revision',rev,'outcome','quota');end if;
 insert into lifequest_private.achievement_backups(user_id,id,card) values(uid,card_id,selected_card) returning token into new_token;
 insert into lifequest_private.achievement_backup_state(user_id,revision) values(uid,rev+1)
 on conflict(user_id) do update set revision=excluded.revision;
 return jsonb_build_object('owner_id',uid,'id',card_id,'token',new_token,'revision',rev+1,'outcome','saved');
end;$$;

create function lifequest_private.achievement_backup_read(expected_owner uuid, selected_id text, selected_token uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=lifequest_private.check_achievement_owner(expected_owner); b lifequest_private.achievement_backups%rowtype;
begin
 select * into b from lifequest_private.achievement_backups x where x.user_id=uid and x.id=selected_id and x.token=selected_token;
 if not found then return jsonb_build_object('owner_id',uid,'outcome','not_found','id',selected_id);end if;
 return jsonb_build_object('owner_id',uid,'outcome','found','id',b.id,'token',b.token,'card',b.card);
end;$$;

create function lifequest_private.achievement_backup_remove(expected_owner uuid, expected_revision bigint, selected_id text, selected_token uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=lifequest_private.check_achievement_owner(expected_owner); rev bigint; b lifequest_private.achievement_backups%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended('achievement-backup:'||uid::text,0));
 select revision into rev from lifequest_private.achievement_backup_state where user_id=uid;
 rev:=coalesce(rev,0);
 select * into b from lifequest_private.achievement_backups x where x.user_id=uid and x.id=selected_id;
 if not found then return jsonb_build_object('owner_id',uid,'id',selected_id,'revision',rev,'outcome','already_removed');end if;
 if expected_revision is distinct from rev or selected_token is distinct from b.token then
  return jsonb_build_object('owner_id',uid,'id',selected_id,'revision',rev,'outcome','stale');end if;
 delete from lifequest_private.achievement_backups where user_id=uid and id=selected_id;
 update lifequest_private.achievement_backup_state set revision=rev+1 where user_id=uid;
 return jsonb_build_object('owner_id',uid,'id',selected_id,'revision',rev+1,'outcome','removed');
end;$$;

create function lifequest_private.achievement_backup_archive(expected_owner uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=lifequest_private.check_achievement_owner(expected_owner); rows jsonb;
begin
 select coalesce(jsonb_agg(jsonb_build_object('user_id',uid,'card',b.card,'backed_up_at',b.backed_up_at) order by b.id),'[]'::jsonb)
 into rows from lifequest_private.achievement_backups b where b.user_id=uid;
 return jsonb_build_object('owner_id',uid,'rows',rows);
end;$$;
-- Definers live in the unexposed schema; API wrappers are invokers only.
revoke all on function lifequest_private.achievement_backup_list(uuid),lifequest_private.achievement_backup_save(uuid,bigint,jsonb),
 lifequest_private.achievement_backup_read(uuid,text,uuid),lifequest_private.achievement_backup_remove(uuid,bigint,text,uuid),
 lifequest_private.achievement_backup_archive(uuid) from public,anon,authenticated;
grant execute on function lifequest_private.achievement_backup_list(uuid),lifequest_private.achievement_backup_save(uuid,bigint,jsonb),
 lifequest_private.achievement_backup_read(uuid,text,uuid),lifequest_private.achievement_backup_remove(uuid,bigint,text,uuid),
 lifequest_private.achievement_backup_archive(uuid) to authenticated;
create function public.lifequest_achievement_backups(expected_owner uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select lifequest_private.achievement_backup_list(expected_owner);
$$;
create function public.lifequest_save_achievement_backup(expected_owner uuid,expected_revision bigint,selected_card jsonb) returns jsonb language sql security invoker set search_path='' as $$
 select lifequest_private.achievement_backup_save(expected_owner,expected_revision,selected_card);
$$;
create function public.lifequest_read_achievement_backup(expected_owner uuid,selected_id text,selected_token uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select lifequest_private.achievement_backup_read(expected_owner,selected_id,selected_token);
$$;
create function public.lifequest_remove_achievement_backup(expected_owner uuid,expected_revision bigint,selected_id text,selected_token uuid) returns jsonb language sql security invoker set search_path='' as $$
 select lifequest_private.achievement_backup_remove(expected_owner,expected_revision,selected_id,selected_token);
$$;
create function public.lifequest_achievement_backup_archive(expected_owner uuid) returns jsonb language sql stable security invoker set search_path='' as $$
 select lifequest_private.achievement_backup_archive(expected_owner);
$$;
revoke all on function public.lifequest_achievement_backups(uuid),public.lifequest_save_achievement_backup(uuid,bigint,jsonb),
 public.lifequest_read_achievement_backup(uuid,text,uuid),public.lifequest_remove_achievement_backup(uuid,bigint,text,uuid),
 public.lifequest_achievement_backup_archive(uuid) from public,anon,authenticated;
grant execute on function public.lifequest_achievement_backups(uuid),public.lifequest_save_achievement_backup(uuid,bigint,jsonb),
 public.lifequest_read_achievement_backup(uuid,text,uuid),public.lifequest_remove_achievement_backup(uuid,bigint,text,uuid),
 public.lifequest_achievement_backup_archive(uuid) to authenticated;
