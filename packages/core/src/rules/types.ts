import {profileDayOrdinal} from '../clock/profileDay';
export type TrustTier = 'sus' | 'wary' | 'grudging' | 'reluctant';

export type TeaseTier = 'fresh' | 'tired' | 'exhausted' | 'done';

export type DeliveryMethod = 'bubble' | 'notification' | 'both';

export interface Event {
  id?: string;
  user_id?: string;
  client_event_id?: string;
  type: string;
  payload?: any;
  screen?: string;
  occurred_at: string | Date;
  received_at?: string | Date;
}

export interface UserState {
  user_id?: string;
  trust: number;
  level: number;
  coins?: number;
  streak_current?: number;
  streak_best?: number;
  last_active_date?: string | null;
  mood?: string;
  cooldown_until?: string | Date | null;
  shutdowns_today?: number;
  gender?: 'male' | 'female' | 'unset' | null;
  timezone?: string;
  evening_review_time?: string|null;
  morning_review_time?: string|null;
  intensity?: number; // 1 to 3
  quiet_hours?: {
    start: string; // HH:mm
    end: string;   // HH:mm
  } | null;
  nags_enabled?: boolean;
  flags?: Record<string, any>;
}

export interface TaskContext {
  id: string;
  occurrence_id?: string;
  task_revision?:string;
  occurrence_revision?:string;
  title: string;
  scheduled_time?: string | null; // e.g. "14:00" or ISO
  scheduled_at?: string | Date | null;
  occurrence_date?: string; // YYYY-MM-DD
  status?: 'pending' | 'done' | 'skipped';
  important?: boolean;
  duration_min?: number | null;
  completed_at?: string | null;
  quick_mark_created_at?:string|null;
}

export interface PrayerContext {
  id: string;
  prayer: 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  occurrence_date: string;
  window_start: string;
  window_end: string;
  status: 'pending' | 'done' | 'skipped';
}

/** A due phase observed while the app was open but an X bubble was held.
 * Only canonical occurrence/schedule identity is retained; never task text. */
export type DeferredTaskReminder={key:string;phase:'at_time'|'unmarked_grace_passed';dueAt:number;expiresAt:number;day:string;zone:string};
export type ReviewSlotTarget={day:string;zone:string;clock:string;at:number};
export type EveningReviewTarget=ReviewSlotTarget&{total:number;pending:number};
export type LateCompletionTarget={day:string;zone:string;taskId:string;occurrenceId:string;eventId:string;at:number;clock:string;pattern:boolean};
type CompletionMarkIdentity={day:string;zone:string;taskId:string;occurrenceId:string;eventId:string;at:number};
export type CalmReturnTarget=CompletionMarkIdentity&{shutdownId:string;endedAt:number;priorTaskId:string;priorOccurrenceId:string;priorEventId:string;priorAt:number};
export type TimedCompletionTarget=CompletionMarkIdentity&(
 {startsAt:number;duration:number;mode:'early'|'on_time'}|
 {mode:'instant';createdAt:number;priorTaskId:string;priorOccurrenceId:string;priorEventId:string;priorAt:number;priorCreatedAt:number});
export type MoveNagTarget={taskId:string;occurrenceId:string;day:string;scheduledAt:number;at:number};
export type OverdueTarget={day:string;zone:string;bucket:number;taskId:string;occurrenceId:string;title:string;taskRevision:string;occurrenceRevision:string;start:number;duration:number;important:boolean;count:number};
export interface EngineContext {
  current_screen?: string;
  allow_poke_reply?: boolean;
  room_poke_boundary?: number;
  tasks?: TaskContext[];
  task_snapshot_authoritative?: boolean;
  rhythm_target?:ReviewSlotTarget;
  plan_target?:ReviewSlotTarget;
  late_completion_target?:LateCompletionTarget;
  timed_completion_target?:TimedCompletionTarget;
  calm_return_target?:CalmReturnTarget;
  rhythm_protected_ready?:boolean;
  overdue_protected_ready?:boolean;
  move_tasks?: TaskContext[];
  deferred_task_reminders?:readonly DeferredTaskReminder[];
  /** Canonical phases reserved elsewhere or capped; never dialogue history. */
  excluded_passive_claims?:ReadonlyArray<{rule_id:string;reminder_key?:string}>;
  prayers?: PrayerContext[];
  random_roll?: number;
  last_cooldown_ended_at?: Date | string | null;
  rule_history?: Array<{
    rule_id: string;
    fired_at: Date;
    line_id?: string;
    line_ids?: string[];
    lines?: string[];
    line?: string;
    task_id?: string;
    reminder_key?: string;
    prayer?: string;
    prayer_date?: string;
  }>;
}

export interface Signal {
  id: string;
  detector: string;
  data: Record<string, any>;
  confidence?: number;
  occurred_at: Date;
}

export interface RulesConfig {
  poke: {
    window_s: number;
    reset_s: number;
    threshold_flat: number;
    threshold_irritated: number;
    threshold_annoyed: number;
    threshold_angry: number;
  };
  toggle_loop: {
    window_s: number;
    tier_1: number;
    tier_2: number;
    lock: number;
  };
  task_due: {
    grace_period_s: number;
    beat3_delay_ms: number;
  };
  add_delete_loop: {
    window_s: number;
    threshold: number;
  };
  bulk_mark: {
    window_s: number;
    threshold: number;
    small_day_max_tasks: number;
    small_day_window_s: number;
    late_catchup_hours: number;
  };
  mark_then_undo: {
    window_s: number;
    undo_threshold: number;
  };
  undo_after_praise: {
    window_s: number;
  };
  idle_teasing: {
    warn_s: number;
    close_s: number;
    pure_idle_s: number;
  };
  tease_score: {
    window_s: number;
    poke_threshold: number;
    poke_points_each: number;
    toggle_loop_points: number;
    add_delete_points: number;
    mark_then_undo_points: number;
    lock_threshold: number;
    shutdown_threshold: number;
    back_too_soon_window_s: number;
  };
  repetition_suppression_days: number;
  silenced_screens: string[];
}

export interface NagBeat {
  line_id?:string;
  text: string;
  delay_ms: number;
}

export interface Nag {
  speaker: string;
  beats: NagBeat[];
  delivery: DeliveryMethod;
  rule_id: string;
  line_id?: string;
  task_id?: string;
  reminder_key?: string;
  deferred_task_reminder?:DeferredTaskReminder;
  overdue_target?:OverdueTarget;
  move_target?:MoveNagTarget;
  evening_target?:EveningReviewTarget;
  morning_target?:ReviewSlotTarget;
  rhythm_target?:ReviewSlotTarget;
  plan_target?:ReviewSlotTarget;
  late_completion_target?:LateCompletionTarget;
  timed_completion_target?:TimedCompletionTarget;
  calm_return_target?:CalmReturnTarget;
  prayer?: string;
  prayer_date?: string;
}

export interface Rule {
  id: string;
  enabled: boolean;
  family: string;
  detector: string;
  priority: number;
  screens?: string[];
  min_trust_tier?: TrustTier;
  max_trust_tier?: TrustTier;
  min_level?: number;
  max_level?: number;
  cooldown_s: number;
  daily_cap: number;
  speaker: string;
  pool_id: string;
  delivery: DeliveryMethod;
  beats?: Array<{
    delay_ms: number;
    pool_key?: string;
  }>;
  match?: (signal: Signal, state: UserState, context: EngineContext) => boolean;
}

export type Detector = (
  events: Event[],
  state: UserState,
  now: Date,
  config: RulesConfig,
  context?: EngineContext
) => Signal[];

export function getTrustTier(trust: number): TrustTier {
  if (trust <= 24) return 'sus';
  if (trust <= 49) return 'wary';
  if (trust <= 74) return 'grudging';
  return 'reluctant';
}

/**
 * Calculates tease tier from the event log over the last 14 days.
 * Teasing day = day with a shutdown, or 10+ pokes, or a flip lock.
 * 0 to 1 teasing days: 'fresh'
 * 2 to 4 teasing days: 'tired'
 * 5 to 9 teasing days: 'exhausted'
 * 10+ teasing days: 'done'
 * Recovery: 3 clean days in a row moves X down one tier.
 */
export function inspectTeaseFatigue(
  events: Event[],
  now: Date,
  timezone='UTC'
): {
  baseTier: TeaseTier;
  effectiveTier: TeaseTier;
  teasingDaysCount: number;
  cleanConsecutiveDays: number;
  recovered: boolean;
} {
  const daysMap = new Map<number, { pokes: number; shutdown: boolean; flipLock: boolean }>();
  const today=profileDayOrdinal(now,timezone);
  const firstDay=(today??0)-13;

  for (const ev of events) {
    const evTime = new Date(ev.occurred_at);
    if (evTime > now || today===null) continue;
    const dayKey=profileDayOrdinal(evTime,timezone);
    if(dayKey===null||dayKey<firstDay||dayKey>today)continue;
    let entry = daysMap.get(dayKey);
    if (!entry) {
      entry = { pokes: 0, shutdown: false, flipLock: false };
      daysMap.set(dayKey, entry);
    }

    if (ev.type === 'x_poked') {
      entry.pokes++;
    } else if (
      ev.type === 'shutdown_started' ||
      (ev.type === 'app_closed' && ev.payload?.reason === 'shutdown')
    ) {
      entry.shutdown = true;
    } else if (
      ev.type === 'task_locked' ||
      ev.type === 'task_lock' ||
      (ev.type === 'nag_shown' && ev.payload?.rule_id === 'D1_toggle_loop_lock')
    ) {
      entry.flipLock = true;
    }
  }

  let teasingDaysCount = 0;
  for (const entry of daysMap.values()) {
    if (entry.shutdown || entry.flipLock || entry.pokes >= 10) {
      teasingDaysCount++;
    }
  }

  let baseTier: TeaseTier = 'fresh';
  if (teasingDaysCount >= 10) {
    baseTier = 'done';
  } else if (teasingDaysCount >= 5) {
    baseTier = 'exhausted';
  } else if (teasingDaysCount >= 2) {
    baseTier = 'tired';
  } else {
    baseTier = 'fresh';
  }

  let cleanConsecutiveDays = 0;
  for (let d = 1; d <= 14; d++) {
    if(today===null)break;
    const dayKey=today-d;
    const entry = daysMap.get(dayKey);
    const isTeasing = entry ? entry.shutdown || entry.flipLock || entry.pokes >= 10 : false;
    if (!isTeasing) {
      cleanConsecutiveDays++;
    } else {
      break;
    }
  }

  let effectiveTier: TeaseTier = baseTier;
  let recovered = false;
  if (cleanConsecutiveDays >= 3 && baseTier !== 'fresh') {
    recovered = true;
    if (baseTier === 'done') effectiveTier = 'exhausted';
    else if (baseTier === 'exhausted') effectiveTier = 'tired';
    else if (baseTier === 'tired') effectiveTier = 'fresh';
  }

  return {
    baseTier,
    effectiveTier,
    teasingDaysCount,
    cleanConsecutiveDays,
    recovered,
  };
}

export function getTeaseTier(events: Event[], now: Date, timezone='UTC'): TeaseTier {
  return inspectTeaseFatigue(events, now,timezone).effectiveTier;
}
