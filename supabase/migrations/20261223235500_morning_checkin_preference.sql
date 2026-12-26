-- Explicit in-app morning check-in invitation. NULL means off. Same owner
-- and guarded profile metadata path as the existing evening preference.
alter table public.profiles add column morning_review_time time without time zone;
alter table public.profiles add constraint morning_review_clock_minute
 check (morning_review_time is null or (morning_review_time < '24:00'::time and extract(second from morning_review_time)=0));
grant update(morning_review_time) on public.profiles to authenticated;
