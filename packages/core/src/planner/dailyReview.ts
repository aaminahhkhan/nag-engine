import {sortTasksUrgentFirst,type HomeTaskItem} from '../home/taskOrdering';
import {profileDayKey} from '../clock/profileDay';
import {protectedTimelineOccurrences,type ProtectedKind,type ProtectedTime} from './protectedTime';
import {validProjectDate,nextDatedProject,type ProjectCard} from './projects';
import {validLifeQuestTimezone} from './onboarding';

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
      if(!card.completed && !session.complete && session.day===day){
        studyPendingMinutes+=session.minutes;
        focus.push({id:'study:'+card.id+':'+session.id,title:card.title+' · '+session.topic,kind:'study',minutes:session.minutes});
      }
    }
  }
  const deadline=nextDatedProject([...projects],day);
  return {counts:{done:today.filter(t=>t.status==='done').length,pending:pending.length,skipped:today.filter(t=>t.status==='skipped').length,studyDoneMinutes,studyPendingMinutes},focus,deadline:deadline?{title:deadline.title,day:deadline.dueDate}:null};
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
