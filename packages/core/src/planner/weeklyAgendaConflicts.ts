import {inspectAgendaConflicts,type AgendaConflictReview} from './agendaConflicts';
import type {AgendaPlanSnapshot} from './agendaBatchSchedule';
import type {NamedStudyBlock} from './taskMove';
import type {ProjectCard} from './projects';
import {validProjectDate} from './projects';
import {studySlotDay} from './studySlots';
import {profileDayKey} from '../clock/profileDay';

/** A read-only intent, not a request to rearrange a schedule. "This week"
 * means today and the next six profile dates, matching the existing planner. */
export function weeklyOverlapIntent(message:string):boolean{
 const text=message.trim().toLowerCase().replace(/’/g,"'").replace(/[.?!]+$/,'').replace(/\s+/g,' ');
 return /^(?:please )?(?:(?:check|show(?: me)?|review|list) (?:my |the )?(?:schedule conflicts|time overlaps|schedule overlaps|overlapping commitments|clashes)|do i have (?:any )?(?:schedule conflicts|time overlaps|overlapping commitments|clashes)|where (?:are my|do my commitments) (?:clash|overlap|clashes)) (?:this week|(?:in |for )?the next (?:7|seven) days)$/.test(text);
}
export type WeeklyConflictDay={day:string;review:AgendaConflictReview}|{day:string;error:string};
export type WeeklyAgendaConflictReview={
 owner:string;today:string;zone:string;checkedAt:string;days:WeeklyConflictDay[];
 conflictDays:number;uncertainDays:number;
};
/** Project one exact, ordered, same-owner atomic seven-day snapshot.
 * Each day uses the existing conservative overlap detector, including
 * overnight intersections clipped to that day. Counts are dates, never
 * summed pairs (a crossing-midnight pair may legitimately occur twice). */
export function inspectWeeklyAgendaConflicts(snapshots:readonly AgendaPlanSnapshot[],now:Date,blocks:readonly NamedStudyBlock[],cards:readonly ProjectCard[]=[]):WeeklyAgendaConflictReview|{error:string}{
 const first=snapshots[0];
 if(!first||snapshots.length!==7||!first.owner_id||!validProjectDate(first.today)||!first.zone||!Number.isFinite(now.getTime())||!Number.isFinite(Date.parse(first.at))||profileDayKey(now,first.zone)!==first.today||profileDayKey(new Date(first.at),first.zone)!==first.today||
   snapshots.some((s,i)=>s.owner_id!==first.owner_id||s.today!==first.today||s.zone!==first.zone||s.at!==first.at||s.day!==studySlotDay(first.today,i)))
  return {error:'Couldn’t verify all seven dates on your current profile calendar.'};
 const running=cards.some(c=>c.focusSession?.endAtMs!==null&&(c.focusSession?.endAtMs??0)>now.getTime());
 const days:WeeklyConflictDay[]=snapshots.map((snapshot,i)=>{
  if(i===0&&running)return {day:snapshot.day,error:'A focus timer is running. Pause or finish it before checking today.'};
  const result=inspectAgendaConflicts(snapshot,now,blocks);
  return 'error'in result?{day:snapshot.day,error:result.error}:{day:snapshot.day,review:result};
 });
 return {owner:first.owner_id,today:first.today,zone:first.zone,checkedAt:first.at,days,
  conflictDays:days.filter(d=>'review'in d&&d.review.pairCount>0).length,
  uncertainDays:days.filter(d=>'error'in d||d.review.needsDetails.length>0).length};
}
