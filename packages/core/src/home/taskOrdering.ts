export interface EditableTask {
  task_id: string;
  title: string;
  kind?: 'routine' | 'one_off';
  effort: number;
  important: boolean;
  schedule_time?: string | null;
  duration_min?: number | null;
  routineDays?: number[] | null;
  routineStartDate?:string|null;
  routineRevision?:string;
  /** Series definition, separate from the individual occurrence clock. */
  routineScheduleTime?: string | null;
}

export interface HomeTaskItem extends EditableTask {
  id: string;
  /** Current canonical read revisions, not user data or a completion receipt. */
  taskRevision?:string;
  occurrenceRevision?:string;
  scheduled_at?: string | null;
  completed_at?: string | null;
  quick_mark_created_at?:string|null;
  clock_override?: boolean;
  occurrence_date: string;
  status: 'pending' | 'done' | 'skipped';
  xp_awarded: number;
  coins_awarded: number;
}

/** A saved wall clock without one verified instant cannot have an alarm. */
export function taskClockNeedsReview(task:Pick<HomeTaskItem,'status'|'schedule_time'|'scheduled_at'>):boolean {
  return task.status==='pending' && !!task.schedule_time &&
    (!task.scheduled_at || !Number.isFinite(Date.parse(task.scheduled_at)));
}

function statusRank(status: HomeTaskItem['status']): number {
  if (status === 'pending') return 0;
  if (status === 'done') return 1;
  return 2;
}

function parseTimeMs(scheduledAt?: string | null): number | null {
  if (!scheduledAt) return null;
  const ms = new Date(scheduledAt).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Sorts today's tasks urgent-first:
 * 1. Pending before done before skipped.
 * 2. Within pending: overdue tasks first (important before normal, earliest due first).
 * 3. Next: upcoming/unscheduled important tasks before normal tasks.
 * 4. Within same urgency: scheduled tasks (earliest first) before unscheduled.
 * 5. Tie-breakers: higher effort first, then alphabetical title.
 */
export function sortTasksUrgentFirst<T extends HomeTaskItem>(tasks: readonly T[], now: Date): T[] {
  const nowMs = now.getTime();

  return [...tasks].sort((a, b) => {
    const statusDiff = statusRank(a.status) - statusRank(b.status);
    if (statusDiff !== 0) return statusDiff;

    const aTime = parseTimeMs(a.scheduled_at);
    const bTime = parseTimeMs(b.scheduled_at);

    if (a.status === 'pending') {
      const aOverdue = aTime !== null && aTime <= nowMs;
      const bOverdue = bTime !== null && bTime <= nowMs;
      if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;

      if (a.important !== b.important) return a.important ? -1 : 1;
    }

    if (aTime !== null && bTime !== null && aTime !== bTime) {
      return aTime - bTime;
    }
    if (aTime !== null && bTime === null) return -1;
    if (aTime === null && bTime !== null) return 1;

    if (a.important !== b.important) return a.important ? -1 : 1;

    if (a.effort !== b.effort) return b.effort - a.effort;

    return a.title.localeCompare(b.title);
  });
}

/**
 * Returns the top `limit` (default 5) urgent-first tasks for the Home screen.
 */
export function selectHomeTasks<T extends HomeTaskItem>(
  tasks: readonly T[],
  now: Date,
  limit = 5
): T[] {
  return sortTasksUrgentFirst(tasks, now).slice(0, Math.max(0, limit));
}


/** Home presents the first known pending item, not an unsolicited work
 * recommendation. A protected, unresolved, or locked moment must not turn
 * into a different suggested task simply because it is next in the list. */
export type HomePriorityState=
  |{kind:'empty'|'settled'|'protected'|'unverified'}
  |{kind:'priority'|'clock'|'locked';id:string};
export function homePriorityState(tasks:readonly HomeTaskItem[],now:Date,context:{
  planning:'ready'|'protected'|'unverified';lockedTaskIds:readonly string[];clockNeedsReview?:(task:HomeTaskItem)=>boolean;
}):HomePriorityState{
  const first=sortTasksUrgentFirst(tasks,now).find(task=>task.status==='pending');
  if(!first)return {kind:tasks.length?'settled':'empty'};
  if(context.planning==='protected')return {kind:'protected'};
  if(context.planning==='unverified')return {kind:'unverified'};
  if(taskClockNeedsReview(first)||context.clockNeedsReview?.(first))return {kind:'clock',id:first.id};
  if(context.lockedTaskIds.includes(first.task_id))return {kind:'locked',id:first.id};
  return {kind:'priority',id:first.id};
}
