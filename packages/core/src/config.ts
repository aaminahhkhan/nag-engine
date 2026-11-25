// Existing config import/export
export const DEFAULT_RULES_CONFIG = {
  // Existing keys ...
  // New Teasing & Cooldown config values
  tease_score_window_seconds: 60,
  tease_score_lock_threshold: 6,
  tease_score_shutdown_threshold: 10,
  add_delete_loop_limit: 5,
  add_delete_loop_window_seconds: 300,
  bulk_mark_min_tasks: 4,
  bulk_mark_window_seconds: 15,
  bulk_mark_all_window_seconds: 5,
  mark_then_undo_count: 3,
  mark_then_undo_window_seconds: 120,
  idle_tease_warn_seconds: 300,
  idle_tease_close_seconds: 600,
  cooldown_escalation_seconds_1: 30,
  cooldown_escalation_seconds_2: 120,
  cooldown_escalation_seconds_3: 600,
  cooldown_escalation_seconds_4: 1800,
  dev_tools_enabled: false,
};
