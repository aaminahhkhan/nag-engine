-- Real canonical one-off moves; old UI telemetry is never proof of postponement.
-- This private wrapper runs under the existing per-owner calendar lock and
-- retains every original wall-clock, conflict, status and stale-review guard.
create or replace function public.allowed_event_types()
returns text[]
language sql
immutable
as $$
  select array[
    'app_opened',
    'app_closed',
    'screen_viewed',
    'x_poked',
    'task_created',
    'task_edited',
    'task_deleted',
    'task_completed',
    'task_uncompleted',
    'task_rescheduled',
    'task_move_confirmed',
    'prayer_marked',
    'prayer_unmarked',
    'prayer_day_locked',
    'promise_created',
    'promise_deleted',
    'promise_broken',
    'vow_checked_in',
    'achievement_claimed',
    'nag_shown',
    'nag_dismissed',
    'day_closed',
    'add_delete_loop',
    'bulk_mark',
    'mark_then_undo',
    'undo_after_praise',
    'idle_teasing',
    'shutdown_started',
    'task_locked',
    'task_unlocked'
  ]::text[];
$$;

revoke all on function public.allowed_event_types() from public, anon, authenticated, service_role;
grant execute on function public.allowed_event_types() to authenticated, service_role;

create index events_confirmed_later_move_idx on public.events
 (user_id,(payload->>'occurrence_id'),occurred_at)
 where type='task_move_confirmed' and payload->>'later'='true';

alter function lifequest_private._calendar_base_move_one_off_task(uuid,timestamptz,integer,date,date,time,jsonb)
  rename to _move_one_off_with_calendar_checks;
revoke all on function lifequest_private._move_one_off_with_calendar_checks(uuid,timestamptz,integer,date,date,time,jsonb)
  from public,anon,authenticated,service_role;
create function lifequest_private._calendar_base_move_one_off_task(
 p_occurrence_id uuid,p_expected_at timestamptz,p_expected_duration integer,
 p_expected_day date,p_target_day date,p_time time,p_study_blocks jsonb default '[]'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 before_row public.task_occurrences%rowtype;
 after_row public.task_occurrences%rowtype;
 result jsonb;
 last_done timestamptz;
 later boolean;
 move_count integer;
begin
 if uid is null then raise exception 'Authentication required' using errcode='28000'; end if;
 perform lifequest_private.lock_calendar(uid);
 select * into before_row from public.task_occurrences where user_id=uid and id=p_occurrence_id;
 result:=lifequest_private._move_one_off_with_calendar_checks(p_occurrence_id,p_expected_at,p_expected_duration,p_expected_day,p_target_day,p_time,p_study_blocks);
 if result->>'outcome' is distinct from 'moved' or before_row.id is null then return result; end if;
 select * into after_row from public.task_occurrences where user_id=uid and id=p_occurrence_id;
 if after_row.id is null or after_row.scheduled_at is null then
   raise exception 'Canonical move did not preserve the occurrence' using errcode='40001';
 end if;
 -- Initial time assignment, same-instant retry, earlier moves, routine repair
 -- and timezone remapping are not later postponements.
 later:=before_row.scheduled_at is not null and after_row.scheduled_at>before_row.scheduled_at;
 select max(e.occurred_at) into last_done from public.occurrence_action_results a
   join public.events e on e.user_id=a.user_id and e.client_event_id=a.client_event_id and e.type='task_completed'
   where a.user_id=uid and a.action='complete' and a.occurrence_id=p_occurrence_id;
 select count(*)::integer into move_count from public.events
   where user_id=uid and type='task_move_confirmed' and payload->>'occurrence_id'=p_occurrence_id::text
   and payload->>'later'='true' and (last_done is null or occurred_at>last_done);
 if later then move_count:=move_count+1;end if;
 insert into public.events(user_id,client_event_id,type,payload,screen,occurred_at,received_at)
 values(uid,pg_catalog.gen_random_uuid(),'task_move_confirmed',
   pg_catalog.jsonb_build_object('task_id',after_row.task_id,'occurrence_id',after_row.id,
     'from',before_row.scheduled_at,'to',after_row.scheduled_at,
     'from_day',before_row.occurrence_date,'to_day',after_row.occurrence_date,
     'later',later,'later_count',move_count),'agenda',public._now(),clock_timestamp());
 return result;
end;
$$;
revoke all on function lifequest_private._calendar_base_move_one_off_task(uuid,timestamptz,integer,date,date,time,jsonb)
 from public,anon,authenticated,service_role;
