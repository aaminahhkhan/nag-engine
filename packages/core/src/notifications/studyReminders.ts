import { validProjectDate, type ProjectCard } from '../planner/projects';

export function validReminderTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

export function studyReminderDate(day: string, time: string): Date | null {
  if (!validProjectDate(day) || !validReminderTime(time)) return null;
  const date = new Date(day + 'T' + time + ':00');
  // A skipped local hour (e.g. daylight-saving transition) is not the requested time.
  if (!Number.isFinite(date.getTime()) || date.getHours() !== Number(time.slice(0, 2)) ||
    date.getMinutes() !== Number(time.slice(3))) return null;
  return date;
}

export function computeStudyReminderPlan(
  cards: readonly ProjectCard[], userId: string, now: Date,
  settings: {enabled: boolean; quietStart?: string | null; quietEnd?: string | null},
) {
  const { enabled, quietStart, quietEnd } = settings;
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const items: Array<{id: string; at: Date}> = [];
  let quietCount = 0;
  for (const card of cards) {
    if (card.kind !== 'exam' || card.completed) continue;
    for (const session of card.studyPlan?.sessions ?? []) {
      if (session.complete || !session.reminderTime) continue;
      const at = studyReminderDate(session.day, session.reminderTime);
      if (!at || at <= now) continue;
      if (!enabled) continue;
      if (quietStart && quietEnd && validReminderTime(quietStart) && validReminderTime(quietEnd)) {
        const start = minutes(quietStart), end = minutes(quietEnd), atMinute = minutes(session.reminderTime);
        const quiet = start <= end ? atMinute >= start && atMinute < end : atMinute >= start || atMinute < end;
        if (quiet) { quietCount++; continue; }
      }
      // The time in the key replaces a moved alarm without re-registering unchanged alarms.
      items.push({id: 'lq-study:' + JSON.stringify([userId, card.id, session.id, at.getTime()]), at});
    }
  }
  return { items, quietCount };
}

export function diffStudyReminders(existing: readonly string[], desired: ReturnType<typeof computeStudyReminderPlan>['items']) {
  const pending = new Set(existing.filter(id => id.startsWith('lq-study:')));
  const wanted = new Set(desired.map(item => item.id));
  return {
    cancel: [...pending].filter(id => !wanted.has(id)),
    schedule: desired.filter(item => !pending.has(item.id)),
  };
}
