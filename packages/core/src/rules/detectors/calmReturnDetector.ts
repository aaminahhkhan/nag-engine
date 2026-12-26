import type {CalmReturnTarget,Detector,TaskContext,UserState} from '../types';
import {profileDayKey} from '../../clock/profileDay';
import {daytimeMark} from './timedCompletionDetector';
import {validLifeQuestTimezone} from '../../planner/onboarding';
import {LATE_COMPLETION_WINDOW_MS} from './lateCompletionDetector';

export const CALM_RETURN_RULE='F4_back_and_calm';
export const CALM_RETURN_GAP_MS=120_000;
export const CALM_RETURN_AFTER_BREAK_MS=600_000;
export const CALM_RETURN_WINDOW_MS=LATE_COMPLETION_WINDOW_MS;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const identity=(x:unknown):x is string=>typeof x==='string'&&uuid.test(x);
const millis=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0&&x<=8640000000000000;
const sameDay=(at:number,day:string,zone:string)=>profileDayKey(new Date(at),zone)===day&&daytimeMark(new Date(at),zone);
const valid=(t:CalmReturnTarget)=>sameDay(t.endedAt,t.day,t.zone)&&sameDay(t.priorAt,t.day,t.zone)&&sameDay(t.at,t.day,t.zone)&&
 t.priorAt>=t.endedAt&&t.at-t.priorAt>=CALM_RETURN_GAP_MS&&t.at<t.endedAt+CALM_RETURN_AFTER_BREAK_MS&&
 t.taskId!==t.priorTaskId&&t.occurrenceId!==t.priorOccurrenceId&&t.eventId!==t.priorEventId;
/** Read only the server-owned break and two exact real mark receipts. No claim
 * of continuous use, emotion, or productivity follows from elapsed time. */
export function parseCalmReturnSnapshot(raw:unknown,owner:string,day:string,zone:string):CalmReturnTarget|null{
 if(!raw||typeof raw!=='object'||!identity(owner)||!validLifeQuestTimezone(zone))return null;
 const r=raw as Record<string,unknown>;if(r.owner_id!==owner||r.profile_day!==day||r.profile_timezone!==zone||!r.return_target||typeof r.return_target!=='object')return null;
 const t=r.return_target as Record<string,unknown>;
 if(Object.keys(t).length!==11||t.kind!=='calm_return'||!identity(t.shutdown_id)||!millis(t.ended_ms)||!identity(t.task_id)||!identity(t.occurrence_id)||!identity(t.event_id)||!millis(t.at_ms)||!identity(t.prior_task_id)||!identity(t.prior_occurrence_id)||!identity(t.prior_event_id)||!millis(t.prior_at_ms))return null;
 const target={day,zone,shutdownId:t.shutdown_id,endedAt:t.ended_ms,taskId:t.task_id,occurrenceId:t.occurrence_id,eventId:t.event_id,at:t.at_ms,priorTaskId:t.prior_task_id,priorOccurrenceId:t.prior_occurrence_id,priorEventId:t.prior_event_id,priorAt:t.prior_at_ms};
 return valid(target)?target:null;
}
export const calmReturnMatchesCooldown=(t:CalmReturnTarget,state:Pick<UserState,'cooldown_until'>)=>!!state.cooldown_until&&new Date(state.cooldown_until).getTime()===t.endedAt;
export function calmReturnRelevant(t:CalmReturnTarget,tasks:readonly TaskContext[],now:Date,zone:string):boolean{
 if(t.zone!==zone||!sameDay(now.getTime(),t.day,zone)||!valid(t)||now.getTime()<t.at||now.getTime()>=t.at+CALM_RETURN_WINDOW_MS)return false;
 const mark=(task:string,occurrence:string,at:number)=>tasks.some(r=>r.id===task&&r.occurrence_id===occurrence&&r.occurrence_date===t.day&&r.status==='done'&&!!r.completed_at&&Date.parse(r.completed_at)===at);
 if(!mark(t.taskId,t.occurrenceId,t.at)||!mark(t.priorTaskId,t.priorOccurrenceId,t.priorAt))return false;
 return !tasks.some(r=>{
  if(r.status!=='pending'||r.occurrence_date!==t.day)return false;
  if(r.scheduled_time&&!r.scheduled_at)return true;
  if(!r.scheduled_at)return false;
  const start=new Date(r.scheduled_at).getTime(),duration=r.duration_min;
  return !Number.isFinite(start)||start<=now.getTime()&&(typeof duration!=='number'||!Number.isInteger(duration)||duration<1||start+duration*60000>now.getTime());
 });
}
export const calmReturnDetector:Detector=(_events,state,now,_config,context)=>{
 const t=context?.calm_return_target;
 if(!t||!context?.task_snapshot_authoritative||!context.rhythm_protected_ready||!['home','agenda'].includes(context.current_screen??'')||!calmReturnMatchesCooldown(t,state)||!calmReturnRelevant(t,context.tasks??[],now,state.timezone??'UTC'))return [];
 const key='calm-return/'+t.shutdownId;
 if((context.rule_history??[]).some(h=>h.rule_id===CALM_RETURN_RULE&&h.fired_at<=now&&profileDayKey(h.fired_at,t.zone)===t.day))return [];
 return [{id:key,detector:'calm_return',occurred_at:new Date(t.at),confidence:1,data:{calm_return_target:t,reminder_key:key}}];
};
