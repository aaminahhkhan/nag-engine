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

  // Completed task ids from recent events
  const completedTaskIds = new Set(
    events
      .filter((e) => e.type === 'task_completed')
      .map((e) => e.payload?.task_id || e.payload?.id)
      .filter(Boolean)
  );

  for (const task of context.tasks) {
    // If task is marked done in context or completed in events, ignore it
    if (task.status === 'done' || task.status === 'skipped' || completedTaskIds.has(task.id)) {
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
