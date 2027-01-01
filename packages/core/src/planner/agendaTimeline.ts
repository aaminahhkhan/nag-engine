import {taskClockNeedsReview,type HomeTaskItem} from '../home/taskOrdering';
import {formatProjectDate,savedProjectCheckIns,validProjectDate,type ProjectCard} from './projects';
import {savedRoadmapDates,type SavedRoadmapDate} from './learningTargetReview';
import {prayerVisibleOnDay,type PrayerOccurrenceItem} from '../prayers/prayerSchedule';
import {profileDayKey} from '../clock/profileDay';
import {privateReminderBlock} from './privateReminderPlanning';
import type {NamedStudyBlock} from './taskMove';
import {protectedLabels,protectedTimelineOccurrences,protectedClockForDate,type ProtectedTime,type ProtectedKind} from './protectedTime';
import { studySessionClock, studyClockNeedsReview,type StudySessionRef } from './studyWeek';

export type TimelineEntry = {
  key: string;
  source: 'task' | 'study' | 'prayer' | 'deadline' | 'check-in' | 'roadmap' | 'personal' | 'private-reminder';
  title: string;
  detail: string;
  day: string;
  time: string | null;
  endTime?: string | null;
  clockNeedsReview?:boolean;
  duration?: number | null;
  status: 'pending' | 'done' | 'skipped' | 'info';
  taskId?: string;
  prayerId?:string;
  studyRef?: StudySessionRef;
  /** Optional read-only card record; never an Agenda-linked check target. */
  cardOnlyStudy?: true;
  cardId?: string;
  roadmap?:SavedRoadmapDate;
  protectedId?:string;
  protectedKind?:ProtectedKind;
};

/** Presentation-only filter over the same dated, sorted canonical projection.
 * Counts are for the currently loaded date scope, not future/hidden records. */
export const timelineSources = ['task','study','deadline','check-in','roadmap','personal','prayer','private-reminder'] as const;
export type TimelineSourceFilter = 'all' | TimelineEntry['source'];
export function filterAgendaTimeline(rows:readonly TimelineEntry[],source:TimelineSourceFilter) {
  const counts:Record<TimelineSourceFilter,number>={all:rows.length,task:0,study:0,deadline:0,'check-in':0,roadmap:0,personal:0,prayer:0,'private-reminder':0};
  const visible:TimelineEntry[]=[];
  for(const row of rows){
    counts[row.source]++;
    if(source==='all'||source===row.source)visible.push(row);
  }
  return {counts,visible};
}

const clock = (value: string | null | undefined): string | null =>
  value && /^([01]\d|2[0-3]):[0-5]\d(?:$|:)/.test(value) ? value.slice(0, 5) : null;

/** A bounded occurrence is at most 24 elapsed hours. Only cross-date
 * intervals need boundary searches; never schedule a synthetic midnight.
 * A skipped midnight may yield a real first clock such as 01:00. */
function protectedDateSlices(start:number,end:number,zone:string){
  const result:{day:string;start:number;end:number;endOfDate:boolean}[]=[];
  let cursor=start;
  while(Number.isFinite(cursor)&&cursor<end){
    const day=profileDayKey(new Date(cursor),zone);
    if(!day)break;
    let boundary=end;
    if(profileDayKey(new Date(end-1),zone)!==day){
      let low=cursor,high=end-1;
      // Work on actual instants, including 23/25-hour local days.
      while(high-low>1){
        const mid=low+Math.floor((high-low)/2);
        if(profileDayKey(new Date(mid),zone)===day)low=mid;else high=mid;
      }
      boundary=high;
    }
    result.push({day,start:cursor,end:boundary,endOfDate:profileDayKey(new Date(boundary),zone)!==day});
    cursor=boundary;
  }
  return result;
}

/** Resolve only the exact unlinked saved study block; no topic guessing, no
 * duplicate or inactive card, and no automatic linking. Callers must verify
 * the owner/bytes/calendar separately before opening the source. */
export function cardOnlyStudySource(cards:readonly ProjectCard[],ref:StudySessionRef,day:string) {
  if(!validProjectDate(day)||!ref.cardId||!ref.sessionId)return null;
  const matches=cards.filter(card=>card.id===ref.cardId);
  if(matches.length!==1||matches[0].archived||matches[0].completed)return null;
  const card=matches[0],sessions=(card.studyPlan?.sessions??[]).filter(s=>s.id===ref.sessionId);
  if(sessions.length!==1||sessions[0].day!==day||sessions[0].onAgenda===true)return null;
  return {card,session:sessions[0]};
}

export function roadmapTimelineEntry(target:SavedRoadmapDate):TimelineEntry{
 return {key:JSON.stringify(['roadmap',target.cardId,target.stepId]),source:'roadmap',title:target.stepTitle,
  detail:'Roadmap target · '+target.cardTitle+(target.cardDueDate?' · Project deadline '+formatProjectDate(target.cardDueDate):'')+' · '+target.stepKind+' · '+(target.waiting?'Waiting for prerequisites':'Ready')+
   (target.minutes===null?' · No estimate':' · Estimate '+target.minutes+' min')+' · '+target.label+' · No time reserved',
  day:target.day,time:null,status:'info',cardId:target.cardId,roadmap:target};
}
export function currentRoadmapTimelineEntry(cards:readonly ProjectCard[],entry:TimelineEntry,today:string):boolean{
 if(entry.source!=='roadmap'||!entry.roadmap||entry.day<today)return false;
 const rows=savedRoadmapDates(cards,today,entry.day);
 return !!rows&&rows.some(row=>JSON.stringify(roadmapTimelineEntry(row))===JSON.stringify(entry));
}

/** Read-only projection of existing account data. It never schedules or completes anything. */
export function agendaTimeline(
  tasks: readonly HomeTaskItem[],
  cards: readonly ProjectCard[],
  prayers: readonly PrayerOccurrenceItem[],
  today: string,
  timeZone: string,
  protectedTimes:readonly ProtectedTime[]=[],
  privateReminders:readonly NamedStudyBlock[]=[],
  includeCardOnlyStudy=false,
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
  const cardCounts=new Map<string,number>();
  if(includeCardOnlyStudy)for(const card of cards)cardCounts.set(card.id,(cardCounts.get(card.id)??0)+1);
  for (const card of cards) {
    if (card.archived || card.completed) continue;
    if (card.dueDate && card.dueDate >= today) rows.set('deadline:'+card.id, {
      key:'deadline:'+card.id, source:'deadline', title:card.title,
      detail:card.kind==='exam' ? 'Exam deadline' : 'Project deadline',
      day:card.dueDate, time:null, status:'pending',cardId:card.id,
    });
    const sessions=card.studyPlan?.sessions??[],sessionCounts=new Map<string,number>();
    if(includeCardOnlyStudy)for(const session of sessions)sessionCounts.set(session.id,(sessionCounts.get(session.id)??0)+1);
    for (const session of sessions) {
      const cardOnly=session.onAgenda!==true;
      if (session.day < today || (cardOnly&&!includeCardOnlyStudy)) continue;
      // Existing stored links are unchanged. Optional card-only rows cannot
      // point to an ambiguous saved card/session or an invalid date.
      if(cardOnly&&(!validProjectDate(session.day)||!card.id||!session.id||cardCounts.get(card.id)!==1||sessionCounts.get(session.id)!==1))continue;
      const key=JSON.stringify(['study',card.id,session.id]);
      const clockNeedsReview=studyClockNeedsReview(session,timeZone);
      rows.set(key,{
        key, source:'study', title:session.topic || card.title, detail:'Study · '+card.title+(clockNeedsReview?' · Time needs review; no alarm':''),
        day:session.day, time:clockNeedsReview?null:clock(studySessionClock(session)),clockNeedsReview, duration:session.minutes,
        status:session.complete ? 'done' : 'pending',studyRef:{cardId:card.id,sessionId:session.id},
        ...(cardOnly?{cardOnlyStudy:true as const}:{}),
      });
    }
  }
  if(validProjectDate(today)){
    const end=new Date(Date.parse(today+'T00:00:00Z')+365*86400000).toISOString().slice(0,10);
    const targets=savedRoadmapDates(cards,today,today,end);
    for(const target of targets??[]){const entry=roadmapTimelineEntry(target);rows.set(entry.key,entry);}
    const checkIns=savedProjectCheckIns(cards,today,end),nameKey=(title:string)=>title.trim().replace(/\s+/g,' ').toLocaleLowerCase();
    for(const card of checkIns){
      const same=checkIns.filter(row=>row.checkInOn===card.checkInOn&&row.kind===card.kind&&nameKey(row.title)===nameKey(card.title));
      const suffix=same.length>1?' · card '+(same.findIndex(row=>row.id===card.id)+1):'';
      rows.set('check-in:'+card.id,{
      key:'check-in:'+card.id,source:'check-in',title:card.title,
      detail:'X check-in · '+(card.kind==='exam'?'Exam':'Project')+' · Optional follow-up'+suffix,
      day:card.checkInOn!,time:null,status:'info',cardId:card.id,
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
  // Project every touched *profile* date of one saved interval. A future
  // overnight window used to appear only on its start date, even when the
  // scheduler correctly blocked the following morning. These are display
  // slices, not new protected occurrences or reminder identities.
  for(const {entry,date,startsAt,endsAt,earlyEnd} of protectedTimelineOccurrences(protectedTimes,today,timeZone)){
    const start=Date.parse(startsAt),end=Date.parse(endsAt);
    const localStart=profileDayKey(startsAt,timeZone)??date;
    const baseKey='personal:'+entry.id+':'+date;
    const originalZone=entry.prayerWindow?.zone??entry.examZone;
    const detail='Protected · '+protectedLabels[entry.kind]+(protectedClockForDate(entry,date)!==entry.time?' · time changed for this date':'')+(earlyEnd?' · ended early (this date only)':'')+(originalZone&&originalZone!==timeZone?' · original '+originalZone:'');
    for(const slice of protectedDateSlices(start,end,timeZone)){
      if(slice.day<today)continue;
      const continuation=slice.start>start;
      const key=continuation?baseKey+':on:'+slice.day:baseKey;
      rows.set(key,{key,source:'personal',title:entry.title,detail:detail+
        (continuation?' · continues from '+localStart:'')+
        (slice.end<end?' · continues next date':slice.endOfDate?' · ends at midnight':''),
        day:slice.day,time:at(new Date(slice.start).toISOString()),endTime:slice.endOfDate?'24:00':at(new Date(slice.end).toISOString()),
        duration:Math.floor((slice.end-slice.start)/60000),status:'pending',protectedId:entry.id,protectedKind:entry.kind});
    }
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

/** Validate the exact rendered card-only row against the current saved source.
 * Never authorize a different title, duration, status or clock under an old ID. */
export function currentCardOnlyStudyEntry(cards:readonly ProjectCard[],entry:TimelineEntry,today:string,zone:string):boolean{
  if(entry.source!=='study'||entry.cardOnlyStudy!==true||!entry.studyRef||entry.day<today)return false;
  const source=cardOnlyStudySource(cards,entry.studyRef,entry.day);
  if(!source)return false;
  const next=agendaTimeline([], [source.card], [],today,zone,[],[],true).find(row=>row.key===entry.key);
  return !!next&&JSON.stringify(next)===JSON.stringify(entry);
}
