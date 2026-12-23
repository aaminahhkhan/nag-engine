import { getTaskReminderTimes } from '../../notifications/taskTiming';
import { Detector, Event, RulesConfig, Signal, UserState, EngineContext, TaskContext } from '../types';

export function taskReminderKey(task: TaskContext, scheduledMs: number): string {
  // Include schedule time so moving an occurrence gives it a fresh reminder.
  // The rule ID distinguishes start and check-in for the same occurrence.
  return JSON.stringify([task.id, task.occurrence_id ?? task.occurrence_date ?? '', scheduledMs]);
}

export const taskDueDetector: Detector = (
  events: Event[],
  _state: UserState,
  now: Date,
  config: RulesConfig,
  context?: EngineContext
): Signal[] => {
  if (!context?.tasks || context.tasks.length === 0) return [];

  const signals: Signal[] = [];

  // Determine latest completion state per task from events up to `now`
  const completionEvents = events
    .filter(
      (e) =>
        (e.type === 'task_completed' || e.type === 'task_uncompleted') &&
        new Date(e.occurred_at).getTime() <= now.getTime()
    )
    .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime());

  const latestCompletionByTask = new Map<string, 'task_completed' | 'task_uncompleted'>();
  for (const e of completionEvents) {
    const taskId = e.payload?.task_id || e.payload?.id;
    if (taskId) {
      const key = e.payload?.occurrence_id ?? taskId;
      latestCompletionByTask.set(key, e.type as 'task_completed' | 'task_uncompleted');
    }
  }

  for (const task of context.tasks) {
    // If task is marked done/skipped in context or its latest event is task_completed, ignore it
    if (
      task.status === 'done' ||
      task.status === 'skipped' ||
      ((!context.task_snapshot_authoritative||task.status===undefined) && latestCompletionByTask.get(task.occurrence_id ?? task.id) === 'task_completed')
    ) {
      continue;
    }

    if (!task.scheduled_at) {
      continue;
    }

    const timing = getTaskReminderTimes(task.scheduled_at, task.duration_min, config.task_due.grace_period_s);
    if (!timing) continue;
    const currentMs = now.getTime();
    const elapsedMs = currentMs - timing.startsAt;
    const atStart = elapsedMs >= 0 && elapsedMs < timing.windowMs;
    const atCheckIn = timing.checkInAt !== null && currentMs >= timing.checkInAt
      && currentMs < timing.checkInAt + timing.windowMs;
    if (!atStart && !atCheckIn) continue;

    signals.push({
      id: `task_due_${task.id}`,
      detector: 'task_due',
      data: {
        task_id: task.id,
        reminder_key: taskReminderKey(task, timing.startsAt),
        task_title: task.title,
        phase: atCheckIn ? 'unmarked_grace_passed' : 'at_time',
        elapsed_sec: elapsedMs / 1000,
        scheduled_time: new Date(timing.startsAt),
      },
      confidence: 1.0,
      occurred_at: now,
    });
  }

  // The oldest still-relevant reminder gets the next available bubble.
  return signals.sort((a, b) => a.data.scheduled_time.getTime() - b.data.scheduled_time.getTime());
};
