import {validReportedStudyMinutes,validProgressNoteProvenance} from './projectProgress';
import {validProjectDate,type ProjectCard} from './projects';
import type {DailyReviewEntry,DailyReviewEnergy} from './dailyReview';
import {pastHistoryIntent,recentRecoveryIntent} from './previousDayRecovery';

export const progressWindows=[7,14,30] as const;
export type ProgressWindow=typeof progressWindows[number];
export const journalRanges=['week',...progressWindows] as const;
export type ProgressRange=typeof journalRanges[number];
export type ProgressPeriodIntent={kind:'journal';window:ProgressRange}|{kind:'clarify'};
/** The journal's periods count calendar dates including today. Never treat a
 * prior calendar week/month, an arbitrary count or a mutation as a range. */
export function progressPeriodIntent(message:string):ProgressPeriodIntent|null {
 const normalized=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 if(/^(?:(?:please )?(?:show|view|review) (?:me )?(?:my |the )?(?:saved )?(?:progress|accomplishments)|how much progress have i made|what did i accomplish)$/.test(normalized))return {kind:'clarify'};
 const match=/^(?:(?:please )?(?:show|open|view|review) (?:me )?(?:my |the )?(?:saved )?(?:progress(?: journal| history)?|accomplishments)|what did i (?:accomplish|achieve|finish|complete|do)|how much (?:work|progress) (?:did i (?:do|make)|have i made)) (?:in |over |for |during )?(?:the )?((?:last|past|previous) .+|this (?:calendar )?week)$/.exec(normalized);
 if(!match)return null;
 if(/^this (?:calendar )?week$/.test(match[1]))return {kind:'journal',window:'week'};
 // A named weekday is an uncertain single date, not a period.
 if(/^(?:last|past|previous) (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.test(match[1]))return null;
 const period=/^(?:last|past) (7|14|30|seven|fourteen|thirty) days$/.exec(match[1]);
 if(!period)return {kind:'clarify'};
 const words:Record<string,ProgressWindow>={seven:7,fourteen:14,thirty:30};
 return {kind:'journal',window:words[period[1]]??Number(period[1]) as ProgressWindow};
}
/** An ephemeral clarification, not a saved chat memory or a calendar write. */
export type HistoryChoiceKind='period'|'day'|'return';
/** A self-reported gap, never inferred from missing records. Full-string
 * matching avoids turning a task title or a future absence into a return. */
export function gentleReturnIntent(message:string):boolean {
 const text=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/[’]/g,"'").replace(/\s+/g,' ');
 return /^(?:help me start again|i (?:missed|was away for|haven't studied for|haven't done anything for|haven't opened the app for) (?:[3-9]|[1-9][0-9]|three|four|five|six|seven|eight|nine|ten|a few|several) days|i(?:'m| am) back after (?:[3-9]|[1-9][0-9]|three|four|five|six|seven|eight|nine|ten|a few|several) days)(?:,? (?:help me catch up|what should i do now))?$/.test(text);
}
export function returnChoiceRead(message:string):'today'|'study'|'recent'|null {
 const text=message.trim().toLowerCase().replace(/[.!?]+$/,'');
 return text==='review today'?'today':text==='review one missed study session'?'study':recentRecoveryIntent(text)?'recent':null;
}
export type HistoryChoice={kind:HistoryChoiceKind;owner:string;day:string;zone:string;openedAt:number};
export const HISTORY_CHOICE_MS=120_000;
export function historyChoiceCurrent(choice:HistoryChoice|null,owner:string,day:string,zone:string,at:number):choice is HistoryChoice{
 return !!choice&&!!owner&&!!zone&&validProjectDate(day)&&choice.owner===owner&&choice.day===day&&choice.zone===zone&&
  Number.isFinite(at)&&Number.isFinite(choice.openedAt)&&at>=choice.openedAt&&at-choice.openedAt<HISTORY_CHOICE_MS;
}
/** Only contextually requested, exact short replies become read commands.
 * A number alone, yes, a duration with other words, and unrelated sentences
 * are deliberately not interpreted as history. */
export function historyChoiceRead(choice:HistoryChoice,message:string):string|null{
 if(choice.kind==='return')return null;
 const normalized=message.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 if(choice.kind==='period'){
  if(/^this (?:calendar )?week(?: please)?$/.test(normalized))return 'Show my progress this week';
  const match=/^(?:(?:the )?(?:last|past) )?(7|14|30|seven|fourteen|thirty) days(?: please)?$/.exec(normalized);
  if(!match)return null;
  return 'Show my progress for the last '+match[1]+' days';
 }
 const messageWithoutPlease=normalized.replace(/ please$/,'');
 const candidate='What did I do '+messageWithoutPlease;
 const read=pastHistoryIntent(candidate,choice.day);
 return read&&read.kind!=='clarify'?candidate:null;
}
export type ProgressDay={day:string;closed:boolean;done:number;pending:number;skipped:number;taskXP:number;taskCoins:number};
export type ProgressHistory={owner:string;today:string;zone:string;window:ProgressWindow;days:ProgressDay[]};
export type LocalProgress={day:string;studyMinutes:number;focusTimerMinutes:number;reportedStudyMinutes:number;energy?:{value:Exclude<DailyReviewEnergy,'unspecified'>;stage:'morning'|'evening'}};
const nonnegative=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function progressHistoryDays(today:string,window:ProgressWindow):string[]{
 if(!validProjectDate(today)||!progressWindows.includes(window))return [];
 const at=Date.parse(today+'T00:00:00Z');
 return Array.from({length:window},(_,i)=>new Date(at-(window-1-i)*86400000).toISOString().slice(0,10));
}
/** The server contract remains the exact 7/14/30-day owner-scoped snapshot.
 * This calendar week is Monday through the current profile date, never future
 * dates. Derive it only from a verified seven-day source (even on Monday). */
export function progressSourceWindow(range:ProgressRange):ProgressWindow {
 return range==='week'?7:range;
}
export function progressRangeDays(today:string,range:ProgressRange):string[]{
 if(!validProjectDate(today)||!journalRanges.includes(range))return [];
 const days=progressHistoryDays(today,progressSourceWindow(range));
 if(range!=='week')return days;
 const weekday=new Date(today+'T00:00:00Z').getUTCDay()||7;
 return days.slice(-weekday);
}
export function parseProgressHistory(value:unknown,owner:string,today:string,zone:string,window:ProgressWindow):ProgressHistory|null {
 if(!value||typeof value!=='object'||!owner||!zone)return null;
 const v=value as Record<string,unknown>,days=progressHistoryDays(today,window);
 if(!days.length||v.owner_id!==owner||v.profile_day!==today||v.profile_timezone!==zone||v.window_days!==window||!Array.isArray(v.days)||v.days.length!==days.length)return null;
 const rows:ProgressDay[]=[];
 for(let i=0;i<days.length;i++){
  const r=v.days[i];if(!r||typeof r!=='object'||r.day!==days[i]||typeof r.closed!=='boolean'||
   ![r.done,r.pending,r.skipped,r.task_xp,r.task_coins].every(nonnegative))return null;
  if(r.done===0&&(r.task_xp!==0||r.task_coins!==0))return null;
  rows.push({day:r.day,closed:r.closed,done:r.done,pending:r.pending,skipped:r.skipped,taskXP:r.task_xp,taskCoins:r.task_coins});
 }
 return {owner,today,zone,window,days:rows};
}
export function summarizeProgress(days:readonly ProgressDay[]){
 return days.reduce((a,d)=>({done:a.done+d.done,pending:a.pending+d.pending,skipped:a.skipped+d.skipped,taskXP:a.taskXP+d.taskXP,taskCoins:a.taskCoins+d.taskCoins,
  daysWithEntries:a.daysWithEntries+Number(d.done+d.pending+d.skipped>0)}),{done:0,pending:0,skipped:0,taskXP:0,taskCoins:0,daysWithEntries:0});
}
/** Only saved device-local study, focus and user-authored energy snapshots.
 * Focus-timer minutes are independent and never added to study minutes. */
export function localProgressHistory(cards:readonly ProjectCard[],reviews:readonly DailyReviewEntry[],days:readonly string[]):LocalProgress[]{
 const result=days.map(day=>({day,studyMinutes:0,focusTimerMinutes:0,reportedStudyMinutes:0} as LocalProgress));
 const map=new Map(result.map(r=>[r.day,r]));
 const through=[...days].sort().at(-1);
 for(const card of cards){
  for(const s of card.studyPlan?.sessions??[])if(s.complete&&nonnegative(s.minutes)&&s.minutes>0){
   const row=map.get(s.completedOn??s.day);if(row)row.studyMinutes+=s.minutes;
  }
  for(const p of card.progress){
   const row=map.get(p.date);
   if(row&&p.focusLog&&nonnegative(p.focusLog.minutes))row.focusTimerMinutes+=p.focusLog.minutes;
   if(row&&through&&(p.recordedOn??p.date)<=through&&validReportedStudyMinutes(p.reportedStudyMinutes)&&validProgressNoteProvenance(p))row.reportedStudyMinutes+=p.reportedStudyMinutes;
  }
 }
 for(const e of reviews){
  if(e.energy==='unspecified')continue;
  const row=map.get(e.day);
  if(row&&(!row.energy||e.stage==='evening'))row.energy={value:e.energy,stage:e.stage};
 }
 return result;
}
