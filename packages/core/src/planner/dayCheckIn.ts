import type { HomeTaskItem } from '../home/taskOrdering';
import { chooseFreeTimeTask } from './freeTime';

const MINUTE = 60_000;
type Task = Pick<HomeTaskItem, 'id' | 'title' | 'status' | 'important' | 'duration_min' | 'scheduled_at'>;
export type CheckInStage = 'tentative' | 'leaving' | 'home';

export function parseCheckInMinutes(value: string, maximum: number): number | null {
  if (!/^\d{1,3}$/.test(value.trim())) return null;
  const minutes = Number(value);
  return minutes <= maximum ? minutes : null;
}

export function planDayCheckIn<T extends Task>(tasks: readonly T[], input: {
  checkedInAt: Date; now: Date; travel: number; rest: number; window: number; exclude?: ReadonlySet<string>;
}) {
  const {checkedInAt, now, travel, rest, window, exclude} = input;
  const began = checkedInAt.getTime(), current = now.getTime();
  if (!Number.isFinite(began) || !Number.isFinite(current) || current < began ||
      ![travel, rest, window].every(n => Number.isInteger(n) && n >= 0 && n <= 240)) {
    return {kind:'invalid' as const};
  }
  const midnight = new Date(checkedInAt);
  midnight.setHours(24, 0, 0, 0);
  if (current >= midnight.getTime()) return {kind:'expired' as const};
  const arrival = new Date(began + travel * MINUTE);
  const workStarts = began + (travel + rest) * MINUTE;
  const startsAt = new Date(Math.max(current, workStarts));
  const latest = Math.min(workStarts + window * MINUTE, midnight.getTime());
  if (startsAt.getTime() >= latest) return {kind:'no_window' as const, arrival, startsAt};
  const scheduled = tasks.flatMap(task => {
    if (task.status !== 'pending' || !task.scheduled_at) return [];
    const start = new Date(task.scheduled_at).getTime();
    return Number.isFinite(start) ? [{task, start}] : [];
  }).sort((a,b) => a.start - b.start);
  const conflict = scheduled.find(({task,start}) =>
    // A commitment during the trip/rest still matters, even if it might finish
    // before flexible work starts. Don't quietly plan around missing it.
    (start >= Math.max(began, current) && start <= startsAt.getTime()) ||
    (start < Math.max(began, current) && !!task.duration_min &&
      start + task.duration_min * MINUTE > current)
  );
  if (conflict) return {kind:'commitment' as const, task:conflict.task, arrival, startsAt};
  const next = scheduled.find(({start}) => start > startsAt.getTime() && start < latest);
  const endsAt = new Date(next?.start ?? latest);
  const choice = chooseFreeTimeTask(tasks.filter(task => !task.scheduled_at), startsAt, endsAt, {excludedIds:exclude});
  return {kind:'proposal' as const, arrival, startsAt, endsAt, next:next?.task, choice};
}
