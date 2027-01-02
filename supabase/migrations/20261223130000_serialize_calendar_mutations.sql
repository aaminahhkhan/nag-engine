-- Serialize date-sensitive canonical mutations per authenticated owner.
-- The private originals keep their authorization/ledger/receipt logic;
-- wrappers acquire one lock BEFORE reading the calendar or taking narrower
-- task/wallet locks. Nested canonical calls reenter the same transaction lock.
create function lifequest_private.lock_calendar(p_owner uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_owner is not null then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('lifequest_calendar:'||p_owner::text,0));
  end if;
end;
$$;
revoke all on function lifequest_private.lock_calendar(uuid) from public,anon,authenticated,service_role;

-- Direct REST edits obtain their row lock before a trigger runs. Never wait
-- for the calendar advisory lock from there: try-lock or return a retryable
-- conflict, avoiding advisory-vs-row deadlocks with a reviewed apply.
create function lifequest_private.try_calendar_metadata_lock()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if current_user in ('authenticated','anon') then
    if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('lifequest_calendar:'||old.user_id::text,0)) then
      raise exception 'Your calendar is changing. Refresh and try again.' using errcode='40001';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function lifequest_private.try_calendar_metadata_lock() from public,anon,authenticated,service_role;
create trigger calendar_task_metadata_lock before update on public.tasks
for each row execute function lifequest_private.try_calendar_metadata_lock();
create trigger calendar_profile_metadata_lock before update on public.profiles
for each row execute function lifequest_private.try_calendar_metadata_lock();

alter function public.adjust_trust(uuid,integer,text,text,uuid) set schema lifequest_private;
alter function lifequest_private.adjust_trust(uuid,integer,text,text,uuid) rename to _calendar_base_adjust_trust;
revoke all on function lifequest_private._calendar_base_adjust_trust(uuid,integer,text,text,uuid) from public,anon,authenticated,service_role;
create function public.adjust_trust(p_user_id uuid, p_delta integer, p_reason text, p_ref_type text DEFAULT NULL::text, p_ref_id uuid DEFAULT NULL::uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(p_user_id);
  return lifequest_private._calendar_base_adjust_trust(p_user_id, p_delta, p_reason, p_ref_type, p_ref_id);
end;
$$;
revoke all on function public.adjust_trust(uuid,integer,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.adjust_trust(uuid,integer,text,text,uuid) to service_role;

alter function public.apply_owned_shutdown_cooldown(uuid,uuid,text,timestamp with time zone) set schema lifequest_private;
alter function lifequest_private.apply_owned_shutdown_cooldown(uuid,uuid,text,timestamp with time zone) rename to _calendar_base_apply_owned_shutdown_cooldown;
revoke all on function lifequest_private._calendar_base_apply_owned_shutdown_cooldown(uuid,uuid,text,timestamp with time zone) from public,anon,authenticated,service_role;
create function public.apply_owned_shutdown_cooldown(p_expected_owner uuid, p_request_id uuid, p_reason text, p_requested_at timestamp with time zone)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_apply_owned_shutdown_cooldown(p_expected_owner, p_request_id, p_reason, p_requested_at);
end;
$$;
revoke all on function public.apply_owned_shutdown_cooldown(uuid,uuid,text,timestamp with time zone) from public,anon,authenticated,service_role;
grant execute on function public.apply_owned_shutdown_cooldown(uuid,uuid,text,timestamp with time zone) to authenticated;

alter function public.apply_owned_toggle_lock(uuid,uuid,uuid,uuid) set schema lifequest_private;
alter function lifequest_private.apply_owned_toggle_lock(uuid,uuid,uuid,uuid) rename to _calendar_base_apply_owned_toggle_lock;
revoke all on function lifequest_private._calendar_base_apply_owned_toggle_lock(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
create function public.apply_owned_toggle_lock(p_expected_owner uuid, p_trigger_event_id uuid, p_occurrence_id uuid, p_revert_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_apply_owned_toggle_lock(p_expected_owner, p_trigger_event_id, p_occurrence_id, p_revert_event_id);
end;
$$;
revoke all on function public.apply_owned_toggle_lock(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.apply_owned_toggle_lock(uuid,uuid,uuid,uuid) to authenticated;

alter function public.apply_shutdown_cooldown(integer,text) set schema lifequest_private;
alter function lifequest_private.apply_shutdown_cooldown(integer,text) rename to _calendar_base_apply_shutdown_cooldown;
revoke all on function lifequest_private._calendar_base_apply_shutdown_cooldown(integer,text) from public,anon,authenticated,service_role;
create function public.apply_shutdown_cooldown(p_base_seconds integer DEFAULT 30, p_reason text DEFAULT 'teasing'::text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_apply_shutdown_cooldown(p_base_seconds, p_reason);
end;
$$;
revoke all on function public.apply_shutdown_cooldown(integer,text) from public,anon,authenticated,service_role;
grant execute on function public.apply_shutdown_cooldown(integer,text) to authenticated,service_role;

alter function public.apply_task_lock(uuid,integer,text) set schema lifequest_private;
alter function lifequest_private.apply_task_lock(uuid,integer,text) rename to _calendar_base_apply_task_lock;
revoke all on function lifequest_private._calendar_base_apply_task_lock(uuid,integer,text) from public,anon,authenticated,service_role;
create function public.apply_task_lock(p_task_id uuid, p_duration_seconds integer DEFAULT 120, p_reason text DEFAULT 'toggle_loop'::text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_apply_task_lock(p_task_id, p_duration_seconds, p_reason);
end;
$$;
revoke all on function public.apply_task_lock(uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.apply_task_lock(uuid,integer,text) to authenticated,service_role;

alter function public.close_day(date) set schema lifequest_private;
alter function lifequest_private.close_day(date) rename to _calendar_base_close_day;
revoke all on function lifequest_private._calendar_base_close_day(date) from public,anon,authenticated,service_role;
create function public.close_day(p_date date)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_close_day(p_date);
end;
$$;
revoke all on function public.close_day(date) from public,anon,authenticated,service_role;
grant execute on function public.close_day(date) to authenticated,service_role;

alter function public.complete_occurrence(uuid,uuid) set schema lifequest_private;
alter function lifequest_private.complete_occurrence(uuid,uuid) rename to _calendar_base_complete_occurrence;
revoke all on function lifequest_private._calendar_base_complete_occurrence(uuid,uuid) from public,anon,authenticated,service_role;
create function public.complete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_complete_occurrence(p_occurrence_id, p_client_event_id);
end;
$$;
revoke all on function public.complete_occurrence(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.complete_occurrence(uuid,uuid) to authenticated;

alter function public.create_chat_task_batch(uuid,uuid,jsonb) set schema lifequest_private;
alter function lifequest_private.create_chat_task_batch(uuid,uuid,jsonb) rename to _calendar_base_create_chat_task_batch;
revoke all on function lifequest_private._calendar_base_create_chat_task_batch(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
create function public.create_chat_task_batch(p_expected_owner uuid, p_request_id uuid, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_create_chat_task_batch(p_expected_owner, p_request_id, p_rows);
end;
$$;
revoke all on function public.create_chat_task_batch(uuid,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.create_chat_task_batch(uuid,uuid,jsonb) to authenticated;

alter function public.create_promise(text,text,jsonb,timestamp with time zone) set schema lifequest_private;
alter function lifequest_private.create_promise(text,text,jsonb,timestamp with time zone) rename to _calendar_base_create_promise;
revoke all on function lifequest_private._calendar_base_create_promise(text,text,jsonb,timestamp with time zone) from public,anon,authenticated,service_role;
create function public.create_promise(p_text text, p_check_type text DEFAULT 'vow'::text, p_params jsonb DEFAULT '{}'::jsonb, p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_create_promise(p_text, p_check_type, p_params, p_ends_at);
end;
$$;
revoke all on function public.create_promise(text,text,jsonb,timestamp with time zone) from public,anon,authenticated,service_role;
grant execute on function public.create_promise(text,text,jsonb,timestamp with time zone) to authenticated,service_role;

alter function public.create_task(text,text,smallint,boolean,time without time zone,integer,jsonb,date) set schema lifequest_private;
alter function lifequest_private.create_task(text,text,smallint,boolean,time without time zone,integer,jsonb,date) rename to _calendar_base_create_task;
revoke all on function lifequest_private._calendar_base_create_task(text,text,smallint,boolean,time without time zone,integer,jsonb,date) from public,anon,authenticated,service_role;
create function public.create_task(p_title text, p_kind text, p_effort smallint, p_important boolean, p_schedule_time time without time zone, p_duration_min integer, p_recurrence jsonb, p_occurrence_date date)
returns TABLE(task_id uuid, occurrence_id uuid) language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return query select * from lifequest_private._calendar_base_create_task(p_title, p_kind, p_effort, p_important, p_schedule_time, p_duration_min, p_recurrence, p_occurrence_date);
end;
$$;
revoke all on function public.create_task(text,text,smallint,boolean,time without time zone,integer,jsonb,date) from public,anon,authenticated,service_role;
grant execute on function public.create_task(text,text,smallint,boolean,time without time zone,integer,jsonb,date) to authenticated;

alter function public.delete_task(uuid,uuid) set schema lifequest_private;
alter function lifequest_private.delete_task(uuid,uuid) rename to _calendar_base_delete_task;
revoke all on function lifequest_private._calendar_base_delete_task(uuid,uuid) from public,anon,authenticated,service_role;
create function public.delete_task(p_task_id uuid, p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_delete_task(p_task_id, p_client_event_id);
end;
$$;
revoke all on function public.delete_task(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.delete_task(uuid,uuid) to authenticated,service_role;

alter function public.dismiss_nag(uuid) set schema lifequest_private;
alter function lifequest_private.dismiss_nag(uuid) rename to _calendar_base_dismiss_nag;
revoke all on function lifequest_private._calendar_base_dismiss_nag(uuid) from public,anon,authenticated,service_role;
create function public.dismiss_nag(p_nag_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_dismiss_nag(p_nag_id);
end;
$$;
revoke all on function public.dismiss_nag(uuid) from public,anon,authenticated,service_role;
grant execute on function public.dismiss_nag(uuid) to authenticated,service_role;

alter function public.edit_reviewed_routine_clock(uuid,jsonb,text,date,text,smallint,boolean,integer,jsonb,time without time zone) set schema lifequest_private;
alter function lifequest_private.edit_reviewed_routine_clock(uuid,jsonb,text,date,text,smallint,boolean,integer,jsonb,time without time zone) rename to _calendar_base_edit_reviewed_routine_clock;
revoke all on function lifequest_private._calendar_base_edit_reviewed_routine_clock(uuid,jsonb,text,date,text,smallint,boolean,integer,jsonb,time without time zone) from public,anon,authenticated,service_role;
create function public.edit_reviewed_routine_clock(p_task_id uuid, p_expected jsonb, p_expected_timezone text, p_expected_day date, p_title text, p_effort smallint, p_important boolean, p_duration_min integer, p_days jsonb, p_clock time without time zone)
returns text language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_edit_reviewed_routine_clock(p_task_id, p_expected, p_expected_timezone, p_expected_day, p_title, p_effort, p_important, p_duration_min, p_days, p_clock);
end;
$$;
revoke all on function public.edit_reviewed_routine_clock(uuid,jsonb,text,date,text,smallint,boolean,integer,jsonb,time without time zone) from public,anon,authenticated,service_role;
grant execute on function public.edit_reviewed_routine_clock(uuid,jsonb,text,date,text,smallint,boolean,integer,jsonb,time without time zone) to authenticated;

alter function public.edit_routine_task(uuid,jsonb,text,smallint,boolean,integer,jsonb) set schema lifequest_private;
alter function lifequest_private.edit_routine_task(uuid,jsonb,text,smallint,boolean,integer,jsonb) rename to _calendar_base_edit_routine_task;
revoke all on function lifequest_private._calendar_base_edit_routine_task(uuid,jsonb,text,smallint,boolean,integer,jsonb) from public,anon,authenticated,service_role;
create function public.edit_routine_task(p_task_id uuid, p_expected jsonb, p_title text, p_effort smallint, p_important boolean, p_duration_min integer, p_days jsonb)
returns text language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_edit_routine_task(p_task_id, p_expected, p_title, p_effort, p_important, p_duration_min, p_days);
end;
$$;
revoke all on function public.edit_routine_task(uuid,jsonb,text,smallint,boolean,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.edit_routine_task(uuid,jsonb,text,smallint,boolean,integer,jsonb) to authenticated;

alter function public.end_promise(uuid) set schema lifequest_private;
alter function lifequest_private.end_promise(uuid) rename to _calendar_base_end_promise;
revoke all on function lifequest_private._calendar_base_end_promise(uuid) from public,anon,authenticated,service_role;
create function public.end_promise(p_promise_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_end_promise(p_promise_id);
end;
$$;
revoke all on function public.end_promise(uuid) from public,anon,authenticated,service_role;
grant execute on function public.end_promise(uuid) to authenticated,service_role;

alter function public.ensure_occurrences(date) set schema lifequest_private;
alter function lifequest_private.ensure_occurrences(date) rename to _calendar_base_ensure_occurrences;
revoke all on function lifequest_private._calendar_base_ensure_occurrences(date) from public,anon,authenticated,service_role;
create function public.ensure_occurrences(p_date date)
returns integer language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_ensure_occurrences(p_date);
end;
$$;
revoke all on function public.ensure_occurrences(date) from public,anon,authenticated,service_role;
grant execute on function public.ensure_occurrences(date) to authenticated;

alter function public.ensure_prayer_occurrences(date,jsonb) set schema lifequest_private;
alter function lifequest_private.ensure_prayer_occurrences(date,jsonb) rename to _calendar_base_ensure_prayer_occurrences;
revoke all on function lifequest_private._calendar_base_ensure_prayer_occurrences(date,jsonb) from public,anon,authenticated,service_role;
create function public.ensure_prayer_occurrences(p_date date, p_windows jsonb)
returns integer language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_ensure_prayer_occurrences(p_date, p_windows);
end;
$$;
revoke all on function public.ensure_prayer_occurrences(date,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.ensure_prayer_occurrences(date,jsonb) to authenticated,service_role;

alter function public.ensure_prayer_occurrences(date) set schema lifequest_private;
alter function lifequest_private.ensure_prayer_occurrences(date) rename to _calendar_base_ensure_prayer_occurrences;
revoke all on function lifequest_private._calendar_base_ensure_prayer_occurrences(date) from public,anon,authenticated,service_role;
create function public.ensure_prayer_occurrences(p_date date)
returns integer language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_ensure_prayer_occurrences(p_date);
end;
$$;
revoke all on function public.ensure_prayer_occurrences(date) from public,anon,authenticated,service_role;
grant execute on function public.ensure_prayer_occurrences(date) to authenticated,service_role;

alter function public.evaluate_promises(date) set schema lifequest_private;
alter function lifequest_private.evaluate_promises(date) rename to _calendar_base_evaluate_promises;
revoke all on function lifequest_private._calendar_base_evaluate_promises(date) from public,anon,authenticated,service_role;
create function public.evaluate_promises(p_date date DEFAULT NULL::date)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_evaluate_promises(p_date);
end;
$$;
revoke all on function public.evaluate_promises(date) from public,anon,authenticated,service_role;
grant execute on function public.evaluate_promises(date) to authenticated,service_role;

alter function public.focus_reward_action(text,uuid,integer) set schema lifequest_private;
alter function lifequest_private.focus_reward_action(text,uuid,integer) rename to _calendar_base_focus_reward_action;
revoke all on function lifequest_private._calendar_base_focus_reward_action(text,uuid,integer) from public,anon,authenticated,service_role;
create function public.focus_reward_action(p_action text, p_session_id uuid DEFAULT NULL::uuid, p_minutes integer DEFAULT NULL::integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_focus_reward_action(p_action, p_session_id, p_minutes);
end;
$$;
revoke all on function public.focus_reward_action(text,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.focus_reward_action(text,uuid,integer) to authenticated;

alter function public.import_guest_task(uuid,text,text,smallint,boolean,time without time zone,integer,jsonb,date) set schema lifequest_private;
alter function lifequest_private.import_guest_task(uuid,text,text,smallint,boolean,time without time zone,integer,jsonb,date) rename to _calendar_base_import_guest_task;
revoke all on function lifequest_private._calendar_base_import_guest_task(uuid,text,text,smallint,boolean,time without time zone,integer,jsonb,date) from public,anon,authenticated,service_role;
create function public.import_guest_task(p_import_id uuid, p_title text, p_kind text, p_effort smallint, p_important boolean, p_schedule_time time without time zone, p_duration_min integer, p_recurrence jsonb, p_occurrence_date date)
returns TABLE(task_id uuid, occurrence_id uuid, imported boolean) language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return query select * from lifequest_private._calendar_base_import_guest_task(p_import_id, p_title, p_kind, p_effort, p_important, p_schedule_time, p_duration_min, p_recurrence, p_occurrence_date);
end;
$$;
revoke all on function public.import_guest_task(uuid,text,text,smallint,boolean,time without time zone,integer,jsonb,date) from public,anon,authenticated,service_role;
grant execute on function public.import_guest_task(uuid,text,text,smallint,boolean,time without time zone,integer,jsonb,date) to authenticated;

alter function public.mark_prayer(uuid,uuid) set schema lifequest_private;
alter function lifequest_private.mark_prayer(uuid,uuid) rename to _calendar_base_mark_prayer;
revoke all on function lifequest_private._calendar_base_mark_prayer(uuid,uuid) from public,anon,authenticated,service_role;
create function public.mark_prayer(p_occurrence_id uuid, p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_mark_prayer(p_occurrence_id, p_client_event_id);
end;
$$;
revoke all on function public.mark_prayer(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.mark_prayer(uuid,uuid) to authenticated,service_role;

alter function public.mark_prayer(text,date,uuid) set schema lifequest_private;
alter function lifequest_private.mark_prayer(text,date,uuid) rename to _calendar_base_mark_prayer;
revoke all on function lifequest_private._calendar_base_mark_prayer(text,date,uuid) from public,anon,authenticated,service_role;
create function public.mark_prayer(p_prayer text, p_date date, p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_mark_prayer(p_prayer, p_date, p_client_event_id);
end;
$$;
revoke all on function public.mark_prayer(text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.mark_prayer(text,date,uuid) to authenticated,service_role;

alter function public.move_one_off_task(uuid,timestamp with time zone,integer,date,date,time without time zone,jsonb) set schema lifequest_private;
alter function lifequest_private.move_one_off_task(uuid,timestamp with time zone,integer,date,date,time without time zone,jsonb) rename to _calendar_base_move_one_off_task;
revoke all on function lifequest_private._calendar_base_move_one_off_task(uuid,timestamp with time zone,integer,date,date,time without time zone,jsonb) from public,anon,authenticated,service_role;
create function public.move_one_off_task(p_occurrence_id uuid, p_expected_at timestamp with time zone, p_expected_duration integer, p_expected_day date, p_target_day date, p_time time without time zone, p_study_blocks jsonb DEFAULT '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_move_one_off_task(p_occurrence_id, p_expected_at, p_expected_duration, p_expected_day, p_target_day, p_time, p_study_blocks);
end;
$$;
revoke all on function public.move_one_off_task(uuid,timestamp with time zone,integer,date,date,time without time zone,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.move_one_off_task(uuid,timestamp with time zone,integer,date,date,time without time zone,jsonb) to authenticated;

alter function public.prepare_routine_week(date) set schema lifequest_private;
alter function lifequest_private.prepare_routine_week(date) rename to _calendar_base_prepare_routine_week;
revoke all on function lifequest_private._calendar_base_prepare_routine_week(date) from public,anon,authenticated,service_role;
create function public.prepare_routine_week(p_date date)
returns integer language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_prepare_routine_week(p_date);
end;
$$;
revoke all on function public.prepare_routine_week(date) from public,anon,authenticated,service_role;
grant execute on function public.prepare_routine_week(date) to authenticated;

alter function public.record_nag(text,text,text,uuid,text) set schema lifequest_private;
alter function lifequest_private.record_nag(text,text,text,uuid,text) rename to _calendar_base_record_nag;
revoke all on function lifequest_private._calendar_base_record_nag(text,text,text,uuid,text) from public,anon,authenticated,service_role;
create function public.record_nag(p_rule_id text, p_line_text text DEFAULT NULL::text, p_delivered_via text DEFAULT 'bubble'::text, p_task_id uuid DEFAULT NULL::uuid, p_line_id text DEFAULT NULL::text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_record_nag(p_rule_id, p_line_text, p_delivered_via, p_task_id, p_line_id);
end;
$$;
revoke all on function public.record_nag(text,text,text,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.record_nag(text,text,text,uuid,text) to authenticated,service_role;

alter function public.record_promise_result(uuid,text,date) set schema lifequest_private;
alter function lifequest_private.record_promise_result(uuid,text,date) rename to _calendar_base_record_promise_result;
revoke all on function lifequest_private._calendar_base_record_promise_result(uuid,text,date) from public,anon,authenticated,service_role;
create function public.record_promise_result(p_promise_id uuid, p_result text, p_result_date date DEFAULT NULL::date)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_record_promise_result(p_promise_id, p_result, p_result_date);
end;
$$;
revoke all on function public.record_promise_result(uuid,text,date) from public,anon,authenticated,service_role;
grant execute on function public.record_promise_result(uuid,text,date) to authenticated,service_role;

alter function public.repair_routine_occurrence_clock(uuid,time without time zone,integer,date,text,time without time zone,jsonb) set schema lifequest_private;
alter function lifequest_private.repair_routine_occurrence_clock(uuid,time without time zone,integer,date,text,time without time zone,jsonb) rename to _calendar_base_repair_routine_occurrence_clock;
revoke all on function lifequest_private._calendar_base_repair_routine_occurrence_clock(uuid,time without time zone,integer,date,text,time without time zone,jsonb) from public,anon,authenticated,service_role;
create function public.repair_routine_occurrence_clock(p_occurrence_id uuid, p_expected_clock time without time zone, p_expected_duration integer, p_expected_day date, p_expected_timezone text, p_time time without time zone, p_study_blocks jsonb DEFAULT '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_repair_routine_occurrence_clock(p_occurrence_id, p_expected_clock, p_expected_duration, p_expected_day, p_expected_timezone, p_time, p_study_blocks);
end;
$$;
revoke all on function public.repair_routine_occurrence_clock(uuid,time without time zone,integer,date,text,time without time zone,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.repair_routine_occurrence_clock(uuid,time without time zone,integer,date,text,time without time zone,jsonb) to authenticated;

alter function public.save_reviewed_prayer_location(text,jsonb,date,numeric,numeric,integer,integer,jsonb) set schema lifequest_private;
alter function lifequest_private.save_reviewed_prayer_location(text,jsonb,date,numeric,numeric,integer,integer,jsonb) rename to _calendar_base_save_reviewed_prayer_location;
revoke all on function lifequest_private._calendar_base_save_reviewed_prayer_location(text,jsonb,date,numeric,numeric,integer,integer,jsonb) from public,anon,authenticated,service_role;
create function public.save_reviewed_prayer_location(p_expected_timezone text, p_expected_location jsonb, p_day date, p_lat numeric, p_lng numeric, p_method integer, p_school integer, p_times jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_save_reviewed_prayer_location(p_expected_timezone, p_expected_location, p_day, p_lat, p_lng, p_method, p_school, p_times);
end;
$$;
revoke all on function public.save_reviewed_prayer_location(text,jsonb,date,numeric,numeric,integer,integer,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.save_reviewed_prayer_location(text,jsonb,date,numeric,numeric,integer,integer,jsonb) to authenticated;

alter function public.start_cooldown(uuid,text) set schema lifequest_private;
alter function lifequest_private.start_cooldown(uuid,text) rename to _calendar_base_start_cooldown;
revoke all on function lifequest_private._calendar_base_start_cooldown(uuid,text) from public,anon,authenticated,service_role;
create function public.start_cooldown(p_client_event_id uuid, p_reason text DEFAULT 'tease_score'::text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_start_cooldown(p_client_event_id, p_reason);
end;
$$;
revoke all on function public.start_cooldown(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.start_cooldown(uuid,text) to authenticated,service_role;

alter function public.uncomplete_occurrence(uuid,uuid) set schema lifequest_private;
alter function lifequest_private.uncomplete_occurrence(uuid,uuid) rename to _calendar_base_uncomplete_occurrence;
revoke all on function lifequest_private._calendar_base_uncomplete_occurrence(uuid,uuid) from public,anon,authenticated,service_role;
create function public.uncomplete_occurrence(p_occurrence_id uuid, p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_uncomplete_occurrence(p_occurrence_id, p_client_event_id);
end;
$$;
revoke all on function public.uncomplete_occurrence(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.uncomplete_occurrence(uuid,uuid) to authenticated;

alter function public.unmark_prayer(uuid,uuid) set schema lifequest_private;
alter function lifequest_private.unmark_prayer(uuid,uuid) rename to _calendar_base_unmark_prayer;
revoke all on function lifequest_private._calendar_base_unmark_prayer(uuid,uuid) from public,anon,authenticated,service_role;
create function public.unmark_prayer(p_occurrence_id uuid, p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_unmark_prayer(p_occurrence_id, p_client_event_id);
end;
$$;
revoke all on function public.unmark_prayer(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.unmark_prayer(uuid,uuid) to authenticated,service_role;

alter function public.unmark_prayer(text,date,uuid) set schema lifequest_private;
alter function lifequest_private.unmark_prayer(text,date,uuid) rename to _calendar_base_unmark_prayer;
revoke all on function lifequest_private._calendar_base_unmark_prayer(text,date,uuid) from public,anon,authenticated,service_role;
create function public.unmark_prayer(p_prayer text, p_date date, p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_unmark_prayer(p_prayer, p_date, p_client_event_id);
end;
$$;
revoke all on function public.unmark_prayer(text,date,uuid) from public,anon,authenticated,service_role;
grant execute on function public.unmark_prayer(text,date,uuid) to authenticated,service_role;

alter function public.vow_checkin(uuid,boolean,uuid) set schema lifequest_private;
alter function lifequest_private.vow_checkin(uuid,boolean,uuid) rename to _calendar_base_vow_checkin;
revoke all on function lifequest_private._calendar_base_vow_checkin(uuid,boolean,uuid) from public,anon,authenticated,service_role;
create function public.vow_checkin(p_promise_id uuid, p_kept boolean, p_client_event_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_vow_checkin(p_promise_id, p_kept, p_client_event_id);
end;
$$;
revoke all on function public.vow_checkin(uuid,boolean,uuid) from public,anon,authenticated,service_role;
grant execute on function public.vow_checkin(uuid,boolean,uuid) to authenticated,service_role;

alter function public.x_rewards_action(text,text) set schema lifequest_private;
alter function lifequest_private.x_rewards_action(text,text) rename to _calendar_base_x_rewards_action;
revoke all on function lifequest_private._calendar_base_x_rewards_action(text,text) from public,anon,authenticated,service_role;
create function public.x_rewards_action(p_action text DEFAULT 'view'::text, p_item text DEFAULT NULL::text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  perform lifequest_private.lock_calendar(auth.uid());
  return lifequest_private._calendar_base_x_rewards_action(p_action, p_item);
end;
$$;
revoke all on function public.x_rewards_action(text,text) from public,anon,authenticated,service_role;
grant execute on function public.x_rewards_action(text,text) to authenticated;
