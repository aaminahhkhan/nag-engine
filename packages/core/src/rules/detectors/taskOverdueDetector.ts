import {profileDayKey} from '../../clock/profileDay';
import type {Detector,OverdueTarget,TaskContext} from '../types';

export const OVERDUE_RULE='B2_tasks_piling_up';
export const OVERDUE_COOLDOWN_MS=45*60_000;
export const overdueKey=(t:OverdueTarget)=>'overdue/'+t.day+'/'+t.bucket;

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Known finished planning blocks, never inferred actual work or an untimed
 * task's missing duration. An active verified block or unresolved clock
 * means this is not an appropriate moment to ask about the older ones. */
export function overdueTarget(tasks:readonly TaskContext[],now:Date,zone:string):OverdueTarget|null{
 const day=profileDayKey(now,zone),ms=now.getTime();if(!day||!Number.isFinite(ms))return null;
 const rows=tasks.filter(t=>t.status==='pending'&&t.occurrence_date===day);
 const due:{task:TaskContext;start:number;duration:number;late:number}[]=[];
 for(const task of rows){
   if(task.scheduled_time&&!task.scheduled_at)return null;
   if(!task.scheduled_at)continue;
   const start=new Date(task.scheduled_at).getTime();
   if(!Number.isFinite(start)||profileDayKey(new Date(start),zone)!==day)return null;
   const duration=task.duration_min;
   if(typeof duration!=='number'||!Number.isInteger(duration)||duration<1||duration>1440)continue;
   if(start<=ms&&start+duration*60000>ms)return null;
   const late=ms-start-duration*60000;
   if(late<30*60000)continue;
   if(!uuid.test(task.id)||!task.occurrence_id||!uuid.test(task.occurrence_id)||!task.task_revision||!uuid.test(task.task_revision)||!task.occurrence_revision||!uuid.test(task.occurrence_revision)||!task.title.trim())return null;
   due.push({task,start,duration,late});
 }
 // A duplicate snapshot cannot inflate the pile.
 if(new Set(due.map(t=>t.task.occurrence_id)).size!==due.length)return null;
 due.sort((a,b)=>Number(!!b.task.important)-Number(!!a.task.important)||b.late-a.late||
   a.task.id.localeCompare(b.task.id)||a.task.occurrence_id!.localeCompare(b.task.occurrence_id!));
 const first=due[0];if(!first||due.length===1&&first.late<(first.task.important?60:90)*60000)return null;
 return {day,zone,bucket:Math.floor(ms/OVERDUE_COOLDOWN_MS),taskId:first.task.id,occurrenceId:first.task.occurrence_id!,
   title:first.task.title,taskRevision:first.task.task_revision!,occurrenceRevision:first.task.occurrence_revision!,start:first.start,duration:first.duration,important:!!first.task.important,count:due.length};
}
export function overdueTargetRelevant(t:OverdueTarget,tasks:readonly TaskContext[],now:Date,zone:string):boolean{
 const actual=overdueTarget(tasks,now,zone);
 return !!actual&&Object.keys(t).length===Object.keys(actual).length&&Object.entries(actual).every(([k,v])=>t[k as keyof OverdueTarget]===v);
}
export const taskOverdueDetector:Detector=(_events,state,now,_config,context)=>{
 if(!context?.task_snapshot_authoritative||!context.overdue_protected_ready||!['home','agenda'].includes(context.current_screen??''))return [];
 const day=profileDayKey(now,state.timezone);
 if(context.rule_history?.some(h=>h.rule_id==='B3_evening_review'&&h.fired_at<=now&&profileDayKey(h.fired_at,state.timezone)===day&&now.getTime()-h.fired_at.getTime()<20*60000))return [];
 const target=overdueTarget(context.tasks??[],now,state.timezone??'UTC');
 if(!target)return [];
 return [{id:overdueKey(target),detector:'task_overdue',data:{count:target.count,n:target.count,task_title:target.title,
   task_id:target.taskId,reminder_key:overdueKey(target),overdue_target:target,
   ...(target.count===1?{pool_key:'B2_single'}:{})},confidence:1,occurred_at:now}];
};
