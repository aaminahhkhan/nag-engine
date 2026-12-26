-- Calendar dates and earned history must not be bypassed via direct REST
-- CRUD. Normal clients create/move/archive through the existing owner RPCs.
-- Keep the current editable one-off task metadata and profile settings paths.
revoke insert, delete, update on public.tasks from public, anon, authenticated;
grant update(title, effort, important, duration_min) on public.tasks to authenticated;
revoke insert(user_id, task_id, occurrence_date, scheduled_at) on public.task_occurrences from public, anon, authenticated;
revoke insert, delete on public.task_occurrences from public, anon, authenticated;
-- The auth bootstrap and authorized account deletion (auth.users cascade)
-- are responsible for profile creation/deletion, not a client REST request.
revoke insert, delete on public.profiles from public, anon, authenticated;

create or replace function public._guard_profile_calendar_settings()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
  dev boolean;
begin
  -- Internal migration/RPC operations run as their privileged database owner.
  -- Browser clients cannot change current_user or config through PostgREST.
  if current_user not in ('authenticated','anon') then return new; end if;
  if new.timezone is distinct from old.timezone then
    if new.timezone is null or length(new.timezone)>100 or not exists(
      select 1 from pg_catalog.pg_timezone_names where name=new.timezone
    ) then raise exception 'Choose a valid timezone' using errcode='22023'; end if;
  end if;
  if new.timezone is not distinct from old.timezone and
    not(old.onboarded_at is not null and new.onboarded_at is null) then return new; end if;
  -- Existing isolated developer fixtures deliberately test changes to the
  -- device clock. This database-owned flag is off in release configurations.
  select c.value='true'::jsonb into dev from public.config c where c.key='dev_tools_enabled';
  if coalesce(dev,false) then return new; end if;
  if old.onboarded_at is not null or new.onboarded_at is null then
    raise exception 'Review calendar impact before changing the saved timezone' using errcode='55000';
  end if;
  -- First setup can pick a clock only if it cannot reinterpret existing
  -- schedule, prayer, promise or reward history on a legacy account.
  if exists(select 1 from public.tasks where user_id=old.user_id)
    or exists(select 1 from public.task_occurrences where user_id=old.user_id)
    or exists(select 1 from public.prayer_occurrences where user_id=old.user_id)
    or exists(select 1 from public.promises where user_id=old.user_id)
    or exists(select 1 from public.day_closures where user_id=old.user_id)
    or exists(select 1 from public.xp_ledger where user_id=old.user_id)
    or exists(select 1 from public.coin_ledger where user_id=old.user_id)
    or exists(select 1 from public.trust_ledger where user_id=old.user_id and (reason is distinct from 'initial_trust' or ref_type is distinct from 'bootstrap')) then
    raise exception 'This account already has calendar or reward history; keep the saved timezone during setup' using errcode='55000';
  end if;
  return new;
end;
$$;
revoke all on function public._guard_profile_calendar_settings() from public, anon, authenticated, service_role;
create trigger guard_profile_calendar_settings
before update of timezone,onboarded_at on public.profiles
for each row execute function public._guard_profile_calendar_settings();
