import {profileDayKey} from '../../clock/profileDay';
import {uniqueWallTimeDate} from '../../notifications/studyReminders';
import type {Detector,EveningReviewTarget,TaskContext} from '../types';

export const EVENING_WINDOW_MS=20*60_000;
function normalizeClock(value:unknown):string|null {
 if(typeof value!=='string'||!/^([01]\d|2[0-3]):[0-5]\d(?::00)?$/.test(value))return null;
 return value.slice(0,5);
}
/** Only accurately elapsed work and unscheduled open tasks are eligible.
 * Explicit skipped entries and timed tasks still ahead/underway or with
 * uncertain clocks/unknown finish are never called unfinished for B3. */
export function eveningReviewCounts(tasks:TaskContext[],day:string,now:Date) {
 const seen=new Set<string>();let total=0,pending=0;
 for(const t of tasks){
  const key=t.occurrence_id??t.id;
  if(!key||seen.has(key)||t.occurrence_date!==day||!['done','pending'].includes(t.status??''))continue;
  seen.add(key);
  if(t.status==='done'){total++;continue;}
  if(t.scheduled_at){
   const start=new Date(t.scheduled_at).getTime(),duration=t.duration_min;
   if(!Number.isFinite(start)||!Number.isInteger(duration)||!duration||duration<1||start+duration*60_000>now.getTime())continue;
  }else if(t.scheduled_time)continue; // saved clock without a resolved instant
  total++;pending++;
 }
 return {total,pending};
}
export function dailyReviewSlot(now:Date,zone:string,preference:unknown):Omit<EveningReviewTarget,'total'|'pending'>|null {
 const clock=normalizeClock(preference),day=profileDayKey(now,zone);
 if(!clock||!day)return null;
 const due=uniqueWallTimeDate(day,clock,zone); // nonexistent or repeated clock: no guessed instant
 if(!due||now.getTime()<due.getTime()||now.getTime()>=due.getTime()+EVENING_WINDOW_MS)return null;
 return {day,zone,clock,at:due.getTime()};
}
export const eveningReviewSlot=dailyReviewSlot;
export function eveningReviewTarget(tasks:TaskContext[],now:Date,zone:string,preference:unknown):EveningReviewTarget|null {
 const slot=eveningReviewSlot(now,zone,preference);
 if(!slot)return null;
 const counts=eveningReviewCounts(tasks,slot.day,now);
 if(counts.total<2||counts.pending<1||counts.pending*2<counts.total)return null;
 return {...slot,total:counts.total,pending:counts.pending};
}
export function eveningReviewStillRelevant(target:EveningReviewTarget,tasks:TaskContext[],now:Date,zone:string,preference:unknown):boolean{
 const current=eveningReviewTarget(tasks,now,zone,preference);
 return !!current&&JSON.stringify(current)===JSON.stringify(target);
}
export const eveningReviewDetector:Detector=(_events,state,now,_config,context)=>{
 if(!context?.task_snapshot_authoritative)return [];
 const target=eveningReviewTarget(context.tasks??[],now,state.timezone??'UTC',state.evening_review_time);
 return target?[{id:'evening-review/'+target.day,detector:'evening_review',occurred_at:new Date(target.at),confidence:1,
  data:{n:target.pending===1?'1 task':target.pending+' tasks',count:target.pending,reminder_key:'evening-review/'+target.day,evening_target:target}}]:[];
};
