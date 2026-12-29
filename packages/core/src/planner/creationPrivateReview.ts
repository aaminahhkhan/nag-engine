import {profileDayKey} from '../clock/profileDay';
import {privateTaskWindowCheck} from './reviewedOneOffEdit';
import type {ReviewedTaskCreation} from './reviewedTaskCreation';
import type {ProjectCard} from './projects';
import {protectedOccurrence,protectedScheduleIncludesDate,protectedDateCancelled,type ProtectedTime} from './protectedTime';
import {privateReminderPlanning} from './privateReminderPlanning';
import {studySessionClock,studyClockNeedsReview} from './studyWeek';
import {scopedUniqueWallTimeResolver,studyReminderDate,type UniqueWallTimeResolver} from '../notifications/studyReminders';
import type {MedicationStore} from './medication';
export type CreationPrivateResult={kind:'conflict'|'unavailable';message:string;ackToken?:string};
const DAY=86400000,shift=(day:string,i:number)=>new Date(Date.parse(day+'T00:00:00Z')+i*DAY).toISOString().slice(0,10);
const weekday=(day:string)=>new Date(day+'T00:00:00Z').getUTCDay()||7;
export const ROUTINE_OVERLAP_DAYS=365;
const conflictResult=(day?:string):CreationPrivateResult=>({kind:'conflict',message:'This time overlaps a saved study or private commitment'+(day?' near '+day:'')+'.'});
export function creationPrivateReview(request:ReviewedTaskCreation,cards:readonly ProjectCard[],windows:readonly ProtectedTime[],medication:MedicationStore):CreationPrivateResult|null{
 const task=request.task;if(!task.clock)return null;
 const resolve=scopedUniqueWallTimeResolver();
 const target=task.target_day??request.day,days=task.days??[];
 const dates=task.kind==='one_off'?[target]:Array.from({length:7},(_,i)=>shift(target,i)).filter(d=>days.includes(weekday(d)));
 let conflictDay:string|null=null;
 // Keep the exact original first-week/one-off privacy, clock and overnight
 // checks. Later valid recurring clocks are reviewed without creating rows.
 for(const day of dates){
  const result=privateTaskWindowCheck(day,task.clock,task.duration,request.zone,cards,windows,medication,true,resolve);
  if(result?.startsWith('That time overlaps'))conflictDay??=day;
  else if(result)return {kind:'unavailable',message:result};
 }
 if(conflictDay&&!request.private_overlap_ack)return conflictResult(conflictDay);
 if(task.kind!=='routine')return null;

 if(!cards.some(card=>card.kind==='exam'&&!card.completed&&card.studyPlan?.sessions.some(s=>!s.complete&&!!studySessionClock(s)))&&!windows.length&&!medication.reminders.some(r=>r.active))return null;
 const starts=Array.from({length:ROUTINE_OVERLAP_DAYS-7},(_,i)=>shift(target,i+7)).filter(d=>days.includes(weekday(d)))
  .flatMap(day=>{const date=resolve(day,task.clock!,request.zone);return date?[{day,at:date.getTime()}]:[];});
 return projectedPrivateReview(request,starts,cards,windows,medication,resolve);
}

/** Review exact changed occurrence instants returned by the owner-scoped
 * routine projection. No private commitment details are sent to the server. */
export function routineEditPrivateReview(request:ReviewedTaskCreation,rows:readonly {day:string;at:string|null}[],cards:readonly ProjectCard[],windows:readonly ProtectedTime[],medication:MedicationStore):CreationPrivateResult|null{
 const starts=rows.flatMap(row=>row.at?[{day:row.day,at:Date.parse(row.at)}]:[]).sort((a,b)=>a.at-b.at);
 return projectedPrivateReview(request,starts,cards,windows,medication);
}
function projectedPrivateReview(request:ReviewedTaskCreation,starts:readonly {day:string;at:number}[],cards:readonly ProjectCard[],windows:readonly ProtectedTime[],medication:MedicationStore,resolve:UniqueWallTimeResolver=scopedUniqueWallTimeResolver()):CreationPrivateResult|null{
 const task=request.task;
 const study=cards.flatMap(card=>card.kind==='exam'&&!card.completed?(card.studyPlan?.sessions??[]).filter(s=>!s.complete&&!!studySessionClock(s)):[]);
 const activeMedication=medication.reminders.filter(r=>r.active);
 if(!starts.length||!study.length&&!windows.length&&!activeMedication.length)return null;
 const duration=(task.duration??1)*60000;
 // Candidate interval starts are chronological and equal-length. Binary
 // search the first possible intersection; no daily re-projection of all
 // user's private study/room/health records.
 const overlaps=(from:number,to:number)=>{
  let lo=0,hi=starts.length;
  while(lo<hi){const mid=(lo+hi)>>>1;if(starts[mid].at+duration<=from)lo=mid+1;else hi=mid;}
  return lo<starts.length&&starts[lo].at<to;
 };
 const nearby=new Set(starts.flatMap(c=>[-2,-1,0,1,2].map(i=>shift(c.day,i))));
 const unavailable=(day:string):CreationPrivateResult=>({kind:'unavailable',message:'A saved private commitment has an unresolved clock near '+day+'. Review it before choosing this routine time.'});
 for(const session of study){
  if(!nearby.has(session.day))continue;
  const clock=studySessionClock(session)!;
  if(studyClockNeedsReview(session,request.zone))return unavailable(session.day);
  const at=(session.plannedTime?resolve:studyReminderDate)(session.day,clock,request.zone);
  if(!at)return unavailable(session.day);
  if(overlaps(at.getTime(),at.getTime()+session.minutes*60000)&&!request.private_overlap_ack)return conflictResult(session.day);
 }
 // Generate only dates relevant to a proposed occurrence. Pinned prayer
 // zones remain on their actual instant; no medical or private titles move.
 const relevantDays=[...nearby].sort();
 for(const entry of windows){
  const candidates=entry.days?relevantDays.filter(day=>protectedScheduleIncludesDate(entry,day)):nearby.has(entry.day)?[entry.day]:[];
  for(const day of candidates){
   if(protectedDateCancelled(entry,day))continue;
   const occurrence=protectedOccurrence(entry,request.zone,day,resolve);
   if(!occurrence)return unavailable(day);
   if(overlaps(Date.parse(occurrence.startsAt),Date.parse(occurrence.endsAt))&&!request.private_overlap_ack)return conflictResult(day);
  }
 }
 if(activeMedication.length){
  // The seven-day redacted medication projector already handles travel
  // zones and ambiguous instants. Scan disjoint weeks rather than repeat a
  // seven-day projection for every routine occurrence.
  const min=relevantDays[0],max=relevantDays.at(-1)!;
  for(let date=min;date<=max;date=shift(date,7)){
   if(!activeMedication.some(r=>r.startDate<=shift(date,8)&&(!r.endDate||r.endDate>=shift(date,-2))))continue;
   const result=privateReminderPlanning({...medication,reminders:activeMedication},date,request.zone);
   if(result.needsReview)return unavailable(date);
   if(!request.private_overlap_ack){const matched=result.points.find(p=>overlaps(Date.parse(p.starts_at),Date.parse(p.ends_at)));if(matched)return conflictResult(profileDayKey(new Date(matched.starts_at),request.zone)??date);}
  }
 }
 return null;
}
