import { Detector, Signal } from '../types';

/**
 * B2: Detects when 2+ pending scheduled tasks have piled up past their scheduled time
 * (more than 30 minutes overdue).
 */
export const taskOverdueDetector: Detector = (_events, _state, now, _config, context) => {
  const tasks = context?.tasks ?? [];
  const OVERDUE_THRESHOLD_MS = 30 * 60 * 1000;

  const overdueTasks = tasks.filter((task) => {
    if (task.status !== 'pending') return false;
    if (!task.scheduled_at) return false;
    const schedMs = new Date(task.scheduled_at).getTime();
    if (Number.isNaN(schedMs)) return false;
    const plannedWorkMs = typeof task.duration_min === 'number' && task.duration_min > 0
      ? task.duration_min * 60_000 : 0;
    return now.getTime() - schedMs - plannedWorkMs >= OVERDUE_THRESHOLD_MS;
  });

  if (overdueTasks.length < 2) return [];

  const signal: Signal = {
    id: `task_overdue_${overdueTasks.length}`,
    detector: 'task_overdue',
    data: {
      count: overdueTasks.length,
      n: overdueTasks.length,
      task_title: overdueTasks[0].title,
      task_id: overdueTasks[0].id,
    },
    confidence: 0.9,
    occurred_at: now,
  };

  return [signal];
};
