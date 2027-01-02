-- Optional, owner-selected in-app evening review clock. NULL is off.
-- This is a wall-clock preference in profiles.timezone, not a day closure,
-- alarm, completion action or reward/penalty. Existing RLS and the metadata
-- calendar lock apply; no new table or cross-account privileges.
alter table public.profiles add column evening_review_time time without time zone;
alter table public.profiles add constraint evening_review_clock_minute
  check (evening_review_time is null or (evening_review_time < '24:00'::time and extract(second from evening_review_time)=0));
grant update(evening_review_time) on public.profiles to authenticated;
