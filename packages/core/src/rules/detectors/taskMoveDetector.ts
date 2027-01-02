import type {Detector,MoveNagTarget,TaskContext} from '../types';
const VALID_WINDOW_MS=90_000;
export function moveNagTargetRelevant(target:MoveNagTarget,task:TaskContext,now:Date):boolean{
 return task.status==='pending'&&task.id===target.taskId&&task.occurrence_id===target.occurrenceId&&task.occurrence_date===target.day&&
  !!task.scheduled_at&&new Date(task.scheduled_at).getTime()===target.scheduledAt&&now.getTime()>=target.at&&now.getTime()<target.at+VALID_WINDOW_MS;
}
/** Only the server-owned, exact real move receipt can reach this detector.
 * Do not infer procrastination from old UI telemetry or a first time assignment. */
export const taskMoveDetector:Detector=(events,state,now,_config,context)=>{
 if(!context?.task_snapshot_authoritative||!context.move_tasks?.length)return [];
 const signals=[];
 for(const task of context.move_tasks){
  if(task.status!=='pending'||!task.occurrence_id)continue;
  const matching=events.filter(e=>e.type==='task_move_confirmed'&&e.payload?.occurrence_id===task.occurrence_id&&
   e.payload?.task_id===task.id&&!!e.client_event_id&&(!state.user_id||e.user_id===state.user_id));
  if(!matching.length)continue;
  matching.sort((a,b)=>new Date(b.occurred_at).getTime()-new Date(a.occurred_at).getTime());
  const event=matching[0],at=new Date(event.occurred_at).getTime(),p=event.payload;
  if(matching[1]&&new Date(matching[1].occurred_at).getTime()===at&&matching[1].client_event_id!==event.client_event_id)continue;
  if(p.later!==true||!(p.later_count===3||p.later_count===5)||typeof p.from!=='string'||typeof p.to!=='string'||
   typeof p.to_day!=='string'||!Number.isFinite(Date.parse(p.from))||Date.parse(p.to)<=Date.parse(p.from))continue;
  const target:MoveNagTarget={taskId:task.id,occurrenceId:task.occurrence_id,day:p.to_day,scheduledAt:Date.parse(p.to),at};
  if(!Number.isFinite(at)||!moveNagTargetRelevant(target,task,now))continue;
  // A completion after the move invalidates it even if a user immediately undid it.
  if(events.some(e=>e.type==='task_completed'&&e.payload?.occurrence_id===task.occurrence_id&&new Date(e.occurred_at).getTime()>=at))continue;
  signals.push({id:'move-'+event.client_event_id,detector:'task_move',occurred_at:new Date(at),
   data:{task_id:task.id,task_title:task.title,n:p.later_count,reminder_key:'move/'+event.client_event_id,move_target:target}});
 }
 return signals.sort((a,b)=>b.occurred_at.getTime()-a.occurred_at.getTime());
};
