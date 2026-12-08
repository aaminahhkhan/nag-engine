import { DEFAULT_RULES_CONFIG } from '../rules/config';

export function getTaskReminderTimes(scheduledAt: string | Date, durationMin?: number | null,
  graceSeconds = DEFAULT_RULES_CONFIG.task_due.grace_period_s
) {
  const startsAt = new Date(scheduledAt).getTime();
  if (!Number.isFinite(startsAt)) return null;
  const windowMs = graceSeconds * 1000;
  const checkInAt = typeof durationMin === 'number' && Number.isFinite(durationMin) && durationMin > 0
    ? startsAt + durationMin * 60_000 + windowMs
    : null;
  return { startsAt, checkInAt, windowMs };
}
