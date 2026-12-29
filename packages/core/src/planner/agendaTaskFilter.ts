import type {HomeTaskItem} from '../home/taskOrdering';
export type AgendaTaskView='all'|'pending'|'done'|'skipped';
export type AgendaWorkFilter='any'|'important'|'light'|'short'|'needs-details';
export function taskMissingPlanDetails(task:Pick<HomeTaskItem,'duration_min'|'scheduled_at'|'schedule_time'>){
 const minutes=task.duration_min;
 const duration=typeof minutes!=='number'||!Number.isInteger(minutes)||minutes<1||minutes>1440;
 const clock=!!(task.schedule_time||task.scheduled_at)&&!Number.isFinite(Date.parse(task.scheduled_at??''));
 return {duration,clock};
}
export function matchesAgendaWork(task:HomeTaskItem,filter:AgendaWorkFilter):boolean{
 if(filter==='any')return true;
 if(filter==='important')return task.important===true;
 if(filter==='light')return Number.isInteger(task.effort)&&task.effort>=1&&task.effort<=2;
 const {duration,clock}=taskMissingPlanDetails(task);
 if(filter==='short')return !duration&&task.duration_min!<=25;
 return task.status==='pending'&&(duration||clock);
}
const key=(value:string)=>value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
/** A view-only filter. Retain original ordering and canonical instances;
 * planning, progress and rewards must always use the unfiltered input. */
export function filterAgendaTasks<T extends HomeTaskItem>(ordered:readonly T[],view:AgendaTaskView,query:string,work:AgendaWorkFilter='any'):T[]{
 const words=key(query).split(' ').filter(Boolean);
 return ordered.filter(task=>(view==='all'||task.status===view)&&words.every(word=>key(task.title).includes(word))&&matchesAgendaWork(task,work));
}

/** Distinguish same-title occurrences without changing the task's saved
 * name. The ordinal depends on the full day's exact IDs, not current
 * filter, mutable status, clock, or urgency order. */
export function agendaTaskDisplayLabels(rows:readonly HomeTaskItem[]):Map<string,string>{
 const groups=new Map<string,HomeTaskItem[]>();
 for(const row of rows){const group=groups.get(row.title);if(group)group.push(row);else groups.set(row.title,[row]);}
 const labels=new Map<string,string>();
 for(const [title,group] of groups){
  group.sort((a,b)=>a.id.localeCompare(b.id));
  group.forEach((row,index)=>labels.set(row.id,title+(group.length>1?' · entry '+(index+1):'')));
 }
 return labels;
}
