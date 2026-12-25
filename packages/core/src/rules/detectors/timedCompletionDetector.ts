import type {Detector,TimedCompletionTarget,TaskContext} from '../types';
import {profileDayKey} from '../../clock/profileDay';
import {validLifeQuestTimezone} from '../../planner/onboarding';
import {lateCompletionClock,LATE_COMPLETION_WINDOW_MS} from './lateCompletionDetector';

export const EARLY_MARK_RULE='B4_task_marked_early';
export const ON_TIME_MARK_RULE='B6_task_marked_on_time';
export const isTimedCompletionRule=(rule:string)=>rule===EARLY_MARK_RULE||rule===ON_TIME_MARK_RULE;
export const TIMED_COMPLETION_WINDOW_MS=LATE_COMPLETION_WINDOW_MS;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identity=(v:unknown):v is string=>typeof v==='string'&&uuid.test(v);
const millis=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=8640000000000000;
export const rareOnTimeMark=(id:string)=>/^[01]/i.test(id); // Stable per occurrence, not an undo/retry event.
export const daytimeMark=(at:Date,zone:string)=>validLifeQuestTimezone(zone)&&Number.isFinite(at.getTime())&&!lateCompletionClock(at,zone);
function validTarget(t:TimedCompletionTarget){
 if(!daytimeMark(new Date(t.at),t.zone)||profileDayKey(new Date(t.at),t.zone)!==t.day||profileDayKey(new Date(t.startsAt),t.zone)!==t.day)return false;
 if(t.mode==='early')return t.at<=t.startsAt-30*60000;
 return t.mode==='on_time'&&rareOnTimeMark(t.occurrenceId)&&t.at>=t.startsAt&&t.at<t.startsAt+t.duration*60000;
}
export function parseTimedCompletionSnapshot(raw:unknown,owner:string,day:string,zone:string):TimedCompletionTarget|null{
 if(!raw||typeof raw!=='object'||!identity(owner)||!validLifeQuestTimezone(zone))return null;
 const r=raw as Record<string,unknown>;if(r.owner_id!==owner||r.profile_day!==day||r.profile_timezone!==zone||!r.target||typeof r.target!=='object')return null;
 const t=r.target as Record<string,unknown>;
 if(Object.keys(t).length!==8||t.kind!=='timed_completion'||!identity(t.task_id)||!identity(t.occurrence_id)||!identity(t.event_id)||
   !millis(t.at_ms)||!millis(t.start_ms)||typeof t.duration!=='number'||!Number.isInteger(t.duration)||t.duration<1||t.duration>1440||
   (t.mode!=='early'&&t.mode!=='on_time'))return null;
 const target:TimedCompletionTarget={day,zone,taskId:t.task_id,occurrenceId:t.occurrence_id,eventId:t.event_id,at:t.at_ms,startsAt:t.start_ms,duration:t.duration,mode:t.mode};
 return validTarget(target)?target:null;
}
export function timedCompletionRelevant(t:TimedCompletionTarget,tasks:readonly TaskContext[],now:Date,zone:string):boolean{
 if(t.zone!==zone||profileDayKey(now,zone)!==t.day||!daytimeMark(now,zone)||!validTarget(t)||now.getTime()<t.at||now.getTime()>=t.at+TIMED_COMPLETION_WINDOW_MS)return false;
 if(!tasks.some(row=>row.id===t.taskId&&row.occurrence_id===t.occurrenceId&&row.occurrence_date===t.day&&row.status==='done'&&
  !!row.completed_at&&Date.parse(row.completed_at)===t.at&&!!row.scheduled_at&&new Date(row.scheduled_at).getTime()===t.startsAt&&row.duration_min===t.duration))return false;
 return !tasks.some(row=>{
  if(row.status!=='pending'||row.occurrence_date!==t.day)return false;
  if(row.scheduled_time&&!row.scheduled_at)return true;
  if(!row.scheduled_at)return false;
  const at=new Date(row.scheduled_at).getTime(),mins=row.duration_min;
  return !Number.isFinite(at)||at<=now.getTime()&&(typeof mins!=='number'||!Number.isInteger(mins)||mins<1||at+mins*60000>now.getTime());
 });
}
export const timedCompletionDetector:Detector=(_events,state,now,_config,context)=>{
 const t=context?.timed_completion_target;
 if(!t||!context?.task_snapshot_authoritative||!context.rhythm_protected_ready||!['home','agenda'].includes(context.current_screen??'')||
  !timedCompletionRelevant(t,context.tasks??[],now,state.timezone??'UTC')||(t.mode==='on_time'&&state.trust<75))return [];
 const key='timed-completion/'+t.day;
 if((context.rule_history??[]).some(h=>isTimedCompletionRule(h.rule_id)&&h.fired_at<=now&&h.reminder_key===key))return [];
 return [{id:key,detector:'timed_completion',occurred_at:new Date(t.at),confidence:1,data:{timed_completion_target:t,reminder_key:key,mode:t.mode}}];
};
