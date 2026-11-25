import { RulesConfig } from './types';

export const DEFAULT_RULES_CONFIG: RulesConfig = {
  poke: {
    window_s: 20,           // 3 taps within 20s starts irritation
    reset_s: 120,          // 2 min silence resets poke counter
    threshold_flat: 1,     // 1-2 taps
    threshold_irritated: 3,// 3-5 taps
    threshold_annoyed: 6,  // 6-9 taps
    threshold_angry: 10    // 10+ taps
  },
  toggle_loop: {
    window_s: 60,          // 60 seconds window
    tier_1: 3,             // 3 flips
    tier_2: 5,             // 5 flips
    lock: 6                // 6 flips -> task marking locks
  },
  task_due: {
    grace_period_s: 300,   // 5 minutes grace after scheduled time
    beat3_delay_ms: 4000   // 4s delay between beat 2 and beat 3
  },
  add_delete_loop: {
    window_s: 300,         // 5 minutes
    threshold: 5           // 5 adds and deletes
  },
  bulk_mark: {
    window_s: 15,          // 4+ tasks within 15 seconds
    threshold: 4,
    small_day_max_tasks: 3,// <= 3 tasks on the day
    small_day_window_s: 5, // all tasks within 5 seconds
    late_catchup_hours: 2  // 2+ hours past scheduled time = late catch-up, no penalty
  },
  mark_then_undo: {
    window_s: 120,         // within 2 minutes of bulk mark
    undo_threshold: 3      // 3+ undos
  },
  undo_after_praise: {
    window_s: 20           // undo within 20s of X's acknowledgment/praise
  },
  idle_teasing: {
    warn_s: 300,           // warn at 5 minutes
    close_s: 600,          // close at 10 minutes
    pure_idle_s: 900       // pure idle (no pokes/toggles) at 15 minutes
  },
  tease_score: {
    window_s: 60,          // rolling 60 seconds
    poke_threshold: 6,     // poke past 6 = 1 point each
    poke_points_each: 1,
    toggle_loop_points: 2, // toggle loop = 2 points
    add_delete_points: 2,  // add/delete loop = 2 points
    mark_then_undo_points: 3, // mark_then_undo = 3 points
    lock_threshold: 6,     // marking locks at 6 points
    shutdown_threshold: 10,// shutdown at 10 points
    back_too_soon_window_s: 600 // 10 minutes after cooldown ends
  },
  repetition_suppression_days: 3, // No repeating same line within 3 days (G7)
  silenced_screens: [
    'help',
    'onboarding',
    'camera_proof',
    'shop_confirm'
  ]
};
