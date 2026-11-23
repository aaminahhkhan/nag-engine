import { RulesEngine } from '../rules/engine';
import { taskDueDetector } from '../rules/detectors/taskDueDetector';
import { Event, Nag, RulesConfig, TaskContext, UserState } from '../rules/types';

export interface RuleHistoryEntry {
  rule_id: string;
  fired_at: Date;
  line?: string;
}

export interface ScheduledBeat {
  index: number;
  text: string;
  showAtOffsetMs: number;
}

export const TOGGLE_LOCK_DURATION_MS = 120_000; // 2 minutes (D1)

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
  private events: Event[] = [];
  private ruleHistory: RuleHistoryEntry[] = [];
  private lockedTasks = new Map<string, Date>();

  constructor(options?: {
    config?: Partial<RulesConfig>;
    randomFn?: () => number;
    linePools?: Record<string, string[]>;
  }) {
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
      this.recordNagHistory(nag, now);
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
  }): { nag: Nag | null; lockedUntil: Date | null } {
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

    if (nag) {
      this.recordNagHistory(nag, now);
      if (nag.rule_id === 'D1_toggle_loop_lock') {
        this.lockedTasks.set(taskId, new Date(now.getTime() + TOGGLE_LOCK_DURATION_MS));
      }
    }

    return {
      nag,
      lockedUntil: this.getTaskLockUntil(taskId, now),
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
      this.recordNagHistory(nag, now);
    }

    return nag;
  }

  private recordNagHistory(nag: Nag, now: Date) {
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
