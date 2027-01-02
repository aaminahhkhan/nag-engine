import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';
import type { HomeTaskItem } from '../home/taskOrdering';
import {taskMissingPlanDetails} from './agendaTaskFilter';
import { proposeLifeDay, type LifeItem, type LifeSlot } from './lifeDay';

import type { NamedStudyBlock } from './taskMove';

const MINUTE = 60_000;

export function nextLocalDayBoundary(now: Date, timeZone: string): number {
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
  studyBlocks: readonly NamedStudyBlock[] = [], notBefore?: string,
  explicitEnd?: string, restStartsAt?: string,
) {
  const start = now.getTime();
  // Round up so a suggestion never starts in an already elapsed minute.
  const rounded = Math.ceil(start / MINUTE) * MINUTE;
  const end = Math.min(nextLocalDayBoundary(now, timeZone),explicitEnd?Date.parse(explicitEnd):Infinity);
  const restStart = Math.max(rounded, restStartsAt?Math.ceil(Date.parse(restStartsAt)/MINUTE)*MINUTE:rounded);
  const rest = Number.isInteger(restMinutes) && restMinutes > 0
    ? Math.min(restMinutes, 120, Math.max(0, Math.floor((end - restStart) / MINUTE))) : 0;
  let limit = end;
  const items: LifeItem[] = [];
  const unknown: { id: string; title: string; scheduled: boolean; missingDuration:boolean; missingClock:boolean }[] = [];

  const today=profileDayKey(now,timeZone);
  for (const task of tasks) {
    if (task.status !== 'pending'||task.occurrence_date!==today) continue;
    const at = task.scheduled_at ? Date.parse(task.scheduled_at) : NaN;
    const scheduled = Boolean(task.scheduled_at || task.schedule_time);
    if (at >= end) continue;
    const duration = task.duration_min ?? 0;
    const missing=taskMissingPlanDetails(task);
    if (missing.duration || missing.clock) {
      unknown.push({ id: task.id, title: task.title, scheduled, missingDuration:missing.duration, missingClock:missing.clock });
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
    items.push({ id: block.id, title: block.title, domain: block.domain??'study', priority: 5, flexibility: 'fixed',
      startAt: block.starts_at, durationMinutes: (until - at) / MINUTE });
  }

  const iso = (ms: number) => new Date(ms).toISOString();
  const plan = proposeLifeDay(items, iso(start), iso(end), 10, {
    fitNotBefore: iso(Math.max(restStart + rest * MINUTE, notBefore ? Math.ceil(Date.parse(notBefore) / MINUTE) * MINUTE : rounded)),
    fitNotAfter: iso(limit),
  });
  const titles = new Map(items.map(item => [item.id, item.title]));
  const fixedSlots=new Map(plan.slots.filter(slot=>slot.fixed).map(slot=>[slot.id,slot]));
  return {
    slots: plan.slots.filter(slot=>!restStartsAt||!slot.fixed||Date.parse(slot.endAt)>restStart),
    unscheduled: plan.unscheduled.map(id => ({ id, title: titles.get(id)! })),
    overlaps: plan.conflictDetails.flatMap(detail => {
      if(detail.kind!=='overlap')return [];
      if(restStartsAt){
        const [a,b]=detail.ids.map(id=>fixedSlots.get(id));
        if(!a||!b||Math.max(restStart,Date.parse(a.startAt),Date.parse(b.startAt))>=Math.min(end,Date.parse(a.endAt),Date.parse(b.endAt)))return [];
      }
      return [{ids:detail.ids,titles:detail.ids.map(id=>titles.get(id)!)}];
    }),
    needsDetails: unknown,
    restMinutes: rest,
  };
}


// A suggestion is local, read-only data. Only eligible one-off Agenda tasks
// can enter the existing task save flow; routines and fixed events stay put.
export type AgendaPlanningWindow = { day:string; zone:string; start:string; end:string };

/** A chosen same-day free window. Reject stale, ambiguous, nonexistent and
 * offset-changing wall times rather than guessing which clock the user means. */
export function previewAgendaWindow(tasks:readonly HomeTaskItem[], now:Date, zone:string,
  window:AgendaPlanningWindow,restMinutes=0,studyBlocks:readonly NamedStudyBlock[]=[]):{error:string}|{plan:ReturnType<typeof previewAgendaDay>}{
  if(window.zone!==zone||window.day!==profileDayKey(now,zone)||!validReminderTime(window.start)||!validReminderTime(window.end))
    return {error:'Choose start and end times on today’s profile calendar.'} as const;
  const start=uniqueWallTimeDate(window.day,window.start,zone),end=uniqueWallTimeDate(window.day,window.end,zone);
  const minutes=(clock:string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3));
  if(!start||!end||start.getTime()<now.getTime()+MINUTE||end<=start||end.getTime()-start.getTime()!==(minutes(window.end)-minutes(window.start))*MINUTE)
    return {error:'Choose a future start and a later end, without a clock change.'} as const;
  return {plan:previewAgendaDay(tasks,now,zone,restMinutes,studyBlocks,start.toISOString(),end.toISOString(),start.toISOString())} as const;
}

export type AgendaSuggestion = {
  task: HomeTaskItem; startAt: string; endAt: string; day: string; time: string; timeZone: string;
};

function localMinute(at: number, zone: string) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23',
  });
  const parts = Object.fromEntries(f.formatToParts(at).map(p=>[p.type,p.value]));
  const day = parts.year+'-'+parts.month+'-'+parts.day;
  const time = parts.hour+':'+parts.minute;
  return { day, time, offset:Date.parse(day+'T'+time+':00Z')-at };
}

export function reviewAgendaSlot(
  slot: LifeSlot, tasks: readonly HomeTaskItem[], timeZone: string,
): AgendaSuggestion | null {
  const task=tasks.find(task=>task.id===slot.id);
  if (!task || slot.fixed || task.kind!=='one_off' || task.status!=='pending' ||
      task.schedule_time || task.scheduled_at || !Number.isInteger(task.duration_min) ||
      task.duration_min!<=0) return null;
  const at=Date.parse(slot.startAt), until=Date.parse(slot.endAt);
  if (!Number.isFinite(at) || at%MINUTE!==0 || until-at!==task.duration_min!*MINUTE) return null;
  const local=localMinute(at,timeZone);
  if (local.day!==task.occurrence_date || localMinute(until,timeZone).day!==local.day) return null;
  // Exact reviewed instant must round-trip through the existing wall-clock RPC.
  // Around a clock change, leave an ambiguous wall time for explicit manual scheduling.
  const margin=3*60*MINUTE;
  if (localMinute(at-margin,timeZone).offset!==localMinute(at+margin,timeZone).offset) return null;
  return {task:{...task},startAt:slot.startAt,endAt:slot.endAt,day:local.day,time:local.time,timeZone};
}

export function checkAgendaSuggestion(
  suggestion: AgendaSuggestion, tasks: readonly HomeTaskItem[], now: Date, timeZone: string,
  studyBlocks: readonly NamedStudyBlock[] = [],
): string | null {
  if (timeZone!==suggestion.timeZone || Date.parse(suggestion.startAt)<=now.getTime())
    return 'That suggested time has passed or the time zone changed. Close this review and reopen the plan.';
  const original=suggestion.task;
  const task=tasks.find(task=>task.id===original.id);
  if (!task || task.task_id!==original.task_id || task.title!==original.title ||
      task.duration_min!==original.duration_min || task.occurrence_date!==original.occurrence_date ||
      task.status!=='pending' || task.kind!=='one_off' || task.schedule_time || task.scheduled_at)
    return 'This task changed. Close this review and reopen the plan.';
  // Ignore unscheduled alternatives on this one-item save. Reuse the same
  // rest-of-day bounds and unknown-duration rules with the exact chosen start.
  const fixed = tasks.filter(other=>other.id!==task.id && (other.scheduled_at || other.schedule_time));
  const current=previewAgendaDay([task,...fixed],now,timeZone,0,studyBlocks,suggestion.startAt);
  if (!current.slots.some(slot=>slot.id===task.id && slot.startAt===suggestion.startAt && slot.endAt===suggestion.endAt))
    return 'That suggestion no longer fits around your plans. Close this review and pick another slot.';
  return null;
}
