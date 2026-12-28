import linesData from '../content/lines.sus.json';
import { interpolateText, isQuietHours, voicePoolSuffix } from '../rules/engine';
import { getTaskReminderTimes } from './taskTiming';
import { TaskContext, UserState } from '../rules/types';
import {parseTaskReminderTarget,type TaskReminderTarget} from './plannerReminderTarget';

export interface ScheduledNotificationItem {
  id: string;
  taskId: string;
  beatNumber: 1 | 2 | 3;
  triggerTime: Date;
  title: string;
  body: string;
  data: Partial<TaskReminderTarget> & {
    taskId: string;
    occurrenceId?: string;
    beatNumber: number;
    ruleId: string;
  };
}

export interface SchedulerOptions {
  linePools?: Record<string, string[]>;
  randomFn?: () => number;
}

export function computeTaskNotificationSchedule(
  task: TaskContext & { archived_at?: string | null },
  state: UserState,
  now: Date,
  options?: SchedulerOptions
): ScheduledNotificationItem[] {
  // If nags are disabled or task is not active, nothing to schedule
  if (state.nags_enabled === false) return [];
  if (task.status === 'done' || task.status === 'skipped' || task.archived_at) {
    return [];
  }
  if (!task.scheduled_at) return [];

  const timing = getTaskReminderTimes(task.scheduled_at, task.duration_min);
  if (!timing) return [];

  const pools = options?.linePools || (linesData as any).pools || {};
  const randomFn = options?.randomFn || (() => 0); // default deterministic for stability

  let title = '';
  if (state.gender === 'male') title = 'Mr';
  else if (state.gender === 'female') title = 'Miss';

  const interpData = {
    task: task.title,
    title
  };

  const getLine = (poolKey: string, fallback: string): string => {
    const tone = voicePoolSuffix(state.intensity);
    const variant = tone && pools[`${poolKey}_${tone}`];
    const list = variant && variant.length ? variant : pools[poolKey];
    if (!list || list.length === 0) return interpolateText(fallback, interpData);
    const idx = Math.floor(randomFn() * list.length);
    return interpolateText(list[idx], interpData);
  };

  const notifications: ScheduledNotificationItem[] = [];
  const key = task.occurrence_id ? `occurrence:${task.occurrence_id}` : task.id;
  const identity = {taskId: task.id, ...(task.occurrence_id ? {occurrenceId: task.occurrence_id} : {})};

  const routeTarget=(beat:1|2,atMs:number)=>parseTaskReminderTarget({kind:'task-reminder',owner:state.user_id,taskId:task.id,occurrenceId:task.occurrence_id,day:task.occurrence_date,zone:state.timezone,startsAt:timing.startsAt,atMs,beat})??{};

  // Beat 1: Exactly at task scheduled time
  const beat1Time = new Date(timing.startsAt);
  if (beat1Time > now && !isQuietHours(beat1Time, state.quiet_hours, state.timezone)) {
    const text = getLine('B1_beat_1', 'Time to start {task}.');
    notifications.push({
      id: `task_${key}_beat1`,
      taskId: task.id,
      beatNumber: 1,
      triggerTime: beat1Time,
      title: 'LifeQuest',
      body: text,
      data: {
        ...identity,
        ...routeTarget(1,timing.startsAt),
        beatNumber: 1,
        ruleId: 'B1_task_due_at_time'
      }
    });
  }

  // With no estimate, send the start reminder only. Don't guess when work is finished.
  if (timing.checkInAt !== null) {
    const checkIn = new Date(timing.checkInAt);
    if (checkIn > now && !isQuietHours(checkIn, state.quiet_hours, state.timezone)) {
      notifications.push({
        id: `task_${key}_beat2`,
        taskId: task.id,
        beatNumber: 2,
        triggerTime: checkIn,
        title: 'LifeQuest',
        body: getLine('B1_beat_2', 'Still working on {task}, or is it done?'),
        data: { ...identity, ...routeTarget(2,timing.checkInAt), beatNumber: 2, ruleId: 'B1_task_due_unmarked' },
      });
    }
  }

  return notifications;
}

export function computeAllNotificationSchedules(
  tasks: Array<TaskContext & { archived_at?: string | null }>,
  state: UserState,
  now: Date,
  options?: SchedulerOptions
): ScheduledNotificationItem[] {
  const result: ScheduledNotificationItem[] = [];
  for (const task of tasks) {
    const items = computeTaskNotificationSchedule(task, state, now, options);
    result.push(...items);
  }
  return result;
}

/** Read-only explanation of the exact scheduler candidates. This never
 * asserts OS registration/delivery, invents an alarm, or changes the plan. */
export type TaskReminderReviewRow = {
  occurrenceId: string;
  title: string;
  day: string;
  beats: Array<{beat:1|2|3;at:Date;status:'planned'|'off'|'quiet'}>;
  needsClock: boolean;
};
export function reviewTaskReminderCandidates(tasks:readonly TaskContext[],state:UserState,now:Date):TaskReminderReviewRow[]{
  const rows:TaskReminderReviewRow[]=[];
  for(const task of tasks){
    if(task.status!=='pending'||!task.occurrence_id||!task.occurrence_date||!task.scheduled_time)continue;
    const raw=computeTaskNotificationSchedule(task,{...state,nags_enabled:true,quiet_hours:null},now);
    const permitted=new Set(computeTaskNotificationSchedule(task,state,now).map(item=>item.id));
    const needsClock=!task.scheduled_at||!Number.isFinite(new Date(task.scheduled_at).getTime());
    if(!raw.length&&!needsClock)continue;
    rows.push({occurrenceId:task.occurrence_id,title:task.title,day:task.occurrence_date,needsClock,
      beats:raw.map(item=>({beat:item.beatNumber,at:item.triggerTime,status:permitted.has(item.id)?'planned':state.nags_enabled===false?'off':'quiet'}))});
  }
  return rows.sort((a,b)=>a.day.localeCompare(b.day)||(a.beats[0]?.at.getTime()??Infinity)-(b.beats[0]?.at.getTime()??Infinity)||a.occurrenceId.localeCompare(b.occurrenceId));
}

export interface ExistingTaskNotification {
  id: string;
  triggerMs: number | null;
  title: string | null;
  body: string | null;
}

export function diffNotificationSchedules(
  existing: ExistingTaskNotification[],
  desiredItems: ScheduledNotificationItem[],
): { toSchedule: ScheduledNotificationItem[]; toCancel: string[] } {
  const desired = new Map(desiredItems.map(item => [item.id, item]));
  const current = new Map<string, ExistingTaskNotification>();
  const duplicates = new Set<string>();
  for (const item of existing) {
    if (current.has(item.id)) duplicates.add(item.id);
    current.set(item.id, item);
  }

  const toCancel: string[] = [];
  const toSchedule: ScheduledNotificationItem[] = [];
  for (const [id, item] of current) {
    const next = desired.get(id);
    if (!next || duplicates.has(id) || item.triggerMs !== next.triggerTime.getTime() ||
        item.title !== next.title || item.body !== next.body) {
      toCancel.push(id);
    } else {
      desired.delete(id);
    }
  }
  toSchedule.push(...desired.values());
  return { toSchedule, toCancel };
}
