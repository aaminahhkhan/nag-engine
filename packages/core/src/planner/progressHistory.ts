import {validProjectDate,type ProjectCard} from './projects';
import type {DailyReviewEntry,DailyReviewEnergy} from './dailyReview';

export const progressWindows=[7,14,30] as const;
export type ProgressWindow=typeof progressWindows[number];
export type ProgressDay={day:string;closed:boolean;done:number;pending:number;skipped:number;taskXP:number;taskCoins:number};
export type ProgressHistory={owner:string;today:string;zone:string;window:ProgressWindow;days:ProgressDay[]};
export type LocalProgress={day:string;studyMinutes:number;focusTimerMinutes:number;energy?:{value:Exclude<DailyReviewEnergy,'unspecified'>;stage:'morning'|'evening'}};
const nonnegative=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
export function progressHistoryDays(today:string,window:ProgressWindow):string[]{
 if(!validProjectDate(today)||!progressWindows.includes(window))return [];
 const at=Date.parse(today+'T00:00:00Z');
 return Array.from({length:window},(_,i)=>new Date(at-(window-1-i)*86400000).toISOString().slice(0,10));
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
 const result=days.map(day=>({day,studyMinutes:0,focusTimerMinutes:0} as LocalProgress));
 const map=new Map(result.map(r=>[r.day,r]));
 for(const card of cards){
  for(const s of card.studyPlan?.sessions??[])if(s.complete&&nonnegative(s.minutes)&&s.minutes>0){
   const row=map.get(s.completedOn??s.day);if(row)row.studyMinutes+=s.minutes;
  }
  for(const p of card.progress)if(p.focusLog&&nonnegative(p.focusLog.minutes)){
   const row=map.get(p.date);if(row)row.focusTimerMinutes+=p.focusLog.minutes;
  }
 }
 for(const e of reviews){
  if(e.energy==='unspecified')continue;
  const row=map.get(e.day);
  if(row&&(!row.energy||e.stage==='evening'))row.energy={value:e.energy,stage:e.stage};
 }
 return result;
}
