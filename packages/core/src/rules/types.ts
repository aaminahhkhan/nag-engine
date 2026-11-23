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
  mood?: string;
  cooldown_until?: string | Date | null;
  shutdowns_today?: number;
  gender?: 'male' | 'female' | 'unset' | null;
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
  title: string;
  scheduled_time?: string | null; // e.g. "14:00" or ISO
  scheduled_at?: string | Date | null;
  occurrence_date?: string; // YYYY-MM-DD
  status?: 'pending' | 'done' | 'skipped';
  important?: boolean;
  duration_min?: number | null;
}

export interface EngineContext {
  current_screen?: string;
  tasks?: TaskContext[];
  rule_history?: Array<{
    rule_id: string;
    fired_at: Date;
    line?: string;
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
  repetition_suppression_days: number;
  silenced_screens: string[];
}

export interface NagBeat {
  text: string;
  delay_ms: number;
}

export interface Nag {
  speaker: string;
  beats: NagBeat[];
  delivery: DeliveryMethod;
  rule_id: string;
  line_id?: string;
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
export function getTeaseTier(events: Event[], now: Date): TeaseTier {
  const MS_PER_DAY = 86400000;
  const daysMap = new Map<string, { pokes: number; shutdown: boolean; flipLock: boolean }>();

  // Look back 14 days
  const fourteenDaysAgo = new Date(now.getTime() - 14 * MS_PER_DAY);

  for (const ev of events) {
    const evTime = new Date(ev.occurred_at);
    if (evTime < fourteenDaysAgo || evTime > now) continue;

    const dayKey = evTime.toISOString().slice(0, 10);
    let entry = daysMap.get(dayKey);
    if (!entry) {
      entry = { pokes: 0, shutdown: false, flipLock: false };
      daysMap.set(dayKey, entry);
    }

    if (ev.type === 'x_poked') {
      entry.pokes++;
    } else if (ev.type === 'app_closed' && ev.payload?.reason === 'shutdown') {
      entry.shutdown = true;
    } else if (ev.type === 'task_lock' || (ev.type === 'nag_shown' && ev.payload?.rule_id === 'D1_toggle_loop_lock')) {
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

  // Check 3 clean days in a row immediately preceding now for recovery
  let cleanConsecutiveDays = 0;
  for (let d = 1; d <= 3; d++) {
    const dayDate = new Date(now.getTime() - d * MS_PER_DAY);
    const dayKey = dayDate.toISOString().slice(0, 10);
    const entry = daysMap.get(dayKey);
    const isTeasing = entry ? (entry.shutdown || entry.flipLock || entry.pokes >= 10) : false;
    if (!isTeasing) {
      cleanConsecutiveDays++;
    } else {
      break;
    }
  }

  if (cleanConsecutiveDays >= 3) {
    if (baseTier === 'done') return 'exhausted';
    if (baseTier === 'exhausted') return 'tired';
    if (baseTier === 'tired') return 'fresh';
  }

  return baseTier;
}
