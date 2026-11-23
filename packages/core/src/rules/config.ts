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
  repetition_suppression_days: 3, // No repeating same line within 3 days (G7)
  silenced_screens: [
    'help',
    'onboarding',
    'camera_proof',
    'shop_confirm'
  ]
};
