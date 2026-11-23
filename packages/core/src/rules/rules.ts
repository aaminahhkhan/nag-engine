import { Rule, Signal, UserState, EngineContext } from './types';

export const FIRST_THREE_RULES: Rule[] = [
  // 1. Toggle loop lock (Priority 100 - Lock)
  {
    id: 'D1_toggle_loop_lock',
    enabled: true,
    family: 'chaos',
    detector: 'toggle_loop',
    priority: 100,
    cooldown_s: 120, // 2 min lock
    daily_cap: 10,
    speaker: 'X',
    pool_id: 'D1_lock',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.tier === 'lock'
  },

  // 2. Toggle loop tier 2 (Priority 80)
  {
    id: 'D1_toggle_loop_tier2',
    enabled: true,
    family: 'tease',
    detector: 'toggle_loop',
    priority: 80,
    cooldown_s: 60,
    daily_cap: 15,
    speaker: 'X',
    pool_id: 'D1_tier_2',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.tier === 'tier_2'
  },

  // 3. Toggle loop tier 1 (Priority 70)
  {
    id: 'D1_toggle_loop_tier1',
    enabled: true,
    family: 'tease',
    detector: 'toggle_loop',
    priority: 70,
    cooldown_s: 30,
    daily_cap: 20,
    speaker: 'X',
    pool_id: 'D1_tier_1',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.tier === 'tier_1'
  },

  // 4. Task due after 5 min grace unmarked (Priority 60)
  {
    id: 'B1_task_due_unmarked',
    enabled: true,
    family: 'task',
    detector: 'task_due',
    priority: 60,
    cooldown_s: 1800, // 30 min cooldown per task
    daily_cap: 4,
    speaker: 'X',
    pool_id: 'B1_beat_2',
    delivery: 'both',
    beats: [
      { delay_ms: 0, pool_key: 'B1_beat_1' },
      { delay_ms: 0, pool_key: 'B1_beat_2' },
      { delay_ms: 4000, pool_key: 'B1_beat_3' }
    ],
    match: (signal: Signal) => signal.data?.phase === 'unmarked_grace_passed'
  },

  // 5. Task due at scheduled time (Priority 50)
  {
    id: 'B1_task_due_at_time',
    enabled: true,
    family: 'task',
    detector: 'task_due',
    priority: 50,
    cooldown_s: 1800,
    daily_cap: 4,
    speaker: 'X',
    pool_id: 'B1_beat_1',
    delivery: 'notification',
    beats: [
      { delay_ms: 0, pool_key: 'B1_beat_1' }
    ],
    match: (signal: Signal) => signal.data?.phase === 'at_time'
  },

  // 6. Poke angry: 10+ pokes (Priority 40)
  {
    id: 'A1_poke_angry',
    enabled: true,
    family: 'tease',
    detector: 'poke_count',
    priority: 40,
    cooldown_s: 0,
    daily_cap: 9999,
    speaker: 'X',
    pool_id: 'A1_taps_10_up',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.tier === 'angry'
  },

  // 7. Poke annoyed: 6-9 pokes (Priority 30)
  {
    id: 'A1_poke_annoyed',
    enabled: true,
    family: 'tease',
    detector: 'poke_count',
    priority: 30,
    cooldown_s: 0,
    daily_cap: 9999,
    speaker: 'X',
    pool_id: 'A1_taps_6_9',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.tier === 'annoyed'
  },

  // 8. Poke irritated: 3-5 pokes (Priority 25)
  {
    id: 'A1_poke_irritated',
    enabled: true,
    family: 'tease',
    detector: 'poke_count',
    priority: 25,
    cooldown_s: 0,
    daily_cap: 9999,
    speaker: 'X',
    pool_id: 'A1_taps_3_5',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.tier === 'irritated'
  },

  // 9. Poke flat: 1-2 pokes (Priority 20)
  {
    id: 'A1_poke_flat',
    enabled: true,
    family: 'tease',
    detector: 'poke_count',
    priority: 20,
    cooldown_s: 0,
    daily_cap: 9999,
    speaker: 'X',
    pool_id: 'A1_taps_1_2',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.tier === 'flat'
  }
];
