import { DEFAULT_RULES_CONFIG } from '../rules/config';
import { isQuietHours, RulesEngine } from '../rules/engine';
import { idleDetector } from '../rules/detectors/idleDetector';
import { prayerDetector } from '../rules/detectors/prayerDetector';
import { taskDueDetector } from '../rules/detectors/taskDueDetector';
import { taskOverdueDetector } from '../rules/detectors/taskOverdueDetector';
import { computeTeaseScore, idleTeasingDetector } from '../rules/detectors/teasingDetectors';
import { FIRST_THREE_RULES } from '../rules/rules';
import { Event, Nag, PrayerContext, RulesConfig, TaskContext, UserState } from '../rules/types';
import linesData from '../content/lines.sus.json';

export interface RuleHistoryEntry {
  rule_id: string;
  fired_at: Date;
  line_id?: string;
  line?: string;
  task_id?: string;
  prayer?: string;
}

/**
 * Rebuilds rule_history from persisted `nag_shown` events (single source of truth).
 */
export function buildRuleHistoryFromEvents(events: Event[]): RuleHistoryEntry[] {
  const history: RuleHistoryEntry[] = [];
  for (const ev of events) {
    if (ev.type !== 'nag_shown') continue;
    const ruleId = ev.payload?.rule_id;
    if (typeof ruleId !== 'string' || !ruleId) continue;
    const firedAt = new Date(ev.occurred_at);
    if (Number.isNaN(firedAt.getTime())) continue;
    history.push({
      rule_id: ruleId,
      fired_at: firedAt,
      line_id: typeof ev.payload?.line_id === 'string' ? ev.payload.line_id : undefined,
      line:
        typeof ev.payload?.line_text === 'string'
          ? ev.payload.line_text
          : typeof ev.payload?.line === 'string'
            ? ev.payload.line
            : undefined,
      task_id: typeof ev.payload?.task_id === 'string' ? ev.payload.task_id : undefined,
      prayer: typeof ev.payload?.prayer === 'string' ? ev.payload.prayer : undefined,
    });
  }
  return history;
}

export interface ScheduledBeat {
  index: number;
  text: string;
  showAtOffsetMs: number;
}

export interface TaskDueDebugStatus {
  taskId: string;
  title: string;
  scheduledAt: string;
  scheduledTime: string | null;
  status: 'pending' | 'done' | 'skipped';
  firedBeats: string[];
  nextBeatLabel: string;
  nextBeatAt: string | null;
  suppressedReason: string | null;
}

export const TOGGLE_LOCK_DURATION_MS = 120_000; // 2 minutes (D1)

const RULE_PRIORITY_MAP = new Map<string, number>(
  FIRST_THREE_RULES.map((rule) => [rule.id, rule.priority])
);

export function getRulePriority(ruleId: string | null | undefined): number {
  if (!ruleId) return 0;
  return RULE_PRIORITY_MAP.get(ruleId) ?? 0;
}

/**
 * Enforces G1/G3 priority when a multi-beat nag still has pending beats in flight:
 * a lower-priority nag (e.g. A1_poke_*, priority 20-40) must NOT cancel or replace
 * an in-flight higher-priority nag (e.g. B1_task_due_unmarked, priority 60).
 */
export function shouldPreemptInFlightNag(
  activeRuleId: string | null,
  incomingRuleId: string,
  hasPendingBeats: boolean
): boolean {
  if (!activeRuleId || !hasPendingBeats) return true;
  return getRulePriority(incomingRuleId) >= getRulePriority(activeRuleId);
}

/**
 * Converts a Nag's beats into cumulative display offsets (ms) so the UI can
 * render each beat as a separate bubble with its configured delay (G12).
 */
export function buildBeatSchedule(nag: Nag): ScheduledBeat[] {
  let cumulativeMs = 0;
  return nag.beats.map((beat, index) => {
    cumulativeMs += Math.max(0, beat.delay_ms);
    return {
      index,
      text: beat.text,
      showAtOffsetMs: cumulativeMs,
    };
  });
}

/**
 * Pure, in-memory session controller bridging UI events to RulesEngine.
 * Note: rule_history, cooldowns, daily caps, and tease-fatigue events live in
 * memory for Milestone 5 and reset on reload (persisted via nag_log in M8).
 */
export class XSessionController {
  private engine: RulesEngine;
  private config: RulesConfig;
  private events: Event[] = [];
  private ruleHistory: RuleHistoryEntry[] = [];
  private lockedTasks = new Map<string, Date>();
  private cooldownUntil: Date | null = null;
  private lastCooldownEndedAt: Date | null = null;
  private firedDueBeatsByTask = new Map<string, Set<'beat1' | 'beat2_3'>>();

  constructor(options?: {
    config?: Partial<RulesConfig>;
    randomFn?: () => number;
    linePools?: Record<string, string[]>;
  }) {
    this.config = {
      ...DEFAULT_RULES_CONFIG,
      ...(options?.config || {}),
    };
    this.engine = new RulesEngine(options);
  }

  public getEvents(): readonly Event[] {
    return this.events;
  }

  public getRuleHistory(): readonly RuleHistoryEntry[] {
    return this.ruleHistory;
  }

  public isTaskLocked(taskId: string, now: Date): boolean {
    const until = this.lockedTasks.get(taskId);
    if (!until) return false;
    if (now.getTime() >= until.getTime()) {
      this.lockedTasks.delete(taskId);
      return false;
    }
    return true;
  }

  public getTaskLockUntil(taskId: string, now: Date): Date | null {
    return this.isTaskLocked(taskId, now) ? this.lockedTasks.get(taskId) ?? null : null;
  }

  public getTaskLockRemainingMs(taskId: string, now: Date): number {
    const until = this.getTaskLockUntil(taskId, now);
    if (!until) return 0;
    return Math.max(0, until.getTime() - now.getTime());
  }

  public setTaskLock(taskId: string, lockedUntil: Date): void {
    const existing = this.lockedTasks.get(taskId);
    if (!existing || lockedUntil.getTime() > existing.getTime()) {
      this.lockedTasks.set(taskId, lockedUntil);
    }
  }

  public getCooldownUntil(now: Date): Date | null {
    if (!this.cooldownUntil) return null;
    if (now.getTime() >= this.cooldownUntil.getTime()) {
      this.cooldownUntil = null;
      return null;
    }
    return this.cooldownUntil;
  }

  public setCooldownUntil(until: Date | null): void {
    this.cooldownUntil = until;
  }

  /**
   * Hydrates controller state from Supabase (`events`, `nag_log`, `task_locks`, `user_state.cooldown_until`)
   * so locks, cooldowns, daily caps, repetition suppression, and teasing fatigue survive page reloads.
   */
  public hydrateFromServer(params: {
    events?: Event[];
    ruleHistory?: RuleHistoryEntry[];
    taskLocks?: Array<{ task_id: string; locked_until: string | Date }>;
    cooldownUntil?: string | Date | null;
    now: Date;
  }): void {
    const { events, ruleHistory, taskLocks, cooldownUntil, now } = params;

    if (events && events.length > 0) {
      // Merge server events without duplicating already-recorded local events
      const seen = new Set(
        this.events.map((e) => `${e.type}:${new Date(e.occurred_at).getTime()}`)
      );
      for (const ev of events) {
        const key = `${ev.type}:${new Date(ev.occurred_at).getTime()}`;
        if (!seen.has(key)) {
          this.events.push(ev);
          seen.add(key);
        }
      }
      this.events.sort(
        (a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime()
      );
    }

    const mergedRuleHistory: RuleHistoryEntry[] = [
      ...(events ? buildRuleHistoryFromEvents(events) : []),
      ...(ruleHistory ?? []),
    ];

    if (mergedRuleHistory.length > 0) {
      const seen = new Set(
        this.ruleHistory.map((h) => `${h.rule_id}:${h.fired_at.getTime()}`)
      );
      for (const h of mergedRuleHistory) {
        const key = `${h.rule_id}:${h.fired_at.getTime()}`;
        if (!seen.has(key)) {
          this.ruleHistory.push(h);
          seen.add(key);
        }
      }
    }

    if (taskLocks) {
      for (const lock of taskLocks) {
        const until = new Date(lock.locked_until);
        if (!Number.isNaN(until.getTime()) && until.getTime() > now.getTime()) {
          this.setTaskLock(lock.task_id, until);
        }
      }
    }

    if (cooldownUntil) {
      const until = new Date(cooldownUntil);
      if (!Number.isNaN(until.getTime()) && until.getTime() > now.getTime()) {
        this.cooldownUntil = until;
      } else {
        this.cooldownUntil = null;
      }
    }
  }

  /**
   * Returns true when rolling 60s tease_score reaches the shutdown threshold (10 points).
   */
  public shouldTriggerShutdown(now: Date, tasks?: TaskContext[]): boolean {
    const breakdown = computeTeaseScore(this.events, now, this.config, { tasks });
    return breakdown.shouldShutdown;
  }

  public getTeaseScore(now: Date, tasks?: TaskContext[]) {
    return computeTeaseScore(this.events, now, this.config, { tasks });
  }

  public notifyCooldownEnded(now: Date): Nag {
    this.cooldownUntil = null;
    this.lastCooldownEndedAt = now;
    const pool = ((linesData as any).pools?.F1_back_and_calm as string[]) || [
      '...fine. do your work.',
    ];
    const line = pool[0] || '...fine. do your work.';
    const nag: Nag = {
      speaker: 'X',
      rule_id: 'F4_back_and_calm',
      line_id: 'F1_back_and_calm:0',
      delivery: 'bubble',
      beats: [{ text: line, delay_ms: 0 }],
    };
    this.recordNagHistory(nag, now, []);
    return nag;
  }

  public recordTaskCreatedOrDeleted(params: {
    type: 'task_created' | 'task_deleted';
    taskId?: string;
    title?: string;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): { nag: Nag | null; shouldShutdown: boolean } {
    const { type, taskId, title, now, screen, state, tasks } = params;
    this.events.push({
      type,
      payload: { task_id: taskId, title },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.engine.evaluate({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now, tasks);
    }

    const scoreInfo = computeTeaseScore(this.events, now, this.config, { tasks });
    return {
      nag,
      shouldShutdown: scoreInfo.shouldShutdown || nag?.rule_id === 'F1_tease_shutdown',
    };
  }

  public recordAppOpened(params: {
    daysAway?: number;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const { daysAway, now, screen, state, tasks } = params;
    this.events.push({
      type: 'app_opened',
      payload: daysAway !== undefined ? { days_away: daysAway } : {},
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.engine.evaluate({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now, tasks);
    }

    return nag;
  }

  public recordDayClosed(params: {
    date: string;
    goodDay: boolean;
    streakBefore: number;
    streakCurrent: number;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const { date, goodDay, streakBefore, streakCurrent, now, screen, state, tasks } = params;
    this.events.push({
      type: 'day_closed',
      payload: {
        date,
        good_day: goodDay,
        streak_before: streakBefore,
        streak_current: streakCurrent,
      },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.engine.evaluate({
      events: this.events,
      state: { ...state, streak_current: streakCurrent },
      now,
      context: {
        current_screen: screen,
        tasks,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now, tasks);
    }

    return nag;
  }

  public recordPoke(params: {
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const { now, screen, state, tasks } = params;
    this.events.push({
      type: 'x_poked',
      payload: { count: 1 },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.engine.evaluate({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now, tasks);
    }

    return nag;
  }

  public recordEarlyPrayerMark(params: {
    prayer: string;
    attempt?: number;
    locked?: boolean;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const { prayer, attempt = 1, locked = false, now, screen, state, tasks } = params;
    this.events.push({
      type: 'prayer_marked',
      payload: { prayer, early: true, within_window: false, attempt, locked },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.engine.evaluate({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now, tasks);
    }

    return nag;
  }

  public recordPrayerMarked(params: {
    prayer: string;
    withinWindow: boolean;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
    prayers?: PrayerContext[];
  }): Nag | null {
    const { prayer, withinWindow, now, screen, state, tasks, prayers } = params;
    this.events.push({
      type: 'prayer_marked',
      payload: { prayer, early: false, within_window: withinWindow },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.engine.evaluate({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        prayers,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now, tasks);
    }

    return nag;
  }

  public recordPromiseEvent(params: {
    type: 'promise_created' | 'promise_broken';
    text: string;
    recentCreatedCount?: number;
    afterTrustDrop?: boolean;
    refusedTooMany?: boolean;
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): Nag | null {
    const {
      type,
      text,
      recentCreatedCount,
      afterTrustDrop,
      refusedTooMany,
      now,
      screen,
      state,
      tasks,
    } = params;

    this.events.push({
      type,
      payload: {
        text,
        recent_created_count: recentCreatedCount ?? 1,
        after_trust_drop: Boolean(afterTrustDrop),
        refused_too_many: Boolean(refusedTooMany),
      },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.engine.evaluate({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      this.recordNagHistory(nag, now, tasks);
    }

    return nag;
  }

  public recordTaskToggle(params: {
    taskId: string;
    occurrenceId: string;
    taskTitle: string;
    nextStatus: 'done' | 'pending';
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
  }): { nag: Nag | null; lockedUntil: Date | null; requiresUnmark: boolean } {
    const { taskId, occurrenceId, taskTitle, nextStatus, now, screen, state, tasks } = params;

    this.events.push({
      type: nextStatus === 'done' ? 'task_completed' : 'task_uncompleted',
      payload: {
        task_id: taskId,
        occurrence_id: occurrenceId,
        task_title: taskTitle,
        title: taskTitle,
      },
      screen,
      occurred_at: now.toISOString(),
    });

    const nag = this.engine.evaluate({
      events: this.events,
      state,
      now,
      context: {
        current_screen: screen,
        tasks,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    let requiresUnmark = false;
    if (nag) {
      this.recordNagHistory(nag, now, tasks);
      if (nag.rule_id === 'D1_toggle_loop_lock') {
        this.lockedTasks.set(taskId, new Date(now.getTime() + TOGGLE_LOCK_DURATION_MS));
        // 6-flip lock must end with the task UNMARKED and locked.
        if (nextStatus === 'done') {
          requiresUnmark = true;
          this.events.push({
            type: 'task_uncompleted',
            payload: {
              task_id: taskId,
              occurrence_id: occurrenceId,
              task_title: taskTitle,
              title: taskTitle,
              reason: 'flip_lock_revert',
            },
            screen,
            occurred_at: now.toISOString(),
          });
        }
      }
    }

    return {
      nag,
      lockedUntil: this.getTaskLockUntil(taskId, now),
      requiresUnmark,
    };
  }

  /**
   * Runs only the task_due detector (for the 30s tick, focus, and task-change checks)
   * so periodic checks never re-trigger old pokes or toggles.
   */
  public evaluateDueTasks(params: {
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
    prayers?: PrayerContext[];
  }): Nag | null {
    const { now, screen, state, tasks, prayers } = params;

    const nag = this.engine.evaluate({
      events: this.events,
      state,
      now,
      detectors: [taskDueDetector, taskOverdueDetector, idleDetector, idleTeasingDetector, prayerDetector],
      context: {
        current_screen: screen,
        tasks,
        prayers,
        last_cooldown_ended_at: this.lastCooldownEndedAt,
        rule_history: this.ruleHistory,
      },
    });

    if (nag) {
      if (nag.rule_id === 'E3_prayer_window_passed' && prayers) {
        const passed = prayers.find(
          (p) =>
            p.status === 'pending' &&
            now.getTime() - new Date(p.window_end).getTime() >= 15 * 60 * 1000 &&
            !this.ruleHistory.some(
              (h) =>
                h.rule_id === 'E3_prayer_window_passed' &&
                h.prayer === p.prayer &&
                h.fired_at.toISOString().slice(0, 10) === now.toISOString().slice(0, 10)
            )
        );
        this.ruleHistory.push({
          rule_id: nag.rule_id,
          fired_at: now,
          line: nag.beats[0]?.text,
          prayer: passed?.prayer,
        });
      } else {
        this.recordNagHistory(nag, now, tasks);
      }
    }

    return nag;
  }

  /**
   * Returns a diagnostic snapshot for every scheduled task today (for the #/dev debug panel).
   */
  public inspectTaskDueStatuses(params: {
    now: Date;
    screen: string;
    state: UserState;
    tasks: TaskContext[];
    activeNagRuleId?: string | null;
    hasPendingBeats?: boolean;
  }): TaskDueDebugStatus[] {
    const { now, screen, state, tasks, activeNagRuleId = null, hasPendingBeats = false } = params;
    const graceMs = this.config.task_due.grace_period_s * 1000;
    const atTimeRule = FIRST_THREE_RULES.find((r) => r.id === 'B1_task_due_at_time');
    const unmarkedRule = FIRST_THREE_RULES.find((r) => r.id === 'B1_task_due_unmarked');
    const todayStr = now.toISOString().slice(0, 10);

    const checkCooldownOrCap = (ruleId: string, cooldownSec: number, dailyCap: number): string | null => {
      const matching = this.ruleHistory
        .filter((h) => h.rule_id === ruleId)
        .sort((a, b) => b.fired_at.getTime() - a.fired_at.getTime());

      if (matching.length > 0 && cooldownSec > 0) {
        const elapsed = (now.getTime() - matching[0].fired_at.getTime()) / 1000;
        if (elapsed < cooldownSec) {
          const remaining = Math.ceil(cooldownSec - elapsed);
          return `cooldown (${remaining}s left)`;
        }
      }

      if (dailyCap > 0) {
        const todayCount = this.ruleHistory.filter(
          (h) => h.rule_id === ruleId && h.fired_at.toISOString().slice(0, 10) === todayStr
        ).length;
        if (todayCount >= dailyCap) {
          return `daily cap (${todayCount}/${dailyCap})`;
        }
      }
      return null;
    };

    const scheduledTasks = tasks.filter((t) => Boolean(t.scheduled_at));
    return scheduledTasks.map((task) => {
      const scheduledDate = new Date(task.scheduled_at!);
      const graceDate = new Date(scheduledDate.getTime() + graceMs);
      const firedSet = this.firedDueBeatsByTask.get(task.id);
      const firedBeats: string[] = [];
      if (firedSet?.has('beat1')) firedBeats.push('Beat 1 (at_time)');
      if (firedSet?.has('beat2_3')) firedBeats.push('Beats 2 & 3 (T+5m)');

      const status = task.status ?? 'pending';
      let nextBeatLabel = 'None';
      let nextBeatAt: string | null = null;
      let suppressedReason: string | null = null;

      if (status === 'done') {
        suppressedReason = 'task done';
      } else if (status === 'skipped') {
        suppressedReason = 'task skipped';
      } else {
        const elapsedMs = now.getTime() - scheduledDate.getTime();
        const targetRule = elapsedMs >= graceMs ? unmarkedRule : atTimeRule;

        if (elapsedMs < 0) {
          nextBeatLabel = 'Beat 1 (at_time)';
          nextBeatAt = scheduledDate.toISOString();
          suppressedReason = 'not due yet';
        } else if (elapsedMs < graceMs) {
          nextBeatLabel = firedSet?.has('beat1') ? 'Beats 2 & 3 (T+5m)' : 'Beat 1 (at_time)';
          nextBeatAt = firedSet?.has('beat1') ? graceDate.toISOString() : scheduledDate.toISOString();
        } else {
          nextBeatLabel = firedSet?.has('beat2_3') ? 'None (all beats fired)' : 'Beats 2 & 3 (T+5m)';
          nextBeatAt = firedSet?.has('beat2_3') ? null : graceDate.toISOString();
        }

        if (state.nags_enabled === false) {
          suppressedReason = 'nags disabled';
        } else if (screen && this.config.silenced_screens.includes(screen.toLowerCase())) {
          suppressedReason = `silenced screen (${screen})`;
        } else if (isQuietHours(now, state.quiet_hours)) {
          suppressedReason = 'quiet hours';
        } else if (
          activeNagRuleId &&
          hasPendingBeats &&
          targetRule &&
          !shouldPreemptInFlightNag(activeNagRuleId, targetRule.id, true)
        ) {
          suppressedReason = `another nag active (${activeNagRuleId})`;
        } else if (elapsedMs >= 0 && targetRule) {
          const capOrCooldown = checkCooldownOrCap(
            targetRule.id,
            targetRule.cooldown_s,
            targetRule.daily_cap
          );
          if (capOrCooldown) {
            suppressedReason = capOrCooldown;
          }
        }
      }

      return {
        taskId: task.id,
        title: task.title,
        scheduledAt: scheduledDate.toISOString(),
        scheduledTime: task.scheduled_time ?? null,
        status,
        firedBeats,
        nextBeatLabel,
        nextBeatAt,
        suppressedReason,
      };
    });
  }

  private recordNagHistory(nag: Nag, now: Date, tasks: TaskContext[]) {
    // Track which scheduled task's due beats fired for the #/dev debug panel
    if (nag.rule_id === 'B1_task_due_at_time' || nag.rule_id === 'B1_task_due_unmarked') {
      const dueSignals = taskDueDetector(this.events, { trust: 20, level: 1 }, now, this.config, { tasks });
      const targetPhase = nag.rule_id === 'B1_task_due_unmarked' ? 'unmarked_grace_passed' : 'at_time';
      const matched = dueSignals.find((s) => s.data?.phase === targetPhase);
      const taskId = matched?.data?.task_id as string | undefined;
      if (taskId) {
        const set = this.firedDueBeatsByTask.get(taskId) ?? new Set<'beat1' | 'beat2_3'>();
        set.add(nag.rule_id === 'B1_task_due_unmarked' ? 'beat2_3' : 'beat1');
        this.firedDueBeatsByTask.set(taskId, set);
      }
    }

    if (nag.beats.length === 0) {
      this.ruleHistory.push({ rule_id: nag.rule_id, fired_at: now, line_id: nag.line_id });
      return;
    }
    for (const beat of nag.beats) {
      this.ruleHistory.push({
        rule_id: nag.rule_id,
        fired_at: now,
        line_id: nag.line_id,
        line: beat.text,
      });
    }
  }
}
