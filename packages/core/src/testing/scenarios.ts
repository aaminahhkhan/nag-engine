export interface LiveConfigValues {
  xp_per_effort: number;
  important_multiplier: number;
  coins_divisor: number;
  trivial_full_xp_per_day: number;
  level_xp_base: number;
  edit_window_days: number;
  prayer_xp: number;
  prayer_all_five_bonus_xp: number;
  trust_start: number;
  trust_ceiling_base: number;
  trust_ceiling_per_level: number;
  trust_max: number;
  trust_daily_gain_cap: number;
  trust_good_day_gain: number;
  trust_missed_important_loss: number;
  good_day_min_ratio: number;
  cooldown_escalation_seconds_1: number;
  cooldown_escalation_seconds_2: number;
  cooldown_escalation_seconds_3: number;
  cooldown_escalation_seconds_4: number;
  max_active_promises: number;
}

export const DEFAULT_LIVE_CONFIG: LiveConfigValues = {
  xp_per_effort: 10,
  important_multiplier: 1.5,
  coins_divisor: 5,
  trivial_full_xp_per_day: 3,
  level_xp_base: 50,
  edit_window_days: 3,
  prayer_xp: 10,
  prayer_all_five_bonus_xp: 20,
  trust_start: 20,
  trust_ceiling_base: 25,
  trust_ceiling_per_level: 3,
  trust_max: 100,
  trust_daily_gain_cap: 6,
  trust_good_day_gain: 1,
  trust_missed_important_loss: -1,
  good_day_min_ratio: 0.7,
  cooldown_escalation_seconds_1: 30,
  cooldown_escalation_seconds_2: 120,
  cooldown_escalation_seconds_3: 600,
  cooldown_escalation_seconds_4: 1800,
  max_active_promises: 5,
};

export function parseLiveConfig(rows: Array<{ key: string; value: unknown }>): LiveConfigValues {
  const map: Record<string, number> = {};
  for (const row of rows) {
    const num = Number(row.value);
    if (!Number.isNaN(num)) {
      map[row.key] = num;
    }
  }
  return {
    xp_per_effort: map.xp_per_effort ?? DEFAULT_LIVE_CONFIG.xp_per_effort,
    important_multiplier: map.important_multiplier ?? DEFAULT_LIVE_CONFIG.important_multiplier,
    coins_divisor: map.coins_divisor ?? DEFAULT_LIVE_CONFIG.coins_divisor,
    trivial_full_xp_per_day: map.trivial_full_xp_per_day ?? DEFAULT_LIVE_CONFIG.trivial_full_xp_per_day,
    level_xp_base: map.level_xp_base ?? DEFAULT_LIVE_CONFIG.level_xp_base,
    edit_window_days: map.edit_window_days ?? DEFAULT_LIVE_CONFIG.edit_window_days,
    prayer_xp: map.prayer_xp ?? DEFAULT_LIVE_CONFIG.prayer_xp,
    prayer_all_five_bonus_xp: map.prayer_all_five_bonus_xp ?? DEFAULT_LIVE_CONFIG.prayer_all_five_bonus_xp,
    trust_start: map.trust_start ?? DEFAULT_LIVE_CONFIG.trust_start,
    trust_ceiling_base: map.trust_ceiling_base ?? DEFAULT_LIVE_CONFIG.trust_ceiling_base,
    trust_ceiling_per_level: map.trust_ceiling_per_level ?? DEFAULT_LIVE_CONFIG.trust_ceiling_per_level,
    trust_max: map.trust_max ?? DEFAULT_LIVE_CONFIG.trust_max,
    trust_daily_gain_cap: map.trust_daily_gain_cap ?? DEFAULT_LIVE_CONFIG.trust_daily_gain_cap,
    trust_good_day_gain: map.trust_good_day_gain ?? DEFAULT_LIVE_CONFIG.trust_good_day_gain,
    trust_missed_important_loss: map.trust_missed_important_loss ?? DEFAULT_LIVE_CONFIG.trust_missed_important_loss,
    good_day_min_ratio: map.good_day_min_ratio ?? DEFAULT_LIVE_CONFIG.good_day_min_ratio,
    cooldown_escalation_seconds_1: map.cooldown_escalation_seconds_1 ?? DEFAULT_LIVE_CONFIG.cooldown_escalation_seconds_1,
    cooldown_escalation_seconds_2: map.cooldown_escalation_seconds_2 ?? DEFAULT_LIVE_CONFIG.cooldown_escalation_seconds_2,
    cooldown_escalation_seconds_3: map.cooldown_escalation_seconds_3 ?? DEFAULT_LIVE_CONFIG.cooldown_escalation_seconds_3,
    cooldown_escalation_seconds_4: map.cooldown_escalation_seconds_4 ?? DEFAULT_LIVE_CONFIG.cooldown_escalation_seconds_4,
    max_active_promises: map.max_active_promises ?? DEFAULT_LIVE_CONFIG.max_active_promises,
  };
}

export type ScenarioSetupAction =
  | 'reset_clock'
  | 'm2_normal_task'
  | 'm2_important_level_boundary'
  | 'm2_trivial_rule'
  | 'm2_edit_window'
  | 'm2_future_guard'
  | 'm2_soft_delete'
  | 'm3_idempotent_events'
  | 'm3_reload_persistence'
  | 'm45_pokes_female_fresh'
  | 'm45_pokes_male_tired'
  | 'm45_flip_lock_sus'
  | 'm45_flip_lock_exhausted'
  | 'm45_task_due_beats'
  | 'm45_quiet_hours_and_off'
  | 'prayer_in_window_faisalabad'
  | 'prayer_late_london'
  | 'prayer_early_lock_ny'
  | 'prayer_all_five_bonus'
  | 'm8a_good_day_streak'
  | 'm8a_bad_day_important'
  | 'm8a_zero_task_kiritimati'
  | 'm8a_rare_praise_wary'
  | 'm8b_cooldown_1st'
  | 'm8b_cooldown_escalate_midnight'
  | 'm8b_fatigue_tiers'
  | 'm8b_bulk_and_add_delete'
  | 'm9_task_promise_kept'
  | 'm9_broken_collateral_cap'
  | 'm9_vow_kept_and_cap'
  | 'm9_vow_broke_and_guard';

export interface ManualScenarioDefinition {
  id: string;
  milestone: 'M2' | 'M3' | 'M4-M5' | 'M7' | 'M8a' | 'M8b' | 'M9';
  title: string;
  situation: string;
  minutes: number;
  setupAction: ScenarioSetupAction;
  instruction: string;
  expected: (cfg: LiveConfigValues) => string;
}

export interface ScenarioResultRecord {
  status: 'untested' | 'pass' | 'fail';
  whatIDid?: string;
  whatISaw?: string;
  updatedAt?: string;
}

function calcTaskXp(cfg: LiveConfigValues, effort: number, important: boolean, trivial: boolean): number {
  return Math.floor(
    effort * cfg.xp_per_effort * (important ? cfg.important_multiplier : 1) * (trivial ? 0.5 : 1)
  );
}

function calcCoins(cfg: LiveConfigValues, xp: number): number {
  return Math.floor(xp / cfg.coins_divisor);
}

export const MANUAL_SCENARIOS: ManualScenarioDefinition[] = [
  // M2 (6)
  {
    id: 'T-M2-01',
    milestone: 'M2',
    title: 'Complete & Undo Normal Task (E2)',
    situation: 'Asia/Karachi, fresh state, effort-2 non-important one-off',
    minutes: 2,
    setupAction: 'm2_normal_task',
    instruction: 'Go to Home, check off "Dev Task 1 (E2)", verify XP/Coins, then uncheck it.',
    expected: (cfg) => {
      const xp = calcTaskXp(cfg, 2, false, false);
      const coins = calcCoins(cfg, xp);
      return `Completing awards +${xp} XP and +${coins} Coins. Unchecking reverses both back to 0 XP and 0 Coins (ledger sum matches state).`;
    },
  },
  {
    id: 'T-M2-02',
    milestone: 'M2',
    title: 'Important Task Crosses Level Boundary',
    situation: 'XP set just below Lv.2 boundary, effort-4 important task',
    minutes: 2,
    setupAction: 'm2_important_level_boundary',
    instruction: 'Go to Home, complete the effort-4 ★ task, confirm level jumps to Lv.2, then undo it.',
    expected: (cfg) => {
      const xp = calcTaskXp(cfg, 4, true, false);
      const coins = calcCoins(cfg, xp);
      return `Awards +${xp} XP (4 × ${cfg.xp_per_effort} × ${cfg.important_multiplier}) and +${coins} Coins; level crosses Lv.2 at ${cfg.level_xp_base} XP. Undo drops level back to Lv.1.`;
    },
  },
  {
    id: 'T-M2-03',
    milestone: 'M2',
    title: 'Trivial Effort-1 Diminishing Returns',
    situation: '3 effort-1 tasks already done today, 4th effort-1 pending',
    minutes: 2,
    setupAction: 'm2_trivial_rule',
    instruction: 'Go to Home and complete the 4th effort-1 task.',
    expected: (cfg) => {
      const fullXp = calcTaskXp(cfg, 1, false, false);
      const halfXp = calcTaskXp(cfg, 1, false, true);
      return `After ${cfg.trivial_full_xp_per_day} full E1 tasks (${fullXp} XP each), the next E1 awards half: +${halfXp} XP and +${calcCoins(cfg, halfXp)} Coins.`;
    },
  },
  {
    id: 'T-M2-04',
    milestone: 'M2',
    title: 'Past Edit Window Boundary',
    situation: 'Two past occurrences: one inside edit window, one outside',
    minutes: 2,
    setupAction: 'm2_edit_window',
    instruction: 'Open Tasks tab on Dev, try completing the occurrence from (edit_window_days + 2) days ago, then complete the one from 1 day ago.',
    expected: (cfg) =>
      `Occurrence older than ${cfg.edit_window_days} days is refused ("Occurrence is outside the edit window"). Yesterday's occurrence succeeds.`,
  },
  {
    id: 'T-M2-05',
    milestone: 'M2',
    title: 'Future-Date Guard & Dev Clock +1d',
    situation: 'America/Los_Angeles timezone, tomorrow-dated occurrence',
    minutes: 3,
    setupAction: 'm2_future_guard',
    instruction: 'Try completing tomorrow’s occurrence (must fail). Click Dev Clock "+1 day", refresh, and complete it again.',
    expected: () =>
      'Blocked at real time ("Occurrence is in the future"). After shifting Dev Clock +1d (DEV CLOCK +1d banner visible), completion succeeds.',
  },
  {
    id: 'T-M2-06',
    milestone: 'M2',
    title: 'Soft Delete Preserves Completed History',
    situation: '1 done task + 1 pending task today',
    minutes: 2,
    setupAction: 'm2_soft_delete',
    instruction: 'Go to Agenda, delete the completed task. Check XP/Coins on Home and Logs & Ledgers.',
    expected: () =>
      'Task disappears from Agenda, XP and Coins stay unchanged, and one task_deleted event is logged.',
  },

  // M3 (2)
  {
    id: 'T-M3-01',
    milestone: 'M3',
    title: 'Event Log Records Every Action Once',
    situation: 'UTC timezone, gender male, fresh event log',
    minutes: 2,
    setupAction: 'm3_idempotent_events',
    instruction: 'Go to Home, poke X once, complete 1 task, then inspect Dev → Logs & Ledgers.',
    expected: () =>
      'Events list shows x_poked, nag_shown (with rule_id & line_id), and task_completed with distinct client_event_id values and no duplicates.',
  },
  {
    id: 'T-M3-02',
    milestone: 'M3',
    title: 'Reload Preserves X Memory & Ledgers',
    situation: 'After firing a nag and completing a task, hard-reload browser',
    minutes: 2,
    setupAction: 'm3_reload_persistence',
    instruction: 'Reload the web page (F5). Verify XP/Coins/Trust match ledgers and X cooldowns/line variety persist.',
    expected: () =>
      'XP, Coins, Trust, and recent nag_shown history survive reload with zero duplicate ledger rows.',
  },

  // M4-M5 (6)
  {
    id: 'T-M45-01',
    milestone: 'M4-M5',
    title: 'Poke Escalation (Female, Fresh Tier)',
    situation: 'gender=female (Miss), fatigue=fresh, trust=20 (sus)',
    minutes: 2,
    setupAction: 'm45_pokes_female_fresh',
    instruction: 'Go to Home and tap X 10 times rapidly (within 20s).',
    expected: () =>
      'Every tap reacts: taps 1–2 flat, 3–5 irritated, 6–9 annoyed (uses "Miss" where {title} appears), tap 10 angry ALL CAPS.',
  },
  {
    id: 'T-M45-02',
    milestone: 'M4-M5',
    title: 'Poke Escalation (Male, Tired Tier)',
    situation: 'gender=male (Mr), fatigue=tired (3 tease days)',
    minutes: 2,
    setupAction: 'm45_pokes_male_tired',
    instruction: 'Go to Home and tap X 3 times.',
    expected: () =>
      'X responds with Tired-tier lines (e.g. "again.", "i’m tired, Mr.", "you do this every day.") instead of fresh sus lines.',
  },
  {
    id: 'T-M45-03',
    milestone: 'M4-M5',
    title: 'Task Flip Lock (6 Toggles, Sus Tier)',
    situation: '1 task on Home, fresh tier, sus trust',
    minutes: 2,
    setupAction: 'm45_flip_lock_sus',
    instruction: 'Rapidly check/uncheck the same task 6 times within 60s.',
    expected: () =>
      'Warns at 3 and 5 flips; at 6 flips the task locks in the UNMARKED state for 2:00 with D1 lock line and server rejects toggles until unlock.',
  },
  {
    id: 'T-M45-04',
    milestone: 'M4-M5',
    title: 'Task Flip Lock Persists Reload (Exhausted Tier)',
    situation: 'fatigue=exhausted (6 tease days), 1 task',
    minutes: 2,
    setupAction: 'm45_flip_lock_exhausted',
    instruction: 'Toggle the task 6 times to lock it, then refresh the page (F5).',
    expected: () =>
      'Exhausted flip lines fire; after F5 reload the task remains locked with remaining countdown.',
  },
  {
    id: 'T-M45-05',
    milestone: 'M4-M5',
    title: 'Scheduled Task Start and Post-Work Check-In',
    situation: 'Scheduled five-minute task "gym" set to current time',
    minutes: 3,
    setupAction: 'm45_task_due_beats',
    instruction: 'Go to Home and check the start prompt for "gym". Advance Dev Clock +6 minutes and verify no follow-up. At +10 minutes, check for one follow-up.',
    expected: () =>
      'X names "gym" in the start reminder and only checks in once after the work block and grace period.',
  },
  {
    id: 'T-M45-06',
    milestone: 'M4-M5',
    title: 'Quiet Hours & Nags Off Switch (G8)',
    situation: 'Quiet hours set around current time, then Nags toggled OFF',
    minutes: 2,
    setupAction: 'm45_quiet_hours_and_off',
    instruction: 'Verify non-poke due nags stay silent during quiet hours. Toggle Nags OFF in Dev Profile controls, then back ON.',
    expected: () =>
      'Quiet hours suppress scheduled nags; Nags OFF silences X completely; turning Nags ON restores reactions.',
  },

  // M7 (4)
  {
    id: 'T-PRAYER-01',
    milestone: 'M7',
    title: 'In-Window Prayer Mark & Exact Unmark',
    situation: 'Faisalabad (Asia/Karachi), Dev Clock jumped inside next prayer window',
    minutes: 2,
    setupAction: 'prayer_in_window_faisalabad',
    instruction: 'Go to Home, tap the active prayer pill to mark it, check XP/Coins, then tap again to unmark.',
    expected: (cfg) =>
      `In-window mark awards +${cfg.prayer_xp} XP and +${calcCoins(cfg, cfg.prayer_xp)} Coins. Unmarking reverses both back to 0.`,
  },
  {
    id: 'T-PRAYER-02',
    milestone: 'M7',
    title: 'Late Prayer Mark Awards Half XP',
    situation: 'London (Europe/London), Dev Clock shifted past Fajr window',
    minutes: 2,
    setupAction: 'prayer_late_london',
    instruction: 'Go to Home and mark Fajr (whose window has already ended).',
    expected: (cfg) => {
      const halfXp = Math.floor(cfg.prayer_xp / 2);
      return `Late mark succeeds with half XP: +${halfXp} XP and +${calcCoins(cfg, halfXp)} Coins (within_window=false).`;
    },
  },
  {
    id: 'T-PRAYER-03',
    milestone: 'M7',
    title: 'Early Prayer Marks & 3rd Attempt Lockout',
    situation: 'New York (America/New_York), Dev Clock just before next prayer',
    minutes: 2,
    setupAction: 'prayer_early_lock_ny',
    instruction: 'Go to Home and tap an upcoming prayer 3 times. Then tap an already-due prayer.',
    expected: () =>
      'Attempts 1 & 2 refused with E1/E2 lines (0 XP). Attempt 3 locks upcoming prayers until next prayer start, while due prayers remain markable.',
  },
  {
    id: 'T-PRAYER-04',
    milestone: 'M7',
    title: 'All-Five Prayers Bonus & Unmark Reversal',
    situation: 'Faisalabad, Dev Clock shifted to Isha so all 5 prayers are markable',
    minutes: 3,
    setupAction: 'prayer_all_five_bonus',
    instruction: 'Mark all 5 prayers on Home, check total XP, then unmark one prayer.',
    expected: (cfg) =>
      `Marking the 5th prayer adds +${cfg.prayer_all_five_bonus_xp} bonus XP (+${calcCoins(cfg, cfg.prayer_all_five_bonus_xp)} bonus Coins). Unmarking 1 prayer reverses both its XP and the +${cfg.prayer_all_five_bonus_xp} bonus.`,
  },

  // M8a (4)
  {
    id: 'T-M8A-01',
    milestone: 'M8a',
    title: 'Good Day Streak & Trust Gain Within Cap',
    situation: '7-day 100% history seeded, level 1 (ceiling 28)',
    minutes: 2,
    setupAction: 'm8a_good_day_streak',
    instruction: 'Check HUD stats on Home & Dev (streak, trust, trust_ledger sum).',
    expected: (cfg) => {
      const ceiling = Math.min(cfg.trust_max, cfg.trust_ceiling_base + cfg.trust_ceiling_per_level * 1);
      return `Streak=7 (best=7), good day adds +${cfg.trust_good_day_gain} trust/day clamped by +${cfg.trust_daily_gain_cap}/day cap and Lv.1 ceiling (${ceiling}).`;
    },
  },
  {
    id: 'T-M8A-02',
    milestone: 'M8a',
    title: 'Bad Day With Missed Important Task',
    situation: 'Existing 3-day streak, yesterday has 1 missed important task',
    minutes: 2,
    setupAction: 'm8a_bad_day_important',
    instruction: 'Run close_day for yesterday in Dev, then check HUD stats.',
    expected: (cfg) =>
      `streak_current resets to 0, streak_best stays 3, and trust changes by ${cfg.trust_missed_important_loss} (ledger matches state).`,
  },
  {
    id: 'T-M8A-03',
    milestone: 'M8a',
    title: '0-Task Day Neutrality (Pacific/Kiritimati)',
    situation: 'Pacific/Kiritimati timezone, 3-day streak, 0 tasks on yesterday',
    minutes: 2,
    setupAction: 'm8a_zero_task_kiritimati',
    instruction: 'Run close_day for yesterday in Dev and verify streak & trust.',
    expected: () =>
      '0-task day neither breaks nor extends streak (stays 3) and trust does not drop.',
  },
  {
    id: 'T-M8A-04',
    milestone: 'M8a',
    title: 'Rare Praise (I2) at Wary Trust vs Sus',
    situation: 'trust=26 (wary), level=2, 2 pending tasks, no suspicion flags',
    minutes: 2,
    setupAction: 'm8a_rare_praise_wary',
    instruction: 'Complete all pending tasks cleanly on Home (without rapid bulk-mark).',
    expected: () =>
      'At trust >= 25 (wary) with clean completions, I2 is eligible (15% chance, guaranteed at streak 7/14/30); never fires below trust 25.',
  },

  // M8b (4)
  {
    id: 'T-M8B-01',
    milestone: 'M8b',
    title: '1st Shutdown Cooldown Lockout Overlay',
    situation: 'shutdowns_today=0, fresh state',
    minutes: 2,
    setupAction: 'm8b_cooldown_1st',
    instruction: 'Click "Trigger 30s Shutdown → Home" (or let Setup start it). Verify lockout overlay & countdown; try creating a task.',
    expected: (cfg) =>
      `Overlay locks Home for ${cfg.cooldown_escalation_seconds_1}s; server refuses task mutations during cooldown with SQLSTATE 55000.`,
  },
  {
    id: 'T-M8B-02',
    milestone: 'M8b',
    title: 'Cooldown Escalation & Midnight Reset',
    situation: 'shutdowns_today=1, then Dev Clock jumped to Tomorrow 00:05',
    minutes: 3,
    setupAction: 'm8b_cooldown_escalate_midnight',
    instruction: 'Trigger shutdown #2 (check duration). Then click Dev Clock "Tomorrow 00:05" + "Clear Cooldown", trigger shutdown again.',
    expected: (cfg) =>
      `2nd shutdown escalates to ${cfg.cooldown_escalation_seconds_2}s (3rd=${cfg.cooldown_escalation_seconds_3}s, 4th+=${cfg.cooldown_escalation_seconds_4}s). After Tomorrow 00:05, counter resets to 1 (${cfg.cooldown_escalation_seconds_1}s).`,
  },
  {
    id: 'T-M8B-03',
    milestone: 'M8b',
    title: 'Fatigue Tier Routing (Exhausted & Done)',
    situation: 'fatigue=done (11 tease days)',
    minutes: 2,
    setupAction: 'm8b_fatigue_tiers',
    instruction: 'Go to Home and poke X twice. Switch to Exhausted in Dev and poke again.',
    expected: () =>
      'Done tier returns ultra-short lines (".", "no.", "GO.", "ignoring you."); Exhausted tier returns exhausted pool lines.',
  },
  {
    id: 'T-M8B-04',
    milestone: 'M8b',
    title: 'Bulk Mark (D2) & Add/Delete Loop (C4)',
    situation: '4 pending tasks on Home',
    minutes: 2,
    setupAction: 'm8b_bulk_and_add_delete',
    instruction: 'Rapidly mark all 4 tasks within 15s on Home. Verify X bubble.',
    expected: () =>
      'Fires D2_bulk_mark 2-beat reaction ("that was fast." / "too fast.").',
  },

  // M9 (4)
  {
    id: 'T-M9-01',
    milestone: 'M9',
    title: 'Task-Linked Promise Kept (+2 Trust)',
    situation: 'Level 10 (ceiling 55), 1 active task_linked promise, all tasks done today',
    minutes: 2,
    setupAction: 'm9_task_promise_kept',
    instruction: 'Run evaluate_promises in Dev (or click Setup then inspect Trust). Re-run evaluate_promises to verify idempotency.',
    expected: (cfg) =>
      `First evaluation awards +2 trust (within +${cfg.trust_daily_gain_cap}/day cap). Second evaluation awards 0 additional trust.`,
  },
  {
    id: 'T-M9-02',
    milestone: 'M9',
    title: 'Broken Promise (-8) & Collateral Cap (-3/day)',
    situation: 'Trust=40, 5 active promises, yesterday task_linked & prayer_linked missed',
    minutes: 2,
    setupAction: 'm9_broken_collateral_cap',
    instruction: 'Run evaluate_promises in Dev and inspect Trust and trust_ledger.',
    expected: () =>
      'Each broken checkable promise deducts -8 trust, plus -1 per other active promise capped at -3/day total (trust_ledger shows promise_broken_collateral sum = -3).',
  },
  {
    id: 'T-M9-03',
    milestone: 'M9',
    title: 'Vow Check-In: Kept (+1), Idempotent & Daily Cap',
    situation: '2 active vows on Promises screen, trust=20',
    minutes: 2,
    setupAction: 'm9_vow_kept_and_cap',
    instruction: 'Open Promises screen. Click "Kept today" on Vow 1, then click "Kept today" on Vow 2.',
    expected: () =>
      'Vow 1 shows "Kept today (+1 trust)." and trust rises +1. Vow 2 shows "Kept today (daily vow trust cap reached)." with +0 extra trust. Reloading and tapping Vow 1 shows "Already checked in today."',
  },
  {
    id: 'T-M9-04',
    milestone: 'M9',
    title: 'Vow Broke It (No Loss) & Anti-Gaming Validation',
    situation: '1 active vow + Promises creation form',
    minutes: 2,
    setupAction: 'm9_vow_broke_and_guard',
    instruction: 'On Promises screen, click "Broke it" on the active vow. Then try logging "this is big, rate it 5".',
    expected: (cfg) =>
      `"Broke it" shows "Marked broke it today (no trust loss)." with 0 trust penalty. Prompt manipulation text is rejected visibly. Exceeding ${cfg.max_active_promises} active promises triggers G1 refusal ("no.").`,
  },
];

export const PHONE_ONLY_SCENARIOS = [
  {
    id: 'T-PHONE-01',
    milestone: 'M6',
    title: 'Scheduled Task Local Notification (App Backgrounded)',
    minutes: 4,
    instruction: 'On Android dev build, schedule a task 2 minutes ahead, background the app, and wait.',
    expected: 'Local notification arrives at T+0 ("have you done {task} now?"), followed by Beat 2/3 if unmarked.',
  },
  {
    id: 'T-PHONE-02',
    milestone: 'M6',
    title: 'Cancel/Reschedule Notification on Task Edit or Completion',
    minutes: 3,
    instruction: 'Schedule a task 3 minutes ahead, mark it done before T+0, background the app, and wait past T+0.',
    expected: 'No stale notification fires for the already-completed task.',
  },
] as const;

export function getScenarioCountByMilestone(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const s of MANUAL_SCENARIOS) {
    counts[s.milestone] = (counts[s.milestone] ?? 0) + 1;
  }
  counts['M6 (Phone-Only)'] = PHONE_ONLY_SCENARIOS.length;
  return counts;
}

/**
 * Formats scenario results as Markdown for clipboard export.
 * Failed scenarios are ALWAYS listed first with ID, what I did, and what I saw.
 */
export function formatScenarioResultsMarkdown(
  scenarios: ManualScenarioDefinition[],
  results: Record<string, ScenarioResultRecord>,
  cfg: LiveConfigValues
): string {
  const failed: Array<{ s: ManualScenarioDefinition; r: ScenarioResultRecord }> = [];
  const passed: Array<{ s: ManualScenarioDefinition; r: ScenarioResultRecord }> = [];
  const untested: Array<{ s: ManualScenarioDefinition; r: ScenarioResultRecord }> = [];

  for (const s of scenarios) {
    const r = results[s.id] ?? { status: 'untested' };
    if (r.status === 'fail') failed.push({ s, r });
    else if (r.status === 'pass') passed.push({ s, r });
    else untested.push({ s, r });
  }

  const lines: string[] = [
    `# LifeQuest Manual Test Results`,
    ``,
    `- **Summary:** ${passed.length} passed · ${failed.length} failed · ${untested.length} untested (total ${scenarios.length})`,
    ``,
  ];

  if (failed.length > 0) {
    lines.push(`## Failed (${failed.length})`);
    lines.push(``);
    for (const { s, r } of failed) {
      lines.push(`- **FAIL \`${s.id}\` (${s.milestone}: ${s.title})**`);
      lines.push(`  - **Expected:** ${s.expected(cfg)}`);
      lines.push(`  - **What I did:** ${r.whatIDid?.trim() || '(not recorded)'}`);
      lines.push(`  - **What I saw:** ${r.whatISaw?.trim() || '(not recorded)'}`);
    }
    lines.push(``);
  }

  if (passed.length > 0) {
    lines.push(`## Passed (${passed.length})`);
    lines.push(``);
    for (const { s } of passed) {
      lines.push(`- **PASS** \`${s.id}\` (${s.milestone}) — ${s.title}`);
    }
    lines.push(``);
  }

  if (untested.length > 0) {
    lines.push(`## Untested (${untested.length})`);
    lines.push(``);
    for (const { s } of untested) {
      lines.push(`- **UNTESTED** \`${s.id}\` (${s.milestone}) — ${s.title}`);
    }
    lines.push(``);
  }

  return lines.join('\n').trim() + '\n';
}
