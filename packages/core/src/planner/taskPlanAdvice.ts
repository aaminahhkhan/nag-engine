import {validProjectDate,type ProjectCard} from './projects';
import {profileDayKey} from '../clock/profileDay';
import {scopedUniqueWallTimeResolver,type UniqueWallTimeResolver} from '../notifications/studyReminders';
import {protectedTimeBlocks,unresolvedProtectedTimes,laterProtectedDay,validProtectedTime,type ProtectedTime} from './protectedTime';
import {activeStudyBlocks} from './taskMove';
import {studySessionClock,studyClockNeedsReview} from './studyWeek';
import type {HomeTaskItem} from '../home/taskOrdering';
import type {ProgressHistory} from './progressHistory';
import type {SavedTaskResult} from './chatSavedTaskLookup';
import {weeklyOverviewContainsDate} from './weeklyOverview';
import {laterAgendaOffset,type LaterAgendaWindow,type LaterAgendaPage} from './laterAgenda';

export type PlanAdviceDraft={title:string;day:string;minutes:number|null;kind:'one_off'|'routine'};
export type PlanAdviceInput=Omit<PlanAdviceDraft,'minutes'>&{duration:string};
export type PlanCapacity={plannedMinutes:number;availableMinutes:number;reservedMinutes:number;draftMinutes:number;taskMinutes:number;studyMinutes:number;unknownEstimates:number};
export type DatedPlanCapacity=PlanCapacity & {day:string;scope?:'saved-one-offs'};
export type LaterAdvicePlan={day:string;tasks:HomeTaskItem[];privateReminders:PlanCapacitySources['privateReminders']};
export type PlanCapacitySources={protectedTimes:readonly ProtectedTime[];cards:readonly ProjectCard[];privateReminders:readonly {starts_at:string;ends_at:string}[]};
export type PlanAdviceNote=
 |{kind:'long';title:string;minutes:number}
 |({kind:'capacity'} & PlanCapacity)
 |({kind:'future_capacity'} & DatedPlanCapacity)
 |{kind:'history';title:string;day:string;minutes:number;consecutiveSkips?:number}
 |{kind:'heavy';planned:number;recentDone:number};
export type PlanAdviceReport={notes:PlanAdviceNote[];todayRequested:boolean;capacityChecked:boolean;capacity?:PlanCapacity;weekChecked:boolean;weekPaced?:boolean;pastChecked:number;pastRequested:number;futureRequested?:string[];futureCapacities?:DatedPlanCapacity[]};
const minute=60_000,dayMs=86_400_000;
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*dayMs).toISOString().slice(0,10);
const normalizedTitle=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const validMinutes=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1&&v<=1440;
export function planAdviceDrafts(rows:readonly PlanAdviceInput[],today:string):PlanAdviceDraft[]|null{
 if(!validProjectDate(today)||!rows.length||rows.length>8)return null;
 const latest=shift(today,365),result:PlanAdviceDraft[]=[];
 for(const input of rows){
  const title=input.title.trim(),duration=input.duration.trim(),minutes=duration===''?null:Number(duration);
  if(!title||title.length>120||/[\r\n\u0000]/.test(title)||!validProjectDate(input.day)||input.day<today||input.day>latest||
    !['one_off','routine'].includes(input.kind)||(minutes!==null&&(!/^\d{1,4}$/.test(duration)||!validMinutes(minutes))))return null;
  result.push({title,day:input.day,kind:input.kind,minutes});
 }
 return result;
}
export const planAdviceTitleKey=(row:Pick<PlanAdviceDraft,'title'|'kind'>)=>row.kind+':'+normalizedTitle(row.title);
export const planAdvicePastRange=(today:string)=>({start:shift(today,-30),end:shift(today,-1)});
/** One consistent saved-one-off page for the target and up to two prior
 * dates; those prior to day seven are supplied by the verified near week.
 * Do not combine multiple mutable cursor pages into a capacity claim. */
export function planAdviceLaterRange(today:string,day:string):LaterAgendaWindow|null{
 const offset=laterAgendaOffset(today,day);if(offset===null)return null;
 return {start:shift(today,Math.max(7,offset-2)),end:day};
}
export function planAdviceLaterTasks(page:LaterAgendaPage,range:LaterAgendaWindow):HomeTaskItem[]|null{
 if(page.hasMore||page.rows.some(row=>row.day<range.start||row.day>range.end))return null;
 return page.rows.map(row=>({id:row.id,task_id:row.task_id,title:row.title,kind:'one_off',effort:row.effort,important:row.important,
   occurrence_date:row.day,status:row.status,schedule_time:row.clock,scheduled_at:row.at,duration_min:row.minutes,xp_awarded:0,coins_awarded:0}));
}


/** Upper bound from the remaining profile day and actual saved calendar.
 * Fixed intervals are clipped and unioned, not added to flexible demand (or
 * counted twice during overlap). A private reminder is one reserved calendar
 * minute, not a claim about medication duration. No time is inferred for
 * unchecked work, missing durations, unknown sleep, or unverified records. */
function remainingDay(now:Date,today:string,zone:string,plan:PlanCapacitySources,tasks:readonly HomeTaskItem[],drafts:readonly PlanAdviceDraft[],day=today,resolve:UniqueWallTimeResolver=scopedUniqueWallTimeResolver()):PlanCapacity|null{
 if(profileDayKey(now,zone)!==today||!weeklyOverviewContainsDate(today,day)&&laterAgendaOffset(today,day)===null)return null;
 const dateStart=day===today?now:resolve(day,'00:00',zone),end=resolve(shift(day,1),'00:00',zone);
 if(!dateStart||!end||!Number.isFinite(dateStart.getTime())||end.getTime()<=dateStart.getTime())return null;
 const start=dateStart.getTime(),finish=end.getTime();
 // The near snapshot starts today. On a shortened profile day a 24-hour
 // task from yesterday could still cross into tomorrow; fail closed when
 // that earlier date is unavailable instead of guessing.
 if(day===shift(today,1)){const first=resolve(today,'00:00',zone);if(!first||start-first.getTime()<dayMs)return null;}
 if(plan.protectedTimes.some(p=>!validProtectedTime(p))||unresolvedProtectedTimes(plan.protectedTimes,day,zone,resolve).length||
    laterProtectedDay(plan.protectedTimes,day,zone,resolve).some(p=>!p.startsAt||!p.endsAt))return null;
 const active=plan.cards.filter(card=>card.kind==='exam'&&!card.completed&&!card.archived);
 // Timed sessions, including those remaining in Cards, occupy their actual
 // saved clock. Untimed sessions count as flexible work only if on Agenda.
 if(active.some(card=>(card.studyPlan?.sessions??[]).some(session=>!session.complete&&session.day>=shift(day,-2)&&session.day<=day&&
   !!studySessionClock(session)&&(studyClockNeedsReview(session,zone)||!validMinutes(session.minutes)||session.minutes>240))))return null;
 const blocks=[...protectedTimeBlocks(plan.protectedTimes,dateStart,zone,resolve),...activeStudyBlocks(active,dateStart,zone),...plan.privateReminders];
 const intervals:[number,number][]=[];
 function reserve(a:number,b:number){
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)return false;
  const lo=Math.max(start,a),hi=Math.min(finish,b);if(hi>lo)intervals.push([lo,hi]);
  return true;
 }
 for(const block of blocks)if(!reserve(Date.parse(block.starts_at),Date.parse(block.ends_at)))return null;
 let draftMinutes=0,taskMinutes=0,studyMinutes=0,unknownEstimates=0;
 for(const row of drafts){if(validMinutes(row.minutes))draftMinutes+=row.minutes;else unknownEstimates++;}
 for(const task of tasks){
  if(task.status!=='pending')continue;
  // For a future date the previous saved day may contain a timed task
  // crossing midnight. Untimed work belongs only to its own saved date.
  const previous=day!==today&&task.occurrence_date>=shift(day,-2)&&task.occurrence_date<day;
  if(task.occurrence_date!==day&&!previous)continue;
  if(previous&&!task.scheduled_at&&!task.schedule_time)continue;
  if(task.scheduled_at||task.schedule_time){
   // An unresolved past clock could still occupy this moment. Don't claim
   // the day is clear just because a saved duration is missing.
   if(!task.scheduled_at||!validMinutes(task.duration_min))return null;
   const at=Date.parse(task.scheduled_at);
   if(day!==today){
    // The saved row must actually belong to the displayed profile date.
    // A mismatched or ambiguous wall clock cannot establish an upper bound.
    if(profileDayKey(new Date(at),zone)!==task.occurrence_date)return null;
    if(task.schedule_time){
     const resolved=resolve(task.occurrence_date,task.schedule_time.slice(0,5),zone);
     if(!resolved||resolved.getTime()!==at)return null;
    }
   }
   if(!reserve(at,at+task.duration_min*minute))return null;
  }else if(validMinutes(task.duration_min))taskMinutes+=task.duration_min;
  else unknownEstimates++;
 }
 for(const card of active)for(const session of card.studyPlan?.sessions??[]){
  if(session.day!==day||session.complete||!session.onAgenda||studySessionClock(session))continue;
  if(validMinutes(session.minutes)&&session.minutes<=240)studyMinutes+=session.minutes;else unknownEstimates++;
 }
 let cursor=start,excluded=0;
 for(const [a,b] of intervals.sort((a,b)=>a[0]-b[0])){if(b>cursor){excluded+=b-Math.max(a,cursor);cursor=b;}}
 const availableMinutes=Math.floor((finish-start-excluded)/minute);
 return {availableMinutes,reservedMinutes:Math.floor((finish-start)/minute)-availableMinutes,
   plannedMinutes:draftMinutes+taskMinutes+studyMinutes,draftMinutes,taskMinutes,studyMinutes,unknownEstimates};
}

/** Advice is a read-only view of an exact draft. Never interpret a pending
 * entry, an explicit carry, a corrected record, or elapsed planned work as
 * proof of failure. No result here writes a task, award, reminder or trust. */
export function reviewTaskPlan(input:{drafts:readonly PlanAdviceDraft[];today:string;zone:string;now:Date;tasks:readonly HomeTaskItem[];verifiedPlan?:PlanCapacitySources;verifiedWeek?:boolean;verifiedLater?:readonly LaterAdvicePlan[];progress?:ProgressHistory|null;past?:ReadonlyMap<string,SavedTaskResult|null>}):PlanAdviceReport{
 const {drafts,today,zone,now,tasks,verifiedPlan,verifiedWeek,verifiedLater,progress,past}=input;
 const resolve=scopedUniqueWallTimeResolver();
 const result:PlanAdviceReport={notes:[],todayRequested:false,capacityChecked:false,weekChecked:false,pastChecked:0,pastRequested:0};
 if(profileDayKey(now,zone)!==today)return result;
 for(const row of drafts)if(validMinutes(row.minutes)&&row.minutes>480)result.notes.push({kind:'long',title:row.title,minutes:row.minutes});
 const todays=drafts.filter(row=>row.day===today);
 result.todayRequested=!!todays.length;
 if(todays.length&&verifiedPlan){
  const capacity=remainingDay(now,today,zone,verifiedPlan,tasks,todays,today,resolve);
  if(capacity){
   result.capacityChecked=true;result.capacity=capacity;
   if(capacity.draftMinutes>0&&capacity.plannedMinutes>capacity.availableMinutes)result.notes.push({kind:'capacity',...capacity});
  }
 }
 // Only actual saved task rows from a complete seven-date snapshot may
 // support a near upper bound. Later exact one-off snapshots are explicitly
 // distinct, and no ungenerated routine or waking-hours availability is inferred.
 const future=[...new Set(drafts.filter(row=>row.day>today).map(row=>row.day))].sort();
 if(future.length){
  result.futureRequested=future;result.futureCapacities=[];
  if(verifiedPlan)for(const day of future){
   const near=weeklyOverviewContainsDate(today,day),later=near?undefined:verifiedLater?.find(row=>row.day===day);
   const offset=laterAgendaOffset(today,day);
   if(near&&!verifiedWeek||!near&&(!later||offset===null||offset<9&&!verifiedWeek))continue;
   if(later){
    const range=planAdviceLaterRange(today,day);
    if(!range||later.tasks.some(t=>t.kind!=='one_off'||t.occurrence_date<range.start||t.occurrence_date>range.end)||
       later.privateReminders.some(p=>profileDayKey(p.starts_at,zone)!==day||Date.parse(p.ends_at)-Date.parse(p.starts_at)!==minute))continue;
   }
   const source=near?verifiedPlan:{...verifiedPlan,privateReminders:later!.privateReminders};
   const rows=near?tasks:[...tasks.filter(t=>t.occurrence_date>=shift(day,-2)&&t.occurrence_date<shift(today,7)),...later!.tasks];
   if(new Set(rows.map(row=>row.id)).size!==rows.length)continue;
   const capacity=remainingDay(now,today,zone,source,rows,drafts.filter(row=>row.day===day),day,resolve);
   if(!capacity)continue;
   const dated:DatedPlanCapacity={day,...capacity,...(!near?{scope:'saved-one-offs' as const}:{})};
   result.futureCapacities.push(dated);
   if(capacity.draftMinutes>0&&capacity.plannedMinutes>capacity.availableMinutes)result.notes.push({kind:'future_capacity',...dated});
  }
 }
 if(todays.length&&progress?.today===today&&progress.zone===zone){
  const before=progress.days.filter(d=>d.day>=shift(today,-7)&&d.day<today);
  const current=progress.days.find(d=>d.day===today);
  const done=before.reduce((sum,d)=>sum+d.done,0);
  // No partial week, open days, or zero baseline used to judge a person.
  if(before.length===7&&before.every((r,i)=>r.day===shift(today,i-7)&&r.closed&&r.pending===0)&&current&&Number.isSafeInteger(done)&&done>0){
   result.weekChecked=true;
   const planned=current.done+current.pending+todays.length;
   if(Number.isSafeInteger(planned)&&planned*7>2*done)result.notes.push({kind:'heavy',planned,recentDone:done});
  }
 }
 const names=new Map<string,PlanAdviceDraft>();
 for(const row of drafts){
  if(!validMinutes(row.minutes))continue;
  const key=planAdviceTitleKey(row),previous=names.get(key);
  if(!previous||row.minutes! > previous.minutes!)names.set(key,row);
 }
 result.pastRequested=names.size;
 for(const [key,row] of names){
  const source=past?.get(key);
  if(source?.outcome!=='found')continue;
  result.pastChecked++;
  const comparable=source.rows.filter(r=>r.day>=shift(today,-30)&&r.day<today&&r.kind===row.kind&&
    normalizedTitle(r.title)===normalizedTitle(row.title));
  const dates=[...new Set(comparable.map(r=>r.day))].sort().reverse();
  let consecutiveSkips=0;
  for(const date of dates){
   const entries=comparable.filter(r=>r.day===date);
   // Even a newer same-name completion without an estimate is a reason
   // not to revive an older skipped-task warning. Only exact comparable
   // skipped entries support the advisory.
   if(entries.length!==1||entries[0].status!=='skipped'||entries[0].carried_on||entries[0].corrected_status||
     !validMinutes(entries[0].minutes)||entries[0].minutes>row.minutes!)break;
   consecutiveSkips++;
  }
  if(consecutiveSkips){
   const last=comparable.find(r=>r.day===dates[0])!;
   result.notes.push({kind:'history',title:row.title,day:last.day,minutes:last.minutes!,...(consecutiveSkips>1?{consecutiveSkips}:{})});
  }
 }
 return result;
}
