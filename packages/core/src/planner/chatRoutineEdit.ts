import type {EditableTask} from '../home/taskOrdering';
import {normalizeChatClock,normalizeChatRepeatDays,CHAT_REPEAT_SOURCE} from './chatTimeWords';
import {normalizeRoutineDays,readRoutineDays} from './routineDays';
import {exactMoveTitle} from './chatMoveLookup';
import {separateChatTaskTitle,exactChatTaskReferenceName} from './chatTaskTitle';
import {validReviewedTaskCreation,type ReviewedRoutineSource} from './reviewedTaskCreation';

export type ChatRoutineProposal={clock?:string|null;days?:number[]};
export type ChatRoutineRequest={title:string;proposal:ChatRoutineProposal;stop?:true};
export type ChatRoutineIntent={kind:'review';request:ChatRoutineRequest}|{kind:'clarify'};
export type ChatRoutineSeed={owner:string;today:string;zone:string;source:ReviewedRoutineSource;proposal:ChatRoutineProposal};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const exact=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);

/** Review only. Explicit routine commands cannot fall through to creating
 * a new task or editing a single occurrence. Ambiguous clocks are refused. */
export function parseChatRoutineEdit(message:string):ChatRoutineIntent|null{
 const command=/^(?:please\s+)?(edit|review|change|reschedule|move)\s+(?:my\s+)?routine\b\s*:?\s*(.*)$/i.exec(message.trim());
 if(!command)return null;
 const clarify={kind:'clarify'} as const;
 let body=command[2].trim();if(!body||/[;\r\n]/.test(body))return clarify;
 const named=separateChatTaskTitle(body);if(!named)return clarify;
 const proposal:ChatRoutineProposal={};
 const quoted=named.literal!==null;
 const split=quoted?null:/^(.+?)\s+to\s+(.+)$/i.exec(body);
 const tail=quoted?body.slice(named.span).trim():'';
 const literalSuffix=tail?/^to\s+(.+)$/i.exec(tail):null;
 if(tail&&!literalSuffix)return clarify;
 const rawTitle=quoted?body.slice(0,named.span):split?.[1]??body;
 const title=exactChatTaskReferenceName(rawTitle);if(!title)return clarify;
 const suffix=(literalSuffix?.[1]??split?.[2])?.trim();
 if(suffix){
  const schedule=suffix.replace(/[.!?]$/,'').trim();
  const repeat=new RegExp('^('+CHAT_REPEAT_SOURCE+')(?:\\s+at\\s+(.+))?$','i').exec(schedule);
  if(repeat){const days=normalizeChatRepeatDays(repeat[1]);if(!days)return clarify;proposal.days=days;if(repeat[2]){const clock=normalizeChatClock(repeat[2]);if(!clock)return clarify;proposal.clock=clock;}}
  else if(/^(?:no fixed time|untimed|any time)$/i.test(schedule)){proposal.clock=null;}
  else {const clock=normalizeChatClock(schedule);if(!clock)return clarify;proposal.clock=clock;}
 }
 return {kind:'review',request:{title,proposal}};
}
/** The ordinary series transaction remains the authority for source revision,
 * owner and calendar. Refuse incomplete or unreviewable local routine rows. */
export function chatRoutineSource(task:EditableTask,owner:string,today:string,zone:string):ReviewedRoutineSource|null{
 if(task.kind!=='routine'||!task.routineRevision||!uuid.test(task.routineRevision)||task.routineStartDate===undefined)return null;
 const days=normalizeRoutineDays(task.routineDays);if(!days)return null;
 const clock=task.routineScheduleTime!==undefined?task.routineScheduleTime:task.schedule_time??null;
 const source:ReviewedRoutineSource={id:task.task_id,revision:task.routineRevision,start:task.routineStartDate,title:task.title,effort:task.effort,important:task.important,duration:task.duration_min??null,clock,days};
 return validReviewedTaskCreation({owner,id:source.id,day:today,zone,task:{title:source.title,kind:'routine',effort:source.effort,important:source.important,duration:source.duration,clock:source.clock?.slice(0,5)??null,days,series:source}},owner)?source:null;
}
export function matchingRoutineSources(tasks:readonly EditableTask[],title:string,owner:string,today:string,zone:string):ReviewedRoutineSource[]|null{
 const exactRows=tasks.filter(task=>task.kind==='routine'&&exactMoveTitle(task.title)===exactMoveTitle(title));
 if(exactRows.length>12)return null;
 const sources=exactRows.map(task=>chatRoutineSource(task,owner,today,zone));
 if(sources.some(source=>!source)||new Set(exactRows.map(task=>task.task_id)).size!==exactRows.length)return null;
 return (sources as ReviewedRoutineSource[]).sort((a,b)=>a.id.localeCompare(b.id));
}
export function parseLiveRoutineSources(value:unknown,owner:string,today:string,zone:string,title:string):ReviewedRoutineSource[]|null{
 if(!Array.isArray(value)||value.length>500)return null;
 const tasks:EditableTask[]=[];
 for(const row of value){
  if(!row||row.user_id!==owner||row.kind!=='routine'||row.archived_at!==null||typeof row.title!=='string'||!uuid.test(row.id))return null;
  const days=readRoutineDays(row.recurrence);
  // Only the selected exact-name rows need a reviewed edit source.
  if(exactMoveTitle(row.title)!==exactMoveTitle(title))continue;
  if(!days||!(row.schedule_time===null||typeof row.schedule_time==='string')||!(row.duration_min===null||typeof row.duration_min==='number'))return null;
  tasks.push({task_id:row.id,title:row.title,kind:'routine',effort:row.effort,important:row.important,schedule_time:row.schedule_time,routineScheduleTime:row.schedule_time,duration_min:row.duration_min,routineDays:days,routineStartDate:row.routine_start_date,routineRevision:row.offline_revision});
 }
 return matchingRoutineSources(tasks,title,owner,today,zone);
}
export const sameRoutineSources=(a:readonly ReviewedRoutineSource[],b:readonly ReviewedRoutineSource[])=>exact(a,b);
export function editableRoutineSource(source:ReviewedRoutineSource):EditableTask{
 return {task_id:source.id,kind:'routine',title:source.title,effort:source.effort,important:source.important,duration_min:source.duration,schedule_time:source.clock,routineScheduleTime:source.clock,routineDays:[...source.days],routineStartDate:source.start,routineRevision:source.revision};
}
