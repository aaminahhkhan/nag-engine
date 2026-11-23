-- Milestone 2 hardening (forward-only; do not edit earlier migrations).
--
-- 1. Occurrences dated in the future can no longer be completed. Before this,
--    a user could call ensure_occurrences for many future dates and complete
--    them all today to farm XP.
-- 2. Every status change on an occurrence now takes a per-user advisory lock
--    before the function sums the ledgers. Without it, two completions that
--    run at the same moment could each overwrite user_state with a total that
--    is missing the other one, so user_state would drift from the ledgers.

create function public._guard_occurrence_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_timezone text;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('occurrence_state:' || new.user_id::text, 0)
  );

  if new.status = 'done' and old.status is distinct from 'done' then
    select profiles.timezone into v_timezone
    from public.profiles as profiles
    where profiles.user_id = new.user_id;

    if v_timezone is null then
      raise exception 'Profile not found' using errcode = 'P0002';
    end if;

    if new.occurrence_date
      > public._profile_local_date(pg_catalog.clock_timestamp(), v_timezone)
    then
      raise exception 'Occurrence is in the future' using errcode = '22023';
    end if;
  end if;

  return new;
end;
$function$;

revoke all on function public._guard_occurrence_completion()
  from public, anon, authenticated, service_role;

create trigger task_occurrences_guard_completion
before update of status on public.task_occurrences
for each row
when (old.status is distinct from new.status)
execute function public._guard_occurrence_completion();
