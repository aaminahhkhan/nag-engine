import {sortTasksUrgentFirst,type HomeTaskItem} from '../home/taskOrdering';
import {profileDayKey} from '../clock/profileDay';
import {protectedTimelineOccurrences,type ProtectedKind,type ProtectedTime} from './protectedTime';
import {validProjectDate,nextDatedProject,projectDeadlineState,type ProjectCard} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import {validOneOffEditSource,type OneOffEditSource} from './reviewedOneOffEdit';

export type DailyReviewStage='morning'|'evening';
export type DailyReviewEnergy='low'|'steady'|'high'|'unspecified';
export type DailyReviewFocus={id:string;title:string;kind:'task'|'study';minutes:number|null;scheduledAt?:string|null};
export type DailyReviewCounts={done:number;pending:number;skipped:number;studyDoneMinutes:number;studyPendingMinutes:number};
export type DailyReviewSnapshot={counts:DailyReviewCounts;focus:DailyReviewFocus[];deadline:{title:string;day:string}|null};
export type DailyReviewEntry={day:string;stage:DailyReviewStage;energy:DailyReviewEnergy;note:string;focusTitle:string|null;counts:DailyReviewCounts;updatedAt:string;timeZone?:string};

export function dailyReviewIntent(message:string):DailyReviewStage|'history'|null {
  const s=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
  if(/^(morning (check-in|check in|review)|start my day|plan my morning)$/.test(s))return 'morning';
  if(/^(evening (check-in|check in|review)|wrap up (today|my day)|review my day|end my day)$/.test(s))return 'evening';
  if(/^(my check-in history|show (my )?(daily review|check-in) history|daily review history)$/.test(s))return 'history';
  return null;
}
export function dailyReviewSnapshot(tasks:readonly HomeTaskItem[],projects:readonly ProjectCard[],day:string,now:Date):DailyReviewSnapshot{
  const today=tasks.filter(task=>task.occurrence_date===day);
  const pending=sortTasksUrgentFirst(today.filter(task=>task.status==='pending'),now);
  const focus:DailyReviewFocus[]=pending.map(task=>({id:'task:'+task.id,title:task.title,kind:'task',minutes:task.duration_min??null,scheduledAt:task.scheduled_at}));
  let studyDoneMinutes=0,studyPendingMinutes=0;
  for(const card of projects){
    for(const session of card.studyPlan?.sessions??[]){
      if(session.complete && (session.completedOn??session.day)===day)studyDoneMinutes+=session.minutes;
      if(!card.archived && !card.completed && !session.complete && session.day===day){
        studyPendingMinutes+=session.minutes;
        focus.push({id:'study:'+card.id+':'+session.id,title:card.title+' · '+session.topic,kind:'study',minutes:session.minutes});
      }
    }
  }
  const deadline=nextDatedProject([...projects],day);
  return {counts:{done:today.filter(t=>t.status==='done').length,pending:pending.length,skipped:today.filter(t=>t.status==='skipped').length,studyDoneMinutes,studyPendingMinutes},focus,deadline:deadline?{title:deadline.title,day:deadline.dueDate}:null};
}

/** One nearby, actually saved exam. Calendar days are not elapsed hours.
 * No guessed workload, readiness, exam time or free study time. */
export type DailyExamCue={id:string;title:string;day:string;days:number;beforeExam:number};
export function dailyExamCue(cards:readonly ProjectCard[],day:string):DailyExamCue|null{
 if(!validProjectDate(day))return null;
 const ids=new Map<string,number>();for(const card of cards)ids.set(card.id,(ids.get(card.id)??0)+1);
 const candidates:DailyExamCue[]=[];
 for(const card of cards){
  if(card.archived||card.kind!=='exam'||!card.id||ids.get(card.id)!==1||!card.title.trim())continue;
  const deadline=projectDeadlineState(card,day);
  if(deadline.kind!=='upcoming'||deadline.days>3)continue;
  const sessions=card.studyPlan?.sessions??[];
  const sessionIds=new Map<string,number>();for(const s of sessions)sessionIds.set(s.id,(sessionIds.get(s.id)??0)+1);
  const beforeExam=sessions.filter(s=>s.id&&sessionIds.get(s.id)===1&&s.complete===false&&validProjectDate(s.day)&&s.day>=day&&s.day<card.dueDate&&Number.isSafeInteger(s.minutes)&&s.minutes>0).length;
  candidates.push({id:card.id,title:card.title,day:card.dueDate,days:deadline.days,beforeExam});
 }
 return candidates.sort((a,b)=>a.day.localeCompare(b.day)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id))[0]??null;
}

/** Only real current unfinished one-offs are offered. A carry-over is
 * a review of one exact occurrence, not a copy, completion or automatic move. */
const carryId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function dailyCarryoverTasks(tasks:readonly HomeTaskItem[],day:string,now:Date):HomeTaskItem[]{
 if(!validProjectDate(day))return [];
 const counts=new Map<string,number>();for(const t of tasks)counts.set(t.id,(counts.get(t.id)??0)+1);
 return sortTasksUrgentFirst(tasks.filter(t=>t.kind==='one_off'&&t.status==='pending'&&t.occurrence_date===day&&carryId.test(t.id)&&carryId.test(t.task_id)&&counts.get(t.id)===1),now);
}
const minuteClock=(v?:string|null)=>v==null?null:/^\d{2}:\d{2}(:00(?:\.0+)?)?$/.test(v)?v.slice(0,5):v;
const instantEqual=(a?:string|null,b?:string|null)=>a==null?b==null:b!=null&&Number.isFinite(Date.parse(a))&&Date.parse(a)===Date.parse(b);
export function sameDailyCarryoverTask(a:HomeTaskItem,b:HomeTaskItem):boolean{
 return a.id===b.id&&a.task_id===b.task_id&&a.kind===b.kind&&a.status===b.status&&a.occurrence_date===b.occurrence_date&&a.title===b.title&&a.effort===b.effort&&a.important===b.important&&(a.duration_min??null)===(b.duration_min??null)&&minuteClock(a.schedule_time)===minuteClock(b.schedule_time)&&instantEqual(a.scheduled_at,b.scheduled_at)&&!!a.clock_override===!!b.clock_override;
}
export function matchesDailyCarryoverSource(task:HomeTaskItem,source:OneOffEditSource,day:string):boolean{
 return validOneOffEditSource(source,day)&&dailyCarryoverTasks([task],day,new Date(0)).length===1&&source.id===task.id&&source.task_id===task.task_id&&source.day===day&&source.title===task.title&&source.effort===task.effort&&source.important===task.important&&source.minutes===(task.duration_min??null)&&minuteClock(source.clock)===minuteClock(task.schedule_time)&&instantEqual(source.at,task.scheduled_at)&&source.override===!!task.clock_override;
}

/** Read-only planning context, never another completion or saved check-in field.
 * Count the actual intervals intersecting this profile day, including a carryover. */
export function dailyReviewProtectedSummary(entries:readonly ProtectedTime[],day:string,zone:string){
  const counts:Partial<Record<ProtectedKind,number>>={};
  if(!validProjectDate(day))return {total:0,counts};
  let total=0;
  for(const row of protectedTimelineOccurrences(entries,day,zone)){
    const first=profileDayKey(new Date(row.startsAt),zone);
    const last=profileDayKey(new Date(Date.parse(row.endsAt)-1),zone);
    if(!first||!last||first>day||last<day)continue;
    counts[row.entry.kind]=(counts[row.entry.kind]??0)+1;
    total++;
  }
  return {total,counts};
}

const energyChoices:DailyReviewEnergy[]=['low','steady','high','unspecified'];
function validEntry(value:unknown):value is DailyReviewEntry{
  if(!value||typeof value!=='object')return false;
  const e=value as DailyReviewEntry;
  return typeof e.day==='string'&&validProjectDate(e.day)&&(e.stage==='morning'||e.stage==='evening')&&energyChoices.includes(e.energy)&&
    typeof e.note==='string'&&e.note.length<=280&&(e.focusTitle===null||(typeof e.focusTitle==='string'&&e.focusTitle.length<=320))&&
    typeof e.updatedAt==='string'&&Number.isFinite(Date.parse(e.updatedAt))&&(e.timeZone===undefined||typeof e.timeZone==='string'&&validLifeQuestTimezone(e.timeZone))&&!!e.counts&&
    (['done','pending','skipped','studyDoneMinutes','studyPendingMinutes'] as const).every(key=>Number.isSafeInteger(e.counts[key])&&e.counts[key]>=0);
}
export function readDailyReviews(raw:string|null):DailyReviewEntry[]{
  if(raw===null)return [];
  const entries:unknown=JSON.parse(raw);
  if(!Array.isArray(entries)||entries.length>730||!entries.every(validEntry)||new Set(entries.map(e=>e.day+'/'+e.stage)).size!==entries.length)throw new Error('Saved daily reviews are unreadable.');
  return entries;
}
/** Recover only independently verified snapshots. Do not infer the right
 * half of a duplicate identity, repair malformed JSON or silently reset an
 * entirely unreadable journal. The caller must keep the entire exact raw
 * original before any explicit replacement. */
export type DailyReviewRecoveryReview={raw:string;entries:DailyReviewEntry[];total:number;rejected:{index:number;reason:'invalid'|'duplicate'}[]};
export type DailyReviewDocument={kind:'valid';entries:DailyReviewEntry[]}|{kind:'recoverable';review:DailyReviewRecoveryReview}|{kind:'unreadable'};
export function inspectDailyReviewDocument(raw:string|null):DailyReviewDocument{
 try{return {kind:'valid',entries:readDailyReviews(raw)};}catch{/* inspect only a failed read */}
 if(raw===null||raw.length>1024*1024)return {kind:'unreadable'};
 let parsed:unknown;try{parsed=JSON.parse(raw);}catch{return {kind:'unreadable'};}
 if(!Array.isArray(parsed)||!parsed.length||parsed.length>730)return {kind:'unreadable'};
 const identity=(value:unknown):string|null=>{
  if(!value||typeof value!=='object')return null;
  const e=value as Partial<DailyReviewEntry>;
  return typeof e.day==='string'&&validProjectDate(e.day)&&(e.stage==='morning'||e.stage==='evening')?e.day+'/'+e.stage:null;
 };
 const counts=new Map<string,number>();for(const value of parsed){const id=identity(value);if(id)counts.set(id,(counts.get(id)??0)+1);}
 const entries:DailyReviewEntry[]=[],rejected:DailyReviewRecoveryReview['rejected']=[];
 parsed.forEach((value,index)=>{const id=identity(value);if(id&&(counts.get(id)??0)>1)rejected.push({index,reason:'duplicate'});
  else if(!validEntry(value))rejected.push({index,reason:'invalid'});else entries.push(value);});
 if(!entries.length||!rejected.length)return {kind:'unreadable'};
 return {kind:'recoverable',review:{raw,entries,total:parsed.length,rejected}};
}
export type DailyReviewHistoryFilter='all'|DailyReviewStage;
/** Read-only exact saved date/stage lookup. Never project an old snapshot into
 * a different profile calendar or change its original stored bytes. */
export function dailyReviewHistory(entries:readonly DailyReviewEntry[],stage:DailyReviewHistoryFilter,date:string):DailyReviewEntry[]{
  if(date&&!validProjectDate(date))return [];
  return entries.filter(e=>(stage==='all'||e.stage===stage)&&(!date||e.day===date))
    .sort((a,b)=>b.day.localeCompare(a.day)||(a.stage===b.stage?0:a.stage==='evening'?-1:1));
}
export function saveDailyReview(entries:readonly DailyReviewEntry[],entry:DailyReviewEntry,allowCalendarReplacement=false):DailyReviewEntry[]{
  if(!validEntry(entry))throw new Error('Check the daily review.');
  const existing=entries.find(e=>e.day===entry.day&&e.stage===entry.stage);
  // Legacy snapshots have no reliable original zone. Preserve them until the
  // owner explicitly reviews replacement; never silently guess a prior zone.
  if(existing&&existing.timeZone!==entry.timeZone&&(!entry.timeZone||!allowCalendarReplacement))throw new Error('Review replacement of the saved calendar snapshot before saving.');

  const next=[...entries.filter(e=>e.day!==entry.day||e.stage!==entry.stage),entry].sort((a,b)=>b.day.localeCompare(a.day)||(a.stage==='evening'?-1:1));
  if(next.length>730)throw new Error('Remove an older review before saving a new one.');
  return next;
}
