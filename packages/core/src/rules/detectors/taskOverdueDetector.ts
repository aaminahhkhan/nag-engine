import {profileDayKey} from '../../clock/profileDay';
import { Detector, Signal } from '../types';

/** B2: several unfinished blocks, a single important one an hour late,
 * or a single ordinary one 90 minutes late. Start measuring only after
 * the estimated work block ends, not while X's user is still working. */
export const taskOverdueDetector:Detector=(_events,state,now,_config,context)=>{
 const minute=60000;
 // The chosen evening review already summarizes the pile. Do not immediately pile another generic nag on top.
 if(context?.rule_history?.some(h=>h.rule_id==='B3_evening_review'&&h.fired_at<=now&&profileDayKey(h.fired_at,state.timezone)===profileDayKey(now,state.timezone)&&now.getTime()-h.fired_at.getTime()<20*minute))return [];
 const overdue=(context?.tasks??[]).flatMap(task=>{
   if(task.status!=='pending'||!task.scheduled_at||(task.occurrence_date&&task.occurrence_date!==profileDayKey(now,state.timezone)))return [];
   const start=new Date(task.scheduled_at).getTime();
   if(!Number.isFinite(start))return [];
   const duration=typeof task.duration_min==='number'&&Number.isFinite(task.duration_min)&&task.duration_min>0?task.duration_min:0;
   const late=now.getTime()-start-duration*minute;
   return late>=30*minute?[{task,late}]:[];
 }).sort((a,b)=>Number(!!b.task.important)-Number(!!a.task.important)||b.late-a.late||a.task.id.localeCompare(b.task.id));
 if(!overdue.length)return [];
 if(overdue.length===1&&overdue[0].late<(overdue[0].task.important?60:90)*minute)return [];
 const first=overdue[0].task;
 const signal:Signal={id:'task_overdue_'+overdue.length,detector:'task_overdue',data:{
   count:overdue.length,n:overdue.length,task_title:first.title,task_id:first.id,
   ...(overdue.length===1?{pool_key:'B2_single'}:{}),
 },confidence:0.95,occurred_at:now};
 return [signal];
};
