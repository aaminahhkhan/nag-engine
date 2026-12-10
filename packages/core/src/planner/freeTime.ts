import type { HomeTaskItem } from '../home/taskOrdering';

type PlannerTask = Pick<HomeTaskItem, 'id' | 'title' | 'status' | 'important' | 'duration_min' | 'scheduled_at'>;
export type FreeTimeChoice = ({reservedRestMinutes?:number} & (
  | { kind: 'task'; task: PlannerTask; minutesAvailable: number }
  | { kind: 'rest' | 'rest_buffer' | 'no_fit' | 'missing_duration' | 'next_commitment'; minutesAvailable: number }));

const MINUTE = 60_000;

export function chooseFreeTimeTask<T extends PlannerTask>(
  tasks: readonly T[],
  now: Date,
  freeUntil: Date,
  options: { rest?: boolean; reserveFirstMinutes?:number; excludedIds?: ReadonlySet<string>; commitments?: readonly { starts_at: string; ends_at: string }[] } = {}
): FreeTimeChoice {
  const current = now.getTime();
  const end = freeUntil.getTime();
  if (!Number.isFinite(current) || !Number.isFinite(end) || end <= current) {
    return { kind: 'no_fit', minutesAvailable: 0 };
  }
  const startOf = (task: PlannerTask) => task.scheduled_at ? new Date(task.scheduled_at).getTime() : NaN;
  const pending = tasks.filter((task) => task.status === 'pending');
  const blocks = (options.commitments ?? []).flatMap(({starts_at, ends_at}) => {
    const start = Date.parse(starts_at), finish = Date.parse(ends_at);
    return Number.isFinite(start) && Number.isFinite(finish) && finish > start ? [{start,finish}] : [];
  });
  const nextStudy = blocks.reduce((earliest, block) => block.start > current ? Math.min(earliest, block.start) : earliest, Infinity);
  const next = pending.reduce((earliest, task) => {
    const start = startOf(task);
    return start > current ? Math.min(earliest, start) : earliest;
  }, nextStudy);
  const gap = Math.max(0, Math.floor((Math.min(end, next) - current) / MINUTE));
  if (options.rest) return { kind:'rest', minutesAvailable:gap };
  if (blocks.some(block=>block.start<=current && block.finish>current) || pending.some(task=>{
    const start=startOf(task);
    return start<=current && start+(task.duration_min ?? 0)*MINUTE>current;
  })) return {kind:'next_commitment',minutesAvailable:0};
  const preferred = options.reserveFirstMinutes ?? 0;
  const reservedRestMinutes = Number.isInteger(preferred)&&preferred>=1&&preferred<=120 ? Math.min(gap,preferred) : 0;
  const minutesAvailable = gap-reservedRestMinutes;
  const available = {minutesAvailable,...(reservedRestMinutes?{reservedRestMinutes}:{})};
  if(reservedRestMinutes && !minutesAvailable) return {kind:'rest_buffer',...available};

  const candidates = pending.filter((task) => !(startOf(task) > current) && !options.excludedIds?.has(task.id));
  const hasDuration = (task: PlannerTask) =>
    Number.isFinite(task.duration_min) && (task.duration_min ?? 0) > 0;
  // A short buffer keeps the suggestion from consuming the entire gap.
  const sorted = candidates
    .filter((task) => hasDuration(task) && task.duration_min! + 2 <= minutesAvailable)
    .sort((a, b) =>
      Number(b.important) - Number(a.important) ||
      (a.duration_min! - b.duration_min!)
    );
  if (sorted[0]) return { kind: 'task', task: sorted[0], ...available };
  if (next < end) return {kind:'next_commitment',...available};
  if (candidates.some((task) => !hasDuration(task))) return {kind:'missing_duration',...available};
  return {kind:'no_fit',...available};
}
