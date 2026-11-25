-- Migration: Teasing, Fatigue, Shutdown & Cooldown (Milestone 8b)
-- Adds detector config, cooldown tables, functions, dev tools, and whitelist extensions.

-- 1. Extend whitelist for new event types
INSERT INTO event_whitelist (event_type)
VALUES ('add_delete_loop'),
       ('bulk_mark'),
       ('mark_then_undo'),
       ('undo_after_praise'),
       ('idle_teasing'),
       ('shutdown_started'),
       ('task_locked'),
       ('task_unlocked');

-- 2. Configuration rows (default values can be overridden via admin UI)
INSERT INTO config (key, value) VALUES
  ('tease_score_window_seconds', '60'),
  ('tease_score_lock_threshold', '6'),
  ('tease_score_shutdown_threshold', '10'),
  ('add_delete_loop_limit', '5'),
  ('add_delete_loop_window_seconds', '300'),
  ('bulk_mark_min_tasks', '4'),
  ('bulk_mark_window_seconds', '15'),
  ('bulk_mark_all_window_seconds', '5'),
  ('mark_then_undo_count', '3'),
  ('mark_then_undo_window_seconds', '120'),
  ('idle_tease_warn_seconds', '300'),
  ('idle_tease_close_seconds', '600'),
  ('cooldown_escalation_seconds_1', '30'),
  ('cooldown_escalation_seconds_2', '120'),
  ('cooldown_escalation_seconds_3', '600'),
  ('cooldown_escalation_seconds_4', '1800'),
  ('dev_tools_enabled', 'false');

-- 3. Table to store cooldown action results (for idempotency & diagnostics)
CREATE TABLE IF NOT EXISTS cooldown_action_results (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  event_id uuid NOT NULL,
  reason text NOT NULL,
  cooldown_until timestamp with time zone NOT NULL,
  created_at timestamp with time zone DEFAULT now()
);

-- 4. Function to start cooldown (idempotent)
CREATE OR REPLACE FUNCTION start_cooldown(client_event_id uuid, reason text)
RETURNS void AS $$
DECLARE
  v_user_id uuid;
  v_existing timestamp with time zone;
  v_today date := (now() AT TIME ZONE (SELECT timezone FROM user_state WHERE user_id = auth.uid()))::date;
  v_shutdowns int;
  v_duration int;
BEGIN
  SELECT user_id INTO v_user_id FROM events WHERE id = client_event_id;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  SELECT cooldown_until INTO v_existing FROM user_state WHERE user_id = v_user_id;
  IF v_existing IS NOT NULL AND v_existing > now() THEN
    -- already in cooldown, do nothing (idempotent)
    RETURN;
  END IF;

  -- determine escalation based on shutdowns_today (reset at midnight)
  SELECT shutdowns_today, last_shutdown_date INTO v_shutdowns, v_existing FROM user_state WHERE user_id = v_user_id;
  IF v_existing IS NULL OR v_existing <> v_today THEN
    v_shutdowns := 0; -- reset at midnight
  END IF;

  CASE v_shutdowns + 1
    WHEN 1 THEN v_duration := (SELECT value::int FROM config WHERE key = 'cooldown_escalation_seconds_1');
    WHEN 2 THEN v_duration := (SELECT value::int FROM config WHERE key = 'cooldown_escalation_seconds_2');
    WHEN 3 THEN v_duration := (SELECT value::int FROM config WHERE key = 'cooldown_escalation_seconds_3');
    ELSE v_duration := (SELECT value::int FROM config WHERE key = 'cooldown_escalation_seconds_4');
  END CASE;

  UPDATE user_state SET
    cooldown_until = now() + make_interval(secs => v_duration),
    shutdowns_today = v_shutdowns + 1,
    last_shutdown_date = v_today
  WHERE user_id = v_user_id;

  INSERT INTO cooldown_action_results (user_id, event_id, reason, cooldown_until)
  VALUES (v_user_id, client_event_id, reason, now() + make_interval(secs => v_duration));
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 5. Guard trigger to reject mutations during cooldown
CREATE OR REPLACE FUNCTION _assert_not_in_cooldown()
RETURNS trigger AS $$
BEGIN
  IF (SELECT cooldown_until FROM user_state WHERE user_id = auth.uid()) > now() THEN
    RAISE EXCEPTION 'Operation blocked: cooldown active until %', (SELECT cooldown_until FROM user_state WHERE user_id = auth.uid());
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply the guard to tables that modify task state
CREATE TRIGGER guard_task_mutations BEFORE INSERT OR UPDATE ON tasks
FOR EACH ROW EXECUTE FUNCTION _assert_not_in_cooldown();

-- 6. Dev tool functions (require dev_tools_enabled flag)
CREATE OR REPLACE FUNCTION dev_seed_tease_days(n int)
RETURNS void AS $$
DECLARE i int := 0;
BEGIN
  IF (SELECT value FROM config WHERE key='dev_tools_enabled') <> 'true' THEN
    RAISE EXCEPTION 'Dev tools disabled';
  END IF;
  WHILE i < n LOOP
    PERFORM seed_fake_tease_day(auth.uid(), i);
    i := i + 1;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION dev_clear_tease_days()
RETURNS void AS $$
BEGIN
  IF (SELECT value FROM config WHERE key='dev_tools_enabled') <> 'true' THEN
    RAISE EXCEPTION 'Dev tools disabled';
  END IF;
  DELETE FROM tease_events WHERE user_id = auth.uid();
END;
$$ LANGUAGE plpgsql;

-- 7. Helper to seed a single fake tease day (internal)
CREATE OR REPLACE FUNCTION seed_fake_tease_day(p_user uuid, p_offset int)
RETURNS void AS $$
BEGIN
  INSERT INTO events (id, user_id, event_type, payload, created_at)
  VALUES (gen_random_uuid(), p_user, 'poke', '{}', now() - make_interval(days => p_offset));
  -- Additional fake events (toggles, adds, deletes, marks) can be added here for realism.
END;
$$ LANGUAGE plpgsql;

-- End of migration
