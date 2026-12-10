import type { HomeTaskItem } from '../home/taskOrdering';
import { proposeLifeDay, type LifeItem } from './lifeDay';

import type { NamedStudyBlock } from './taskMove';

const MINUTE = 60_000;

function dayBoundary(now: Date, timeZone: string): number {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' });
  const today = day.format(now);
  let low = now.getTime(), high = low + 27 * 60 * MINUTE;
  while (high - low > 1) {
    const middle = low + Math.floor((high - low) / 2);
    if (day.format(middle) === today) low = middle;
    else high = middle;
  }
  return high;
}

/** A read-only proposal. Agenda times and explicit study blocks are never moved. */
export function previewAgendaDay(
  tasks: readonly HomeTaskItem[], now: Date, timeZone: string, restMinutes = 0,
  studyBlocks: readonly NamedStudyBlock[] = [],
) {
  const start = now.getTime();
  // Round up so a suggestion never starts in an already elapsed minute.
  const rounded = Math.ceil(start / MINUTE) * MINUTE;
  const end = dayBoundary(now, timeZone);
  const rest = Number.isInteger(restMinutes) && restMinutes > 0
    ? Math.min(restMinutes, 120, Math.max(0, Math.floor((end - rounded) / MINUTE))) : 0;
  let limit = end;
  const items: LifeItem[] = [];
  const unknown: { id: string; title: string; scheduled: boolean }[] = [];

  for (const task of tasks) {
    if (task.status !== 'pending') continue;
    const at = task.scheduled_at ? Date.parse(task.scheduled_at) : NaN;
    const scheduled = Boolean(task.scheduled_at || task.schedule_time);
    if (at >= end) continue;
    const duration = task.duration_min ?? 0;
    if (!(Number.isFinite(duration) && duration > 0) || (scheduled && !Number.isFinite(at))) {
      unknown.push({ id: task.id, title: task.title, scheduled });
      // A commitment with an unknown end may still be happening. Don't suggest
      // work after it just because the planner has no estimate for it.
      if (scheduled) limit = Math.min(limit, Number.isFinite(at) ? Math.max(start, at) : start);
      continue;
    }
    if (scheduled && at + duration * MINUTE <= start) continue;
    items.push({
      id: task.id, title: task.title, domain: 'personal', durationMinutes: duration,
      priority: task.important ? 5 : 3, flexibility: scheduled ? 'fixed' : 'flexible',
      startAt: scheduled ? task.scheduled_at! : undefined,
    });
  }

  for (const block of studyBlocks) {
    const at = Date.parse(block.starts_at), until = Date.parse(block.ends_at);
    if (!Number.isFinite(at) || !Number.isFinite(until) || until <= Math.max(at, start) || at >= end) continue;
    items.push({ id: block.id, title: block.title, domain: 'study', priority: 5, flexibility: 'fixed',
      startAt: block.starts_at, durationMinutes: (until - at) / MINUTE });
  }

  const iso = (ms: number) => new Date(ms).toISOString();
  const plan = proposeLifeDay(items, iso(start), iso(end), 10, {
    fitNotBefore: iso(rounded + rest * MINUTE),
    fitNotAfter: iso(limit),
  });
  const titles = new Map(items.map(item => [item.id, item.title]));
  return {
    slots: plan.slots,
    unscheduled: plan.unscheduled.map(id => ({ id, title: titles.get(id)! })),
    overlaps: plan.conflictDetails.flatMap(detail => detail.kind === 'overlap'
      ? [{ ids: detail.ids, titles: detail.ids.map(id => titles.get(id)!) }]
      : []),
    needsDetails: unknown,
    restMinutes: rest,
  };
}
