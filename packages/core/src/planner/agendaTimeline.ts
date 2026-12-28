import {taskClockNeedsReview,type HomeTaskItem} from '../home/taskOrdering';
import type { ProjectCard } from './projects';
import {prayerVisibleOnDay,type PrayerOccurrenceItem} from '../prayers/prayerSchedule';
import {profileDayKey} from '../clock/profileDay';
import {privateReminderBlock} from './privateReminderPlanning';
import type {NamedStudyBlock} from './taskMove';
import {protectedLabels,protectedTimelineOccurrences,protectedClockForDate,type ProtectedTime} from './protectedTime';
import { studySessionClock, studyClockNeedsReview,type StudySessionRef } from './studyWeek';

export type TimelineEntry = {
  key: string;
  source: 'task' | 'study' | 'prayer' | 'deadline' | 'personal' | 'private-reminder';
  title: string;
  detail: string;
  day: string;
  time: string | null;
  endTime?: string | null;
  clockNeedsReview?:boolean;
  duration?: number | null;
  status: 'pending' | 'done' | 'skipped';
  taskId?: string;
  prayerId?:string;
  studyRef?: StudySessionRef;
  cardId?: string;
  protectedId?:string;
};

/** Presentation-only filter over the same dated, sorted canonical projection.
 * Counts are for the currently loaded date scope, not future/hidden records. */
export const timelineSources = ['task','study','deadline','personal','prayer','private-reminder'] as const;
export type TimelineSourceFilter = 'all' | TimelineEntry['source'];
export function filterAgendaTimeline(rows:readonly TimelineEntry[],source:TimelineSourceFilter) {
  const counts:Record<TimelineSourceFilter,number>={all:rows.length,task:0,study:0,deadline:0,personal:0,prayer:0,'private-reminder':0};
  const visible:TimelineEntry[]=[];
  for(const row of rows){
    counts[row.source]++;
    if(source==='all'||source===row.source)visible.push(row);
  }
  return {counts,visible};
}

const clock = (value: string | null | undefined): string | null =>
  value && /^([01]\d|2[0-3]):[0-5]\d(?:$|:)/.test(value) ? value.slice(0, 5) : null;

/** Read-only projection of existing account data. It never schedules or completes anything. */
export function agendaTimeline(
  tasks: readonly HomeTaskItem[],
  cards: readonly ProjectCard[],
  prayers: readonly PrayerOccurrenceItem[],
  today: string,
  timeZone: string,
  protectedTimes:readonly ProtectedTime[]=[],
  privateReminders:readonly NamedStudyBlock[]=[],
): TimelineEntry[] {
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const at = (iso?: string | null) => {
    const ms = iso ? Date.parse(iso) : NaN;
    return Number.isFinite(ms) ? format.format(ms) : null;
  };
  const rows = new Map<string, TimelineEntry>();
  for (const task of tasks) {
    if (task.occurrence_date < today) continue;
    const clockNeedsReview=taskClockNeedsReview(task);
    rows.set('task:'+task.id, {
      key:'task:'+task.id, source:'task', title:task.title,
      detail:(task.kind==='routine' ? 'Routine' : 'Task')+(clockNeedsReview?' · Time needs review; no alarm':''),
      day:task.occurrence_date, time:clockNeedsReview?null:at(task.scheduled_at) ?? clock(task.schedule_time),clockNeedsReview,
      duration:task.duration_min, status:task.status, taskId:task.id,
    });
  }
  for (const card of cards) {
    if (card.archived || card.completed) continue;
    if (card.dueDate && card.dueDate >= today) rows.set('deadline:'+card.id, {
      key:'deadline:'+card.id, source:'deadline', title:card.title,
      detail:card.kind==='exam' ? 'Exam deadline' : 'Project deadline',
      day:card.dueDate, time:null, status:'pending',cardId:card.id,
    });
    for (const session of card.studyPlan?.sessions ?? []) {
      if (!session.onAgenda || session.day < today) continue;
      const key=JSON.stringify(['study',card.id,session.id]);
      const clockNeedsReview=studyClockNeedsReview(session,timeZone);
      rows.set(key,{
        key, source:'study', title:session.topic || card.title, detail:'Study · '+card.title+(clockNeedsReview?' · Time needs review; no alarm':''),
        day:session.day, time:clockNeedsReview?null:clock(studySessionClock(session)),clockNeedsReview, duration:session.minutes,
        status:session.complete ? 'done' : 'pending',studyRef:{cardId:card.id,sessionId:session.id},
      });
    }
  }
  for (const prayer of prayers) {
    const previous=prayer.occurrence_date<today;
    if(previous&&!prayerVisibleOnDay(prayer,today,timeZone))continue;
    rows.set('prayer:'+prayer.id,{
      key:'prayer:'+prayer.id, source:'prayer', title:previous?'Last night’s Isha':prayer.prayer[0].toUpperCase()+prayer.prayer.slice(1),
      detail:previous?'Previous prayer day · '+prayer.occurrence_date:'Prayer window', day:previous?today:prayer.occurrence_date,
      time:previous?'00:00':at(prayer.window_start), endTime:at(prayer.window_end), status:prayer.status,prayerId:prayer.id,
    });
  }
  for(const {entry,date,startsAt,endsAt,earlyEnd} of protectedTimelineOccurrences(protectedTimes,today,timeZone)){
    const localStart=profileDayKey(startsAt,timeZone)??date;
    const day=localStart<today?today:localStart;
    const endDay=profileDayKey(endsAt,timeZone);
    rows.set('personal:'+entry.id+':'+date,{key:'personal:'+entry.id+':'+date,source:'personal',title:entry.title,
      detail:'Protected · '+protectedLabels[entry.kind]+(protectedClockForDate(entry,date)!==entry.time?' · time changed for this date':'')+(earlyEnd?' · ended early (this date only)':'')+(localStart<today?' (continues today)':'')+((entry.prayerWindow?.zone??entry.examZone)&&((entry.prayerWindow?.zone??entry.examZone)!==timeZone)?' · original '+(entry.prayerWindow?.zone??entry.examZone):'')+(endDay!==day?' · ends '+endDay:''),
      day,time:localStart<today?'00:00':at(startsAt),endTime:at(endsAt),duration:earlyEnd?Math.floor(earlyEnd.elapsedMs/60000):entry.minutes,
      status:'pending',protectedId:entry.id});
  }
  for(const point of privateReminders){
    if(!privateReminderBlock(point))continue;
    const day=profileDayKey(point.starts_at,timeZone),time=at(point.starts_at);
    if(!day||day<today||!time)continue;
    // This is a fixed calendar point, not a task or a claim of adherence.
    rows.set(point.id,{key:point.id,source:'private-reminder',title:point.title,
      detail:'Fixed reminder · schedule only',day,time,status:'pending'});
  }
  return [...rows.values()].sort((a,b)=>a.day.localeCompare(b.day)
    || (a.time ?? '99:99').localeCompare(b.time ?? '99:99')
    || a.key.localeCompare(b.key));
}
