import { DEFAULT_RULES_CONFIG } from '../rules/config';
import { isQuietHours, RulesEngine } from '../rules/engine';
import { taskDueDetector } from '../rules/detectors/taskDueDetector';
import { FIRST_THREE_RULES } from '../rules/rules';
import { Event, Nag, RulesConfig, TaskContext, UserState } from '../rules/types';

export interface RuleHistoryEntry {
  rule_id: string;
  fired_at: Date;
  line?: string;
  task_id?: string;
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
  }): Nag | null {
    const { now, screen, state, tasks } = params;

    const nag = this.engine.evaluate({
      events: this.events,
      state,
      now,
      detectors: [taskDueDetector],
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
      this.ruleHistory.push({ rule_id: nag.rule_id, fired_at: now });
      return;
    }
    for (const beat of nag.beats) {
      this.ruleHistory.push({
        rule_id: nag.rule_id,
        fired_at: now,
        line: beat.text,
      });
    }
  }
}
