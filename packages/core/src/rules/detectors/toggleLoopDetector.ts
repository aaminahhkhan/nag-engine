import { Detector, Event, RulesConfig, Signal, UserState, EngineContext } from '../types';

export const toggleLoopDetector: Detector = (
  events: Event[],
  _state: UserState,
  now: Date,
  config: RulesConfig,
  context?: EngineContext
): Signal[] => {
  const windowMs = config.toggle_loop.window_s * 1000;
  const cutoff = new Date(now.getTime() - windowMs);

  // Filter task_completed and task_uncompleted events within window
  const toggles = events
    .filter(e => (e.type==='task_completed'||e.type==='task_uncompleted') && e.payload?.reason!=='flip_lock_revert' && (e.payload?.task_id||e.payload?.occurrence_id))
    .map((e) => ({
      ...e,
      taskId: e.payload?.task_id || e.payload?.occurrence_id,
      occurrenceKey:e.payload?.occurrence_id || e.payload?.task_id,
      taskTitle: e.payload?.task_title || e.payload?.title,
      date: new Date(e.occurred_at)
    }))
    .filter((e) => e.date >= cutoff && e.date <= now)
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  if (toggles.length === 0) return [];

  const latestToggle = toggles[toggles.length - 1];
  const timeSinceLatest = (now.getTime() - latestToggle.date.getTime()) / 1000;
  if (timeSinceLatest > 10) {
    return [];
  }

  // Only the occurrence just toggled can trigger its flip rule. An older
  // loop on A must never cause the user's legitimate action on B to lock B.
  const byTask = new Map<string, typeof toggles>();
  byTask.set(latestToggle.taskId,toggles.filter(t=>t.occurrenceKey===latestToggle.occurrenceKey));

  const signals: Signal[] = [];

  for (const [taskId, list] of byTask.entries()) {
    const flipCount = list.length;
    if (flipCount >= config.toggle_loop.tier_1) {
      let tier: 'tier_1' | 'tier_2' | 'lock' = 'tier_1';
      let poolKey = 'D1_tier_1';
      let locked = false;

      if (flipCount >= config.toggle_loop.lock) {
        tier = 'lock';
        poolKey = 'D1_lock';
        locked = true;
      } else if (flipCount >= config.toggle_loop.tier_2) {
        tier = 'tier_2';
        poolKey = 'D1_tier_2';
      } else {
        tier = 'tier_1';
        poolKey = 'D1_tier_1';
      }

      // Try finding the task title from context if not in payload
      let taskTitle = list[list.length - 1].taskTitle;
      if (!taskTitle && context?.tasks) {
        const found = context.tasks.find((t) => t.id === taskId);
        if (found) taskTitle = found.title;
      }

      signals.push({
        id: `toggle_loop_${taskId}`,
        detector: 'toggle_loop',
        data: {
          task_id: taskId,
          task_title: taskTitle || 'task',
          flip_count: flipCount,
          tier,
          pool_key: poolKey,
          locked
        },
        confidence: 1.0,
        occurred_at: latestToggle.date
      });
    }
  }

  return signals;
};
