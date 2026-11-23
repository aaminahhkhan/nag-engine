import { Detector, Event, RulesConfig, Signal, UserState, EngineContext } from '../types';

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
      latestCompletionByTask.set(taskId, e.type as 'task_completed' | 'task_uncompleted');
    }
  }

  for (const task of context.tasks) {
    // If task is marked done/skipped in context or its latest event is task_completed, ignore it
    if (
      task.status === 'done' ||
      task.status === 'skipped' ||
      latestCompletionByTask.get(task.id) === 'task_completed'
    ) {
      continue;
    }

    if (!task.scheduled_at) {
      continue;
    }

    const scheduledTime = new Date(task.scheduled_at);
    if (isNaN(scheduledTime.getTime())) continue;

    // Check if scheduled time has arrived
    const elapsedSec = (now.getTime() - scheduledTime.getTime()) / 1000;
    if (elapsedSec < 0) {
      // Future task, not due yet
      continue;
    }

    const gracePeriodSec = config.task_due.grace_period_s; // 300s (5 min)

    if (elapsedSec < gracePeriodSec) {
      // At the scheduled time, before 5 min grace elapsed
      signals.push({
        id: `task_due_${task.id}`,
        detector: 'task_due',
        data: {
          task_id: task.id,
          task_title: task.title,
          phase: 'at_time',
          elapsed_sec: elapsedSec,
          scheduled_time: scheduledTime
        },
        confidence: 1.0,
        occurred_at: now
      });
    } else {
      // 5 min or more past scheduled time and still unmarked
      signals.push({
        id: `task_due_${task.id}`,
        detector: 'task_due',
        data: {
          task_id: task.id,
          task_title: task.title,
          phase: 'unmarked_grace_passed',
          elapsed_sec: elapsedSec,
          scheduled_time: scheduledTime
        },
        confidence: 1.0,
        occurred_at: now
      });
    }
  }

  return signals;
};
