import type {Detector,LateCompletionTarget,TaskContext} from '../types';
import {profileDayKey} from '../../clock/profileDay';
import {validLifeQuestTimezone} from '../../planner/onboarding';

export const LATE_COMPLETION_RULE='D6_late_completion';
export const LATE_PATTERN_RULE='D6_late_pattern';
export const LATE_COMPLETION_WINDOW_MS=120_000;
export const isLateCompletionRule=(id:string)=>id===LATE_COMPLETION_RULE||id===LATE_PATTERN_RULE;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identity=(s:unknown):s is string=>typeof s==='string'&&uuid.test(s);
/** Provisional profile-wall-clock range, not a claim about a person's sleep. */
export function lateCompletionClock(at:Date,zone:string):string|null{
 if(!validLifeQuestTimezone(zone)||!Number.isFinite(at.getTime()))return null;
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(at);
 return clock>='23:00'||clock<'04:00'?clock:null;
}
export function parseLateCompletionSnapshot(raw:unknown,owner:string,day:string,zone:string):LateCompletionTarget|null{
 if(!raw||typeof raw!=='object'||!identity(owner)||!validLifeQuestTimezone(zone))return null;
 const r=raw as Record<string,unknown>;
 if(r.owner_id!==owner||r.profile_day!==day||r.profile_timezone!==zone||!r.target||typeof r.target!=='object')return null;
 const t=r.target as Record<string,unknown>;
 if(Object.keys(t).length!==7||t.kind!=='late_completion'||!identity(t.task_id)||!identity(t.occurrence_id)||!identity(t.event_id)||
  typeof t.at_ms!=='number'||!Number.isSafeInteger(t.at_ms)||t.at_ms<=0||typeof t.clock!=='string'||typeof t.pattern!=='boolean')return null;
 const at=new Date(t.at_ms),clock=lateCompletionClock(at,zone);
 if(!clock||clock!==t.clock||profileDayKey(at,zone)!==day)return null;
 return {day,zone,taskId:t.task_id,occurrenceId:t.occurrence_id,eventId:t.event_id,at:t.at_ms,clock,pattern:t.pattern};
}
export function lateCompletionTargetRelevant(t:LateCompletionTarget,tasks:readonly TaskContext[],now:Date,zone:string):boolean{
 if(t.zone!==zone||profileDayKey(now,zone)!==t.day||profileDayKey(new Date(t.at),zone)!==t.day||
   !lateCompletionClock(now,zone)||lateCompletionClock(new Date(t.at),zone)!==t.clock||
   now.getTime()<t.at||now.getTime()>=t.at+LATE_COMPLETION_WINDOW_MS)return false;
 if(!tasks.some(row=>row.id===t.taskId&&row.occurrence_id===t.occurrenceId&&row.occurrence_date===t.day&&row.status==='done'&&
  !!row.completed_at&&Date.parse(row.completed_at)===t.at))return false;
 // Avoid optional commentary when a pending timed obligation is underway or its clock is unknown.
 return !tasks.some(row=>{
  if(row.status!=='pending'||row.occurrence_date!==t.day)return false;
  if(row.scheduled_time&&!row.scheduled_at)return true;
  if(!row.scheduled_at)return false;
  const at=new Date(row.scheduled_at).getTime(),mins=row.duration_min;
  return !Number.isFinite(at)||at<=now.getTime()&&(typeof mins!=='number'||!Number.isInteger(mins)||mins<1||at+mins*60000>now.getTime());
 });
}
export const lateCompletionDetector:Detector=(_events,state,now,_config,context)=>{
 const t=context?.late_completion_target;
 if(!t||!context?.task_snapshot_authoritative||!context.rhythm_protected_ready||!['home','agenda'].includes(context.current_screen??'')||
  !lateCompletionTargetRelevant(t,context.tasks??[],now,state.timezone??'UTC'))return [];
 const key='late-completion/'+t.day;
 if((context.rule_history??[]).some(h=>isLateCompletionRule(h.rule_id)&&h.fired_at<=now&&
  (h.reminder_key===key||t.pattern&&h.rule_id===LATE_PATTERN_RULE)))return [];
 return [{id:key,detector:'late_completion',occurred_at:new Date(t.at),confidence:1,data:{late_completion_target:t,reminder_key:key,time:t.clock,pattern:t.pattern}}];
};
