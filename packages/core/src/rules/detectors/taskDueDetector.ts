import { getTaskReminderTimes } from '../../notifications/taskTiming';
import {profileDayKey} from '../../clock/profileDay';
import type { Detector, Event, RulesConfig, Signal, UserState, EngineContext, TaskContext,DeferredTaskReminder } from '../types';

export function taskReminderKey(task: TaskContext, scheduledMs: number): string {
  // Include schedule time so moving an occurrence gives it a fresh reminder.
  // The rule ID distinguishes start and check-in for the same occurrence.
  return JSON.stringify([task.id, task.occurrence_id ?? task.occurrence_date ?? '', scheduledMs]);
}
type Phase=DeferredTaskReminder['phase'];
type Receipt={rule_id:string;reminder_key?:string;fired_at:Date};
const MAX_DELAY=30*60_000;
const deferredExpiry=(task:TaskContext,start:number,dueAt:number,windowMs:number)=>{
 const duration=typeof task.duration_min==='number'&&task.duration_min>0&&Number.isFinite(task.duration_min)?task.duration_min*60000:0;
 // B2 may flag a pile-up thirty minutes after the work block. Don't replay
 // a deferred B1 after that point as another accusation.
 return Math.min(dueAt+windowMs+MAX_DELAY,start+duration+30*60000);
};
const ruleFor=(phase:Phase)=>phase==='at_time'?'B1_task_due_at_time':'B1_task_due_unmarked';
function duePhase(task:TaskContext,now:Date,graceSeconds?:number):{phase:Phase;dueAt:number;start:number;windowMs:number}|null{
 if(!task.scheduled_at)return null;
 const timing=getTaskReminderTimes(task.scheduled_at,task.duration_min,graceSeconds);
 if(!timing)return null;
 const ms=now.getTime();
 if(timing.checkInAt!==null&&ms>=timing.checkInAt&&ms<timing.checkInAt+timing.windowMs)
   return {phase:'unmarked_grace_passed',dueAt:timing.checkInAt,start:timing.startsAt,windowMs:timing.windowMs};
 if(ms>=timing.startsAt&&ms<timing.startsAt+timing.windowMs)
   return {phase:'at_time',dueAt:timing.startsAt,start:timing.startsAt,windowMs:timing.windowMs};
 return null;
}
/** The exact phase expires rather than becoming a new accusation after a long
 * break. A start reminder never reappears once its scheduled check-in is due. */
export function deferredReminderRelevant(item:DeferredTaskReminder,task:TaskContext,now:Date,zone='UTC',graceSeconds?:number):boolean{
 if(task.status!=='pending'||!task.occurrence_id||!task.occurrence_date||!task.scheduled_at||
  item.zone!==zone||task.occurrence_date!==item.day||profileDayKey(now,zone)!==item.day)return false;
 const timing=getTaskReminderTimes(task.scheduled_at,task.duration_min,graceSeconds);
 if(!timing||taskReminderKey(task,timing.startsAt)!==item.key)return false;
 const due=item.phase==='at_time'?timing.startsAt:timing.checkInAt;
 if(due===null||due!==item.dueAt||item.expiresAt!==deferredExpiry(task,timing.startsAt,due,timing.windowMs))return false;
 if(item.phase==='at_time'&&timing.checkInAt!==null&&now.getTime()>=timing.checkInAt)return false;
 return now.getTime()>=due&&now.getTime()<item.expiresAt;
}
/** Queue only phases actually observed during a continuous foreground protected
 * moment. Callers clear the queue on background, opt-out, quiet time, cooldown
 * or account change. Canonical data, current day, phase and delivery receipts
 * are rechecked on every tick; nothing is persisted or sent as an OS alert. */
export function reconcileDeferredReminders(previous:readonly DeferredTaskReminder[],tasks:readonly TaskContext[],now:Date,zone='UTC',
 capture=false,history:readonly Receipt[]=[],graceSeconds?:number):DeferredTaskReminder[]{
 const day=profileDayKey(now,zone);if(!day)return [];
 const delivered=(item:DeferredTaskReminder)=>history.some(h=>h.rule_id===ruleFor(item.phase)&&h.reminder_key===item.key&&h.fired_at<=now);
 const result=new Map<string,DeferredTaskReminder>();
 const byKey=new Map(tasks.flatMap(task=>{
   if(!task.scheduled_at)return [];
   const start=new Date(task.scheduled_at).getTime();
   return Number.isFinite(start)?[[taskReminderKey(task,start),task] as const]:[];
 }));
 for(const item of previous){
   const task=byKey.get(item.key);
   if(task&&deferredReminderRelevant(item,task,now,zone,graceSeconds)&&!delivered(item))result.set(item.key,item);
 }
 if(capture){
   for(const task of tasks){
     if(task.status!=='pending'||!task.occurrence_id||task.occurrence_date!==day)continue;
     const phase=duePhase(task,now,graceSeconds);if(!phase)continue;
     const item:DeferredTaskReminder={key:taskReminderKey(task,phase.start),phase:phase.phase,dueAt:phase.dueAt,
       expiresAt:deferredExpiry(task,phase.start,phase.dueAt,phase.windowMs),day,zone};
     if(deferredReminderRelevant(item,task,now,zone,graceSeconds)&&!delivered(item))result.set(item.key,item);
   }
 }
 return [...result.values()].sort((a,b)=>a.dueAt-b.dueAt||a.key.localeCompare(b.key)).slice(0,100);
}
export const taskDueDetector: Detector = (
  events: Event[], state: UserState, now: Date, config: RulesConfig, context?: EngineContext
): Signal[] => {
  if (!context?.tasks || context.tasks.length === 0) return [];
  const signals: Signal[] = [];
  const completionEvents = events.filter(e=>(e.type==='task_completed'||e.type==='task_uncompleted')&&new Date(e.occurred_at).getTime()<=now.getTime())
    .sort((a,b)=>new Date(a.occurred_at).getTime()-new Date(b.occurred_at).getTime());
  const latestCompletionByTask=new Map<string,'task_completed'|'task_uncompleted'>();
  for(const e of completionEvents){
    const taskId=e.payload?.task_id||e.payload?.id;
    if(taskId)latestCompletionByTask.set(e.payload?.occurrence_id??taskId,e.type as 'task_completed'|'task_uncompleted');
  }
  const zone=state.timezone??'UTC',day=profileDayKey(now,zone);
  const pending=new Map((context.deferred_task_reminders??[]).map(item=>[item.key,item]));
  for(const task of context.tasks){
    if(task.status==='done'||task.status==='skipped'||
      ((!context.task_snapshot_authoritative||task.status===undefined)&&latestCompletionByTask.get(task.occurrence_id??task.id)==='task_completed'))continue;
    if(task.occurrence_date&&task.occurrence_date!==day)continue;
    if(!task.scheduled_at)continue;
    const timing=getTaskReminderTimes(task.scheduled_at,task.duration_min,config.task_due.grace_period_s);if(!timing)continue;
    const key=taskReminderKey(task,timing.startsAt);
    const regular=duePhase(task,now,config.task_due.grace_period_s);
    const saved=pending.get(key);
    const delayed=!regular&&saved&&deferredReminderRelevant(saved,task,now,zone,config.task_due.grace_period_s)?saved:undefined;
    if(!regular&&!delayed)continue;
    signals.push({id:'task_due_'+task.id,detector:'task_due',data:{
      task_id:task.id,reminder_key:key,task_title:task.title,phase:regular?.phase??delayed!.phase,
      elapsed_sec:(now.getTime()-timing.startsAt)/1000,scheduled_time:new Date(timing.startsAt),
      ...(delayed?{deferred_task_reminder:delayed,pool_key:delayed.phase==='at_time'?'B1_deferred_start':'B1_deferred_checkin'}:{})
    },confidence:1,occurred_at:now});
  }
  // Timely reminders take precedence within the same rule; delayed reminders
  // use actual age/identity and the same daily cap and exact delivery receipt.
  return signals.sort((a,b)=>Number(!!a.data.deferred_task_reminder)-Number(!!b.data.deferred_task_reminder)||
    a.data.scheduled_time.getTime()-b.data.scheduled_time.getTime());
};
