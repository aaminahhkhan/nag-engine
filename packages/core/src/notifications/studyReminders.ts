import { validProjectDate, type ProjectCard } from '../planner/projects';

export function validReminderTime(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

const zoneFormatters = new Map<string, Intl.DateTimeFormat>();
const DAY_MS = 24 * 60 * 60_000;

function formattedWallMs(at: number, formatter: Intl.DateTimeFormat): number {
  const parts = Object.fromEntries(formatter.formatToParts(at).map(part => [part.type, part.value]));
  return Date.parse(parts.year.padStart(4, '0') + '-' + parts.month + '-' + parts.day +
    'T' + (parts.hour === '24' ? '00' : parts.hour) + ':' + parts.minute + ':' + parts.second + 'Z');
}

/** Saved dates and times are wall time in the profile zone, not the device zone. */
export function studyReminderDate(day: string, time: string, timeZone: string): Date | null {
  if (!validProjectDate(day) || !validReminderTime(time) || !timeZone) return null;
  const wall = Date.parse(day + 'T' + time + ':00Z');
  try {
    let formatter = zoneFormatters.get(timeZone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat('en-GB', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      });
      zoneFormatters.set(timeZone, formatter);
    }
    // Check offsets on both sides of a transition, then round-trip candidates.
    // Reject skipped wall times; prefer the earlier instant in a repeated hour.
    const offsets = new Set([wall - DAY_MS, wall, wall + DAY_MS]
      .map(at => formattedWallMs(at, formatter!) - at));
    const instants = [...offsets].map(offset => wall - offset)
      .filter(at => Number.isFinite(at) && formattedWallMs(at, formatter!) === wall)
      .sort((a, b) => a - b);
    return instants.length ? new Date(instants[0]) : null;
  } catch {
    // Never silently schedule an alarm in the device zone.
    return null;
  }
}

export function computeStudyReminderPlan(
  cards: readonly ProjectCard[], userId: string, now: Date,
  settings: {enabled: boolean; timeZone: string; quietStart?: string | null; quietEnd?: string | null},
) {
  const { enabled, timeZone, quietStart, quietEnd } = settings;
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const items: Array<{id: string; at: Date}> = [];
  let quietCount = 0;
  for (const card of cards) {
    if (card.kind !== 'exam' || card.completed) continue;
    for (const session of card.studyPlan?.sessions ?? []) {
      if (session.complete || !session.reminderTime) continue;
      const at = studyReminderDate(session.day, session.reminderTime, timeZone);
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
