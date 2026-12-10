import type { HomeTaskItem } from '../home/taskOrdering';
import { chooseFreeTimeTask } from './freeTime';
import { nextLocalDayBoundary } from './agendaDayPreview';
import type { NamedStudyBlock } from './taskMove';

const MINUTE = 60_000;
type Task = Pick<HomeTaskItem, 'id' | 'title' | 'status' | 'important' | 'duration_min' | 'scheduled_at'> & Partial<Pick<HomeTaskItem, 'schedule_time'>>;
export type CheckInStage = 'tentative' | 'leaving' | 'home';

export function parseCheckInMinutes(value: string, maximum: number): number | null {
  if (!/^\d{1,3}$/.test(value.trim())) return null;
  const minutes = Number(value);
  return minutes <= maximum ? minutes : null;
}

export function planDayCheckIn<T extends Task>(tasks: readonly T[], input: {
  timeZone?: string; studyBlocks?: readonly NamedStudyBlock[];
  checkedInAt: Date; now: Date; travel: number; rest: number; window: number; exclude?: ReadonlySet<string>;
}) {
  const {checkedInAt, now, travel, rest, window, exclude, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone, studyBlocks = []} = input;
  const began = checkedInAt.getTime(), current = now.getTime();
  if (!Number.isFinite(began) || !Number.isFinite(current) || current < began ||
      ![travel, rest, window].every(n => Number.isInteger(n) && n >= 0 && n <= 240)) {
    return {kind:'invalid' as const};
  }
  let midnight: number;
  try {
    midnight = nextLocalDayBoundary(checkedInAt, timeZone);
  } catch (error) {
    if (error instanceof RangeError) return {kind:'invalid' as const};
    throw error;
  }
  if (current >= midnight) return {kind:'expired' as const};
  const arrival = new Date(began + travel * MINUTE);
  const workStarts = began + (travel + rest) * MINUTE;
  const startsAt = new Date(Math.max(current, workStarts));
  const latest = Math.min(workStarts + window * MINUTE, midnight);
  if (startsAt.getTime() >= latest) return {kind:'no_window' as const, arrival, startsAt};
  const fixedTasks = tasks.filter(task => task.status === 'pending' && (task.scheduled_at || task.schedule_time));
  const unknownTime = fixedTasks.find(task => !task.scheduled_at || !Number.isFinite(Date.parse(task.scheduled_at)));
  if (unknownTime) return {kind:'unknown_time' as const, task:unknownTime, arrival};
  const scheduled = [
    ...fixedTasks.map(task => {
      const start = Date.parse(task.scheduled_at!);
      const duration = task.duration_min ?? 0;
      const end = Number.isFinite(duration) && duration > 0 ? start + duration * MINUTE : Infinity;
      return {task, start, end};
    }),
    ...studyBlocks.flatMap(task => {
      const start = Date.parse(task.starts_at), end = Date.parse(task.ends_at);
      return Number.isFinite(start) && Number.isFinite(end) && end > start ? [{task, start, end}] : [];
    }),
  ].sort((a,b) => a.start - b.start);
  const conflict = scheduled.find(({start,end}) =>
    // Mention a commitment during travel/rest even if work would start later.
    (start >= Math.max(began, current) && start <= startsAt.getTime()) ||
    (start < current && end > current)
  );
  if (conflict) return {kind:'commitment' as const, task:conflict.task, arrival, startsAt};
  const next = scheduled.find(({start}) => start > startsAt.getTime() && start < latest);
  const endsAt = new Date(next?.start ?? latest);
  const choice = chooseFreeTimeTask(tasks.filter(task => !task.scheduled_at && !task.schedule_time), startsAt, endsAt, {excludedIds:exclude});
  return {kind:'proposal' as const, arrival, startsAt, endsAt, next:next?.task, choice};
}
