import { Detector, Signal } from '../types';

/**
 * A3: Detects when the user has been idling inside the app (Home/Agenda) for 5+ minutes
 * with pending tasks and no task completion activity.
 */
export const idleDetector: Detector = (events, _state, now, _config, context) => {
  const screen = context?.current_screen;
  if (screen !== 'home' && screen !== 'agenda') return [];

  const pendingTasks = (context?.tasks ?? []).filter((t) => t.status === 'pending');
  if (pendingTasks.length === 0) return [];

  const IDLE_MS = 5 * 60 * 1000;
  const openEvents = events
    .filter((ev) => ev.type === 'app_opened' || ev.type === 'screen_viewed')
    .sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());

  if (openEvents.length === 0) return [];
  const lastOpenMs = new Date(openEvents[0].occurred_at).getTime();
  if (now.getTime() - lastOpenMs < IDLE_MS) return [];

  const recentWork = events.some((ev) => {
    if (ev.type !== 'task_completed' && ev.type !== 'task_created') return false;
    const t = new Date(ev.occurred_at).getTime();
    return now.getTime() - t < IDLE_MS;
  });

  if (recentWork) return [];

  const signal: Signal = {
    id: `idle_in_app_${Math.floor(now.getTime() / 60000)}`,
    detector: 'idle_in_app',
    data: {
      pending_count: pendingTasks.length,
    },
    confidence: 0.85,
    occurred_at: now,
  };

  return [signal];
};
