import { Detector, Event, Rule, Signal, UserState, EngineContext } from '../types';
import {profileDayKey,profileDayOrdinal} from '../../clock/profileDay';

const STREAK_MILESTONES = new Set([7, 14, 30]);

const SUSPICION_RULE_PREFIXES = [
  'D1_toggle_loop',
  'D2_bulk_mark',
  'D3_mark_then_undo',
  'D4_undo_after_praise',
  'C4_add_delete_loop',
  'F1_tease_shutdown',
  'E1_prayer_early_mark',
  'E2_prayer_',
  'E5_all_five_at_once',
];

export function hasSuspicionFlagToday(
  events: Event[],
  ruleHistory: EngineContext['rule_history'],
  now: Date,timezone='UTC'
): boolean {
  const todayStr = profileDayKey(now,timezone);

  for (const ev of events) {
    const evDate = profileDayKey(ev.occurred_at,timezone);
    if (evDate===null||evDate !== todayStr||new Date(ev.occurred_at)>now) continue;

    if (ev.type === 'prayer_marked' && ev.payload?.early === true) return true;
    if (ev.type === 'task_locked' || ev.type === 'shutdown_started') return true;
    if (ev.type === 'app_closed' && ev.payload?.reason === 'shutdown') return true;
    if (ev.type === 'nag_shown' && typeof ev.payload?.rule_id === 'string') {
      const rId = ev.payload.rule_id;
      if (SUSPICION_RULE_PREFIXES.some((prefix) => rId.startsWith(prefix))) {
        return true;
      }
    }
  }

  for (const h of ruleHistory ?? []) {
    if (profileDayKey(h.fired_at,timezone) !== todayStr || h.fired_at>now) continue;
    if (SUSPICION_RULE_PREFIXES.some((prefix) => h.rule_id.startsWith(prefix))) {
      return true;
    }
  }

  return false;
}

/**
 * Detects catalog sections H (H2 absence return, H3 streak milestone, H4 streak broken)
 * and I2 (rare praise when all tasks for the day are done).
 */
export const streakAndPraiseDetector: Detector = (events, state, now, _config, context) => {
  const signals: Signal[] = [];
  const nowMs = now.getTime();
  const MS_PER_DAY = 86_400_000;

  // 1. H2: Return after 3+ days away
  const recentOpens = events
    .filter((ev) => {
      if (ev.type !== 'app_opened') return false;
      const diff = nowMs - new Date(ev.occurred_at).getTime();
      return diff >= 0 && diff <= 30_000;
    })
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  if (recentOpens.length > 0) {
    const latestOpen = recentOpens[0];
    let daysAway = Number(latestOpen.payload?.days_away ?? 0);

    if (!daysAway) {
      const todayOrdinal = profileDayOrdinal(now,state.timezone);
      const earlierDates: number[] = [];

      if (state.last_active_date) {
        const [y, m, d] = state.last_active_date.split('-').map(Number);
        const lastOrdinal = Math.floor(Date.UTC(y, m - 1, d)/MS_PER_DAY);
        if (todayOrdinal!==null && lastOrdinal < todayOrdinal) earlierDates.push(lastOrdinal);
      }

      for (const ev of events) {
        const ordinal=profileDayOrdinal(ev.occurred_at,state.timezone);
        if (todayOrdinal!==null && ordinal!==null && ordinal<todayOrdinal) earlierDates.push(ordinal);
      }

      if (earlierDates.length > 0) {
        const mostRecentPriorMs = Math.max(...earlierDates);
        daysAway = todayOrdinal===null ? 0 : todayOrdinal - mostRecentPriorMs;
      }
    }

    if (daysAway >= 3) {
      signals.push({
        id: `h2_absence_return_${daysAway}_${ profileDayKey(now,state.timezone) }`,
        detector: 'absence_return',
        data: {
          days_away: daysAway,
          n: daysAway,
        },
        confidence: 1.0,
        occurred_at: now,
      });
    }
  }

  // 2. H3 (Streak milestone 7, 14, 30) & H4 (Streak broken) from recent day_closed events
  const recentClosures = events
    .filter((ev) => {
      if (ev.type !== 'day_closed') return false;
      const diff = nowMs - new Date(ev.occurred_at).getTime();
      return diff >= 0 && diff <= 30_000;
    })
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  if (recentClosures.length > 0) {
    const closure = recentClosures[0];
    const streakBefore = Number(closure.payload?.streak_before ?? 0);
    const streakAfter = Number(closure.payload?.streak_current ?? state.streak_current ?? 0);
    const goodDay = Boolean(closure.payload?.good_day);

    if (streakBefore >= 1 && streakAfter === 0 && !goodDay) {
      signals.push({
        id: `h4_streak_broken_${closure.payload?.date ?? profileDayKey(now,state.timezone)}`,
        detector: 'streak_broken',
        data: {
          previous_streak: streakBefore,
          n: streakBefore,
        },
        confidence: 1.0,
        occurred_at: now,
      });
    } else if (goodDay && STREAK_MILESTONES.has(streakAfter) && streakAfter !== streakBefore) {
      signals.push({
        id: `h3_streak_milestone_${streakAfter}`,
        detector: 'streak_milestone',
        data: {
          streak: streakAfter,
          n: streakAfter,
        },
        confidence: 1.0,
        occurred_at: now,
      });
    }
  }

  // 3. I2: Rare praise when all tasks are done for the day
  const tasks = context?.tasks ?? [];
  const allTasksDone = tasks.length >= 1 && tasks.every((t) => t.status === 'done');
  const recentTaskCompletion = events.some((ev) => {
    if (ev.type !== 'task_completed') return false;
    const diff = nowMs - new Date(ev.occurred_at).getTime();
    return diff >= 0 && diff <= 15_000;
  });

  if (
    allTasksDone &&
    recentTaskCompletion &&
    state.trust >= 25 &&
    !hasSuspicionFlagToday(events, context?.rule_history, now,state.timezone)
  ) {
    const fourDaysMs = 4 * MS_PER_DAY;
    const firedRecently = (context?.rule_history ?? []).some(
      (h) => h.rule_id === 'I2_rare_praise' && nowMs - h.fired_at.getTime() < fourDaysMs
    );

    if (!firedRecently) {
      const currentStreak = Number(state.streak_current ?? 0);
      const isGuaranteedMilestone = STREAK_MILESTONES.has(currentStreak);

      signals.push({
        id: `i2_all_tasks_done_${profileDayKey(now,state.timezone)}`,
        detector: 'all_tasks_done_praise',
        data: {
          guaranteed: isGuaranteedMilestone,
          streak: currentStreak,
        },
        confidence: 1.0,
        occurred_at: now,
      });
    }
  }

  return signals;
};

/**
 * Helper used by I2_rare_praise rule match to enforce 15% probability
 * (or 100% guaranteed once at streak milestones 7, 14, 30).
 */
export function shouldFireRarePraise(
  signal: Signal,
  _state: UserState,
  context: EngineContext,
  randomFn: () => number = Math.random
): boolean {
  if (signal.data?.guaranteed) return true;
  const roll = typeof context?.random_roll === 'number' ? context.random_roll : randomFn();
  return roll < 0.15;
}
