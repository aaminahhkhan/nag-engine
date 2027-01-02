import { Detector, Event, RulesConfig, Signal, EngineContext } from '../types';

export interface BulkMarkEvaluation {
  triggered: boolean;
  isLateCatchUp: boolean;
  count: number;
  windowStartMs: number;
  windowEndMs: number;
}

export function evaluateBulkMarkWindow(
  events: Event[],
  now: Date,
  config: RulesConfig,
  context?: EngineContext
): BulkMarkEvaluation {
  const nowMs = now.getTime();
  const maxWindowMs = Math.max(config.bulk_mark.window_s, config.bulk_mark.small_day_window_s) * 1000;

  // Consider completions within the last 2 minutes so D3 (mark_then_undo) can also inspect recent bulk marks,
  // while D2 itself checks completions ending near `now` (within maxWindowMs).
  const recentCompletions = events
    .filter((ev) => {
      if (ev.type !== 'task_completed') return false;
      const t = new Date(ev.occurred_at).getTime();
      return t <= nowMs && nowMs - t <= maxWindowMs;
    })
    .sort((a, b) => new Date(a.occurred_at).getTime() - new Date(b.occurred_at).getTime());

  if (recentCompletions.length === 0) {
    return { triggered: false, isLateCatchUp: false, count: 0, windowStartMs: 0, windowEndMs: 0 };
  }

  // Must have a recent completion within the last 10s to trigger live D2
  const latestCompletionMs = new Date(recentCompletions[recentCompletions.length - 1].occurred_at).getTime();
  if (nowMs - latestCompletionMs > 10_000) {
    return { triggered: false, isLateCatchUp: false, count: 0, windowStartMs: 0, windowEndMs: 0 };
  }

  // 1. Check 4+ distinct tasks within 15s (config.bulk_mark.window_s)
  const window15Ms = config.bulk_mark.window_s * 1000;
  const in15s = recentCompletions.filter(
    (ev) => latestCompletionMs - new Date(ev.occurred_at).getTime() <= window15Ms
  );
  const distinct15s = new Map<string, Event>();
  for (const ev of in15s) {
    const id = String(ev.payload?.occurrence_id || ev.payload?.task_id || '');
    if (id) distinct15s.set(id, ev);
  }

  // 2. Check all tasks within 5s if the day has <= 3 tasks (and at least 2 tasks)
  const window5Ms = config.bulk_mark.small_day_window_s * 1000;
  const in5s = recentCompletions.filter(
    (ev) => latestCompletionMs - new Date(ev.occurred_at).getTime() <= window5Ms
  );
  const distinct5s = new Map<string, Event>();
  for (const ev of in5s) {
    const id = String(ev.payload?.occurrence_id || ev.payload?.task_id || '');
    if (id) distinct5s.set(id, ev);
  }

  const totalTasksToday = context?.tasks?.length ?? 0;
  const isSmallDayAllDone =
    (totalTasksToday >= 2 &&
      totalTasksToday <= config.bulk_mark.small_day_max_tasks &&
      distinct5s.size >= totalTasksToday) ||
    (totalTasksToday === 0 && distinct5s.size === 3);

  const isFourIn15s = distinct15s.size >= config.bulk_mark.threshold;

  if (!isFourIn15s && !isSmallDayAllDone) {
    return { triggered: false, isLateCatchUp: false, count: 0, windowStartMs: 0, windowEndMs: 0 };
  }

  const matchedEvents = isFourIn15s ? [...distinct15s.values()] : [...distinct5s.values()];
  const lateThresholdMs = config.bulk_mark.late_catchup_hours * 3600 * 1000;
  const tasksById = new Map((context?.tasks ?? []).map((t) => [t.id, t]));

  // Check if all matched tasks had scheduled_at >= 2 hours ago (late catch-up -> no penalty)
  let lateCount = 0;
  for (const ev of matchedEvents) {
    const taskId = String(ev.payload?.task_id || ev.payload?.occurrence_id || '');
    const taskCtx = tasksById.get(taskId);
    const schedStr = ev.payload?.scheduled_at || taskCtx?.scheduled_at;
    if (schedStr) {
      const schedMs = new Date(schedStr).getTime();
      const compMs = new Date(ev.occurred_at).getTime();
      if (!Number.isNaN(schedMs) && compMs - schedMs >= lateThresholdMs) {
        lateCount++;
      }
    }
  }

  const isLateCatchUp = matchedEvents.length > 0 && lateCount === matchedEvents.length;
  const firstMs = new Date(matchedEvents[0].occurred_at).getTime();

  return {
    triggered: true,
    isLateCatchUp,
    count: matchedEvents.length,
    windowStartMs: firstMs,
    windowEndMs: latestCompletionMs,
  };
}

/**
 * D2: Bulk mark detector
 * - 4+ tasks marked within 15 seconds, OR all tasks within 5 seconds if the day has 3 or fewer.
 * - Tasks whose scheduled time passed 2+ hours ago count as late catch-up with no penalty.
 */
export const bulkMarkDetector: Detector = (events, _state, now, config, context) => {
  const res = evaluateBulkMarkWindow(events, now, config, context);
  if (!res.triggered) return [];

  const signal: Signal = {
    id: `bulk_mark_${res.isLateCatchUp ? 'catchup' : 'fast'}_${res.count}_${Math.floor(now.getTime() / 1000)}`,
    detector: 'bulk_mark',
    data: {
      count: res.count,
      n: res.count,
      phase: res.isLateCatchUp ? 'late_catch_up' : 'suspicious',
      late_catch_up: res.isLateCatchUp,
    },
    confidence: 0.95,
    occurred_at: now,
  };

  return [signal];
};
