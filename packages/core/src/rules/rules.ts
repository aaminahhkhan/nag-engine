import { Rule, Signal, UserState, EngineContext } from './types';
import { shouldFireRarePraise } from './detectors/streakAndPraiseDetector';

export const FIRST_THREE_RULES: Rule[] = [
  // B5: confirmed later moves only. Advisory; never a trust or reward penalty.
  {id:'B5_repeated_move',enabled:true,family:'task',detector:'task_move',priority:39,
    screens:['agenda','home','chat'],cooldown_s:30,daily_cap:3,speaker:'X',pool_id:'B5',delivery:'bubble'},
  // 0a. Tease score shutdown at 10+ points (F1 / F3 back too soon) (Priority 110)
  {
    id: 'F1_tease_shutdown',
    enabled: true,
    family: 'chaos',
    detector: 'tease_score',
    priority: 110,
    cooldown_s: 0,
    daily_cap: 50,
    speaker: 'X',
    pool_id: 'F1_shutdown',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.tier === 'shutdown'
  },

  // 0b. Idle teasing close at 10 minutes (A3) (Priority 105)
  {
    id: 'A3_idle_teasing_close',
    enabled: true,
    family: 'chaos',
    detector: 'idle_teasing',
    priority: 105,
    cooldown_s: 300,
    daily_cap: 10,
    speaker: 'X',
    pool_id: 'A3_teasing__app_closes__10_min_',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.phase === 'close'
  },

  // 1. Toggle loop / 6-point marking lock (Priority 100 - Lock)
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

  // 1b. Prayer day-locked on 3rd early attempt (Priority 95)
  {
    id: 'E2_prayer_day_locked',
    enabled: true,
    family: 'prayer',
    detector: 'prayer_early',
    priority: 95,
    cooldown_s: 0,
    daily_cap: 30,
    speaker: 'X',
    pool_id: 'E_day_locked',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.early === true && Boolean(signal.data?.locked)
  },

  // 1b2. Repeat early prayer mark (2nd attempt) (Priority 93)
  {
    id: 'E2_prayer_repeat_early',
    enabled: true,
    family: 'prayer',
    detector: 'prayer_early',
    priority: 93,
    cooldown_s: 0,
    daily_cap: 30,
    speaker: 'X',
    pool_id: 'E_keeps_trying_early',
    delivery: 'bubble',
    match: (signal: Signal) =>
      signal.data?.early === true && !signal.data?.locked && Number(signal.data?.attempt ?? 1) >= 2
  },

  // 1b3. First early prayer mark (Priority 90)
  {
    id: 'E1_prayer_early_mark',
    enabled: true,
    family: 'prayer',
    detector: 'prayer_early',
    priority: 90,
    cooldown_s: 0,
    daily_cap: 20,
    speaker: 'X',
    pool_id: 'E_marked_before_its_time',
    delivery: 'bubble',
    match: (signal: Signal) =>
      signal.data?.early === true && !signal.data?.locked && Number(signal.data?.attempt ?? 1) === 1
  },

  // 1b4. All five prayers marked within 1 min outside their windows (E5) (Priority 88)
  {
    id: 'E5_all_five_at_once',
    enabled: true,
    family: 'prayer',
    detector: 'prayer_all_five_outside',
    priority: 88,
    cooldown_s: 3600,
    daily_cap: 1,
    speaker: 'X',
    pool_id: 'E_all_five_marked_together_at_night',
    delivery: 'bubble',
    match: (signal: Signal) => Number(signal.data?.count ?? 0) >= 5
  },

  // 1b5. Prayer window passed unmarked for 15+ min (E3) (Priority 55)
  {
    id: 'E3_prayer_window_passed',
    enabled: true,
    family: 'prayer',
    detector: 'prayer_window_passed',
    priority: 55,
    cooldown_s: 60,
    daily_cap: 5,
    speaker: 'X',
    pool_id: 'E_window_passed__unmarked',
    delivery: 'bubble',
    match: (signal: Signal) => Boolean(signal.data?.prayer)
  },

  // 1b6. Mark then undo (D3: bulk mark followed by 3+ undos in 2 min) (Priority 89)
  {
    id: 'D3_mark_then_undo',
    enabled: true,
    family: 'tease',
    detector: 'mark_then_undo',
    priority: 89,
    cooldown_s: 60,
    daily_cap: 10,
    speaker: 'X',
    pool_id: 'D3',
    delivery: 'bubble',
    match: () => true
  },

  // 1b7. Undo right after X praised/acknowledged (D4: within 20s) (Priority 87)
  {
    id: 'D4_undo_after_praise',
    enabled: true,
    family: 'tease',
    detector: 'undo_after_praise',
    priority: 87,
    cooldown_s: 30,
    daily_cap: 10,
    speaker: 'X',
    pool_id: 'D4',
    delivery: 'bubble',
    match: () => true
  },

  // 1b8. Add and delete loop (C4: 5 adds & deletes in 5 min) (Priority 78)
  {
    id: 'C4_add_delete_loop',
    enabled: true,
    family: 'tease',
    detector: 'add_delete_loop',
    priority: 78,
    cooldown_s: 60,
    daily_cap: 10,
    speaker: 'X',
    pool_id: 'C4',
    delivery: 'bubble',
    match: () => true
  },

  // 1c. Bulk mark (D2): 4+ tasks in 15s, or all tasks in 5s when <=3 tasks (Priority 75)
  {
    id: 'D2_bulk_mark',
    enabled: true,
    family: 'tease',
    detector: 'bulk_mark',
    priority: 75,
    cooldown_s: 300,
    daily_cap: 6,
    speaker: 'X',
    pool_id: 'D2_beat_1',
    delivery: 'bubble',
    beats: [
      { delay_ms: 0, pool_key: 'D2_beat_1' },
      { delay_ms: 2500, pool_key: 'D2_beat_2' }
    ],
    match: (signal: Signal) => signal.data?.phase !== 'late_catch_up'
  },

  // 1c2. Late catch-up bulk mark (D2: tasks whose scheduled time passed 2+ hours ago -> no penalty) (Priority 74)
  {
    id: 'D2_late_catch_up',
    enabled: true,
    family: 'task',
    detector: 'bulk_mark',
    priority: 74,
    cooldown_s: 300,
    daily_cap: 6,
    speaker: 'X',
    pool_id: 'D2_late_catch_up__no_penalty_',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.phase === 'late_catch_up'
  },

  // 1c3. Fatigue recovery (3 clean days in a row steps X down a fatigue tier) (Priority 73 > H2 absence return 72)
  {
    id: 'Fatigue_recovery',
    enabled: true,
    family: 'fatigue',
    detector: 'fatigue_recovery',
    priority: 73,
    cooldown_s: 86400,
    daily_cap: 1,
    speaker: 'X',
    pool_id: 'fatigue_recovery',
    delivery: 'bubble',
    match: (signal: Signal) => Number(signal.data?.clean_days ?? 0) >= 3
  },

  // 1c4. Idle teasing warning at 5 minutes (A3) (Priority 48)
  {
    id: 'A3_idle_teasing_warn',
    enabled: true,
    family: 'tease',
    detector: 'idle_teasing',
    priority: 48,
    cooldown_s: 300,
    daily_cap: 6,
    speaker: 'X',
    pool_id: 'A3_teasing__warning__5_min_',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.phase === 'warn'
  },

  // A factual welcome after a confirmed break and two separated real marks.
  {id:'F4_back_and_calm',enabled:true,family:'care',detector:'calm_return',priority:40,
    screens:['home','agenda'],cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'F4_calm_return',delivery:'bubble'},

  // Factual planned-time acknowledgments: neither a claim about work done nor a reward.
  {id:'D5_quick_checkmarks',enabled:true,family:'care',detector:'timed_completion',priority:41,
    screens:['home','agenda'],cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'D5_quick_checks',delivery:'bubble',match:signal=>signal.data?.mode==='instant'},
  {id:'B4_task_marked_early',enabled:true,family:'care',detector:'timed_completion',priority:41,
    screens:['home','agenda'],cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'B4_marked_early',delivery:'bubble',match:signal=>signal.data?.mode==='early'},
  {id:'B6_task_marked_on_time',enabled:true,family:'care',detector:'timed_completion',priority:41,
    screens:['home','agenda'],min_trust_tier:'reluctant',cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'B6_marked_on_time',delivery:'bubble',match:signal=>signal.data?.mode==='on_time'},

  // D6: factual late mark, with a once-ever optional pattern check-in, no penalty.
  {id:'D6_late_completion',enabled:true,family:'care',detector:'late_completion',priority:42,
    screens:['home','agenda'],cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'D6_late',delivery:'bubble',match:signal=>signal.data?.pattern===false},
  {id:'D6_late_pattern',enabled:true,family:'care',detector:'late_completion',priority:42,
    screens:['home','agenda'],cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'D6_pattern',delivery:'bubble',match:signal=>signal.data?.pattern===true},

  // C5 uses verified recent one-off planning receipts and a quiet bounded window.
  {id:'C5_plan_checkin',enabled:true,family:'streak',detector:'plan_checkin',priority:43,
    screens:['home','agenda'],cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'C5_plan',delivery:'bubble'},
  // H1 is a low-priority care cue after a verified consistent rhythm.
  {id:'H1_rhythm_checkin',enabled:true,family:'streak',detector:'rhythm_checkin',priority:44,
    screens:['home','agenda'],cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'H1_rhythm',delivery:'bubble'},

  // B6 is a gentle opt-in daytime invitation, only on Home/Agenda.
  {id:'B6_morning_review',enabled:true,family:'task',detector:'morning_review',priority:64,
    screens:['home','agenda'],cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'B6',delivery:'bubble'},

  // B3 is an opt-in in-app evening review, never a second day-close or trust penalty.
  {id:'B3_evening_review',enabled:true,family:'task',detector:'evening_review',priority:66,
    screens:['home','agenda','chat'],cooldown_s:0,daily_cap:1,speaker:'X',pool_id:'B3',delivery:'bubble'},

  // B2: multiple overdue blocks, one important >=60m, or one normal >=90m.
  {
    id: 'B2_tasks_piling_up',
    enabled: true,
    family: 'task',
    detector: 'task_overdue',
    screens:['home','agenda'],
    priority: 65,
    cooldown_s: 2700,
    daily_cap: 4,
    speaker: 'X',
    pool_id: 'B2',
    delivery: 'bubble',
    match: (signal: Signal) => (signal.data?.count ?? 0) >= 1
  },

  // 1e. Idle in app (A3): 5+ min idling on Home/Agenda with pending tasks (Priority 15)
  {
    id: 'A3_idle_no_poking',
    enabled: true,
    family: 'idle',
    detector: 'idle_in_app',
    priority: 15,
    cooldown_s: 900,
    daily_cap: 4,
    speaker: 'X',
    pool_id: 'A3_idle__no_poking',
    delivery: 'bubble',
    match: (signal: Signal) => (signal.data?.pending_count ?? 0) > 0
  },

  // 1f. Promise refused (too many active) (Priority 92)
  {
    id: 'G1_promise_too_many',
    enabled: true,
    family: 'promise',
    detector: 'promise_event',
    priority: 92,
    cooldown_s: 3,
    daily_cap: 30,
    speaker: 'X',
    pool_id: 'G_too_many__extras_refused_',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.kind === 'too_many'
  },

  // 1g. Promise broken (Priority 91)
  {
    id: 'G5_promise_broken',
    enabled: true,
    family: 'promise',
    detector: 'promise_event',
    priority: 91,
    cooldown_s: 3,
    daily_cap: 30,
    speaker: 'X',
    pool_id: 'G_app_time_limit_reached__the_doomscroll_warning_',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.kind === 'broken'
  },

  // 1h. Several promises added at once (Priority 86)
  {
    id: 'G2_promise_several',
    enabled: true,
    family: 'promise',
    detector: 'promise_event',
    priority: 86,
    cooldown_s: 5,
    daily_cap: 20,
    speaker: 'X',
    pool_id: 'G_several_at_once',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.kind === 'several'
  },

  // 1i. New promise after recent trust drop (Priority 85)
  {
    id: 'G3_promise_after_drop',
    enabled: true,
    family: 'promise',
    detector: 'promise_event',
    priority: 85,
    cooldown_s: 5,
    daily_cap: 20,
    speaker: 'X',
    pool_id: 'G_new_promise_after_trust_dropped',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.kind === 'after_drop'
  },

  // 1j. Single new promise (Priority 84)
  {
    id: 'G4_promise_single',
    enabled: true,
    family: 'promise',
    detector: 'promise_event',
    priority: 84,
    cooldown_s: 3,
    daily_cap: 20,
    speaker: 'X',
    pool_id: 'G',
    delivery: 'bubble',
    match: (signal: Signal) => signal.data?.kind === 'single'
  },

  // 1k. Return after 3+ days away (H2) (Priority 72)
  {
    id: 'H2_return_after_absence',
    enabled: true,
    family: 'streak',
    detector: 'absence_return',
    priority: 72,
    cooldown_s: 43200,
    daily_cap: 1,
    speaker: 'X',
    pool_id: 'H_back_after_days_away',
    delivery: 'bubble',
    match: (signal: Signal) => Number(signal.data?.days_away ?? 0) >= 3
  },

  // 1l. Streak broken (H4) (Priority 69)
  {
    id: 'H4_streak_broken',
    enabled: true,
    family: 'streak',
    detector: 'streak_broken',
    priority: 69,
    cooldown_s: 43200,
    daily_cap: 1,
    speaker: 'X',
    pool_id: 'H_streak_broken',
    delivery: 'bubble',
    match: (signal: Signal) => Number(signal.data?.previous_streak ?? 0) >= 1
  },

  // 1m. Streak milestone at 7, 14, 30 days (H3) (Priority 68)
  {
    id: 'H3_streak_milestone',
    enabled: true,
    family: 'streak',
    detector: 'streak_milestone',
    priority: 68,
    cooldown_s: 43200,
    daily_cap: 1,
    speaker: 'X',
    pool_id: 'H_streak_milestone',
    delivery: 'bubble',
    match: (signal: Signal) => [7, 14, 30].includes(Number(signal.data?.streak ?? 0))
  },

  // 1n. Rare praise when all tasks are done (I2) (Priority 42)
  // Requires trust >= 25 (wary+), no suspicion flags today, at most once per 4 days,
  // 15% chance (or 100% guaranteed once at streak milestones 7, 14, 30).
  {
    id: 'I2_rare_praise',
    enabled: true,
    family: 'praise',
    detector: 'all_tasks_done_praise',
    priority: 42,
    min_trust_tier: 'wary',
    cooldown_s: 4 * 86400,
    daily_cap: 1,
    speaker: 'X',
    pool_id: 'I2',
    delivery: 'bubble',
    match: (signal: Signal, state: UserState, context: EngineContext) =>
      shouldFireRarePraise(signal, state, context)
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

  // 4. Task check-in after the planned work block and grace (Priority 60)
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
      { delay_ms: 0, pool_key: 'B1_beat_2' }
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
