import type {EditableTask} from '../home/taskOrdering';
import {exactMoveTitle} from './chatMoveLookup';
import {routineScheduleSource,type RoutineScheduleSource} from './routineSchedule';
import {readRoutineDays} from './routineDays';
import type {ProgressWindow} from './progressHistory';

export type RoutineCalendarQuery={title:string;mode:'schedule'|'history'|'overview'|'stopped';window:ProgressWindow};
export type RoutineCalendarSeed={owner:string;day:string;zone:string;query:RoutineCalendarQuery};
export type RoutineCalendarCandidate={source:RoutineScheduleSource;effort:number;important:boolean;archivedAt?:string};
type Intent={kind:'read';query:RoutineCalendarQuery}|{kind:'clarify'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Explicit read-only commands. An unsupported period is a clarification,
 * never a new task or an edit. A quoted name can contain date-like words. */
export function routineCalendarIntent(message:string):Intent|null{
 const text=message.trim(),clarify={kind:'clarify'} as const;
 // A whole active-routine review is distinct from a named routine. Never
 // interpret the period as a task title or silently turn a week into 7 dates.
 // Stopped history is explicitly separate. Never infer future dates.
 const stopped=/^(?:(?:please\s+)?(?:show(?:\s+me)?|open|view|check|review)\s+(?:(?:my|all(?: my)?)\s+)?)?(?:stopped|archived|ended)\s+(?:routine|habit)s?\s+(?:progress|history)(?:\s+(?:in |for |over |during )?(?:the )?((?:last|past|next) .+|this (?:calendar )?week|last week|\d+ days?))?[.!?]?$/i.exec(text);
 if(stopped){
  const period=stopped[1]?.trim().replace(/[.!?]+$/,'').toLowerCase();
  if(!period)return {kind:'read',query:{title:'',mode:'stopped',window:7}};
  const parsed=/^(?:last |past )?(7|14|30|seven|fourteen|thirty) days?$/.exec(period);
  if(!parsed)return clarify;
  const word:Record<string,ProgressWindow>={seven:7,fourteen:14,thirty:30};
  return {kind:'read',query:{title:'',mode:'stopped',window:word[parsed[1]]??Number(parsed[1]) as ProgressWindow}};
 }
 const namedStopped=/^(?:please\s+)?(?:(?:show(?:\s+me)?|open|view|check|review)\s+)?(?:my\s+)?(?:stopped|archived|ended)\s+routine\s+history\s*:\s*(.+)$/i.exec(text);
 if(namedStopped){
  const result=routineCalendarIntent('Routine history: '+namedStopped[1]);
  return result?.kind==='read'&&result.query.mode==='history'?{kind:'read',query:{...result.query,mode:'stopped'}}:clarify;
 }
 const overview=/^(?:(?:please\s+)?(?:show(?:\s+me)?|open|view|check|review)\s+(?:(?:my|all(?: my)?)\s+)?(?:routine|habit)\s+(?:progress|history)|(?:how did my (?:routines|habits) go|how (?:are|were) my (?:routines|habits) doing|how did i do with my (?:routines|habits))|(?:all (?:my )?(?:routine|habit) (?:progress|history)|routine progress))(?:\s+(?:in |for |over |during )?(?:the )?((?:last|past|next) .+|this (?:calendar )?week|last week|\d+ days?))?[.!?]?$/i.exec(text);
 if(overview){
  const period=overview[1]?.trim().replace(/[.!?]+$/,'').toLowerCase();
  if(!period)return {kind:'read',query:{title:'',mode:'overview',window:7}};
  const parsed=/^(?:last |past )?(7|14|30|seven|fourteen|thirty) days?$/.exec(period);
  if(!parsed)return clarify;
  const word:Record<string,ProgressWindow>={seven:7,fourteen:14,thirty:30};
  return {kind:'read',query:{title:'',mode:'overview',window:word[parsed[1]]??Number(parsed[1]) as ProgressWindow}};
 }

 const a=/^(?:please\s+)?(?:(?:show(?:\s+me)?|open|view|check)\s+(?:my\s+)?(?:the\s+)?)?routine\s+(calendar|schedule|history)\b\s*(?:for\s+(?:my\s+)?)?:?\s*(.*)$/i.exec(text);
 const b=a?null:/^(?:please\s+)?(?:show(?:\s+me)?|open|view|check)\s+(?:the\s+)?(calendar|schedule|history)\s+(?:for|of)\s+(?:my\s+)?routine\b\s*:?\s*(.*)$/i.exec(text);
 const m=a??b;if(!m)return null;
 const mode=m[1].toLowerCase()==='history'?'history':'schedule';
 let body=m[2].trim(),window:ProgressWindow=7;
 if(!body||/[;\r\n]/.test(body))return clarify;
 const range=/\s*(?:\|\s*|for\s+(?:the\s+)?(?:(last|next|past)\s+)?)(\d+)\s+days?[.!?]?$/i.exec(body);
 if(range){
  const n=Number(range[2]),direction=range[1]?.toLowerCase();
  if(![7,14,30].includes(n)||direction&&(mode==='history'?direction==='next':direction!=='next'))return clarify;
  body=body.slice(0,range.index).trim();window=n as ProgressWindow;
 }
 if(/\|/.test(body))return clarify;
 const quoted=/^["“]([^"”]+)["”]$/.exec(body);
 const title=(quoted?quoted[1]:body.replace(/[.?!]$/,'')).trim();
 if(!title||title.length>120||/["“”]/.test(title)||(!quoted&&/\sfor\s+(?:the\s+)?(?:last|next|past)\b/i.test(title)))return clarify;
 return {kind:'read',query:{title,mode,window}};
}
/** Source is exactly the existing routine reader's source, not the edit
 * transaction (an unresolved repeat pattern can still show saved records). */
export function matchingRoutineCalendarSources(tasks:readonly EditableTask[],title:string|null):RoutineCalendarCandidate[]|null{
 const found=tasks.filter(t=>t.kind==='routine'&&(title===null||exactMoveTitle(t.title)===exactMoveTitle(title)));
 if(found.length>(title===null?500:12)||new Set(found.map(t=>t.task_id.toLowerCase())).size!==found.length)return null;
 const rows:RoutineCalendarCandidate[]=[];
 for(const task of found){
  const source=routineScheduleSource(task);
  if(!source||!Number.isInteger(task.effort)||task.effort<1||task.effort>5||typeof task.important!=='boolean')return null;
  rows.push({source,effort:task.effort,important:task.important});
 }
 return rows.sort((a,b)=>(title===null?a.source.title.localeCompare(b.source.title):0)||a.source.id.localeCompare(b.source.id));
}
export function parseLiveRoutineCalendarSources(value:unknown,owner:string,title:string|null):RoutineCalendarCandidate[]|null{
 if(!uuid.test(owner)||!Array.isArray(value)||value.length>500)return null;
 const tasks:EditableTask[]=[],seen=new Set<string>();
 for(const row of value){
  if(!row||row.user_id!==owner||row.kind!=='routine'||row.archived_at!==null||typeof row.title!=='string'||!uuid.test(row.id)||seen.has(row.id.toLowerCase()))return null;
  seen.add(row.id.toLowerCase());
  if(title!==null&&exactMoveTitle(row.title)!==exactMoveTitle(title))continue;
  if(!(row.schedule_time===null||typeof row.schedule_time==='string')||!(row.duration_min===null||typeof row.duration_min==='number')||
     !(row.routine_start_date===null||typeof row.routine_start_date==='string')||typeof row.offline_revision!=='string'||!Object.hasOwn(row,'recurrence'))return null;
  tasks.push({task_id:row.id,title:row.title,kind:'routine',effort:row.effort,important:row.important,schedule_time:row.schedule_time,routineScheduleTime:row.schedule_time,duration_min:row.duration_min,routineDays:readRoutineDays(row.recurrence),routineStartDate:row.routine_start_date,routineRevision:row.offline_revision});
 }
 return matchingRoutineCalendarSources(tasks,title);
}
export const sameRoutineCalendarSources=(a:readonly RoutineCalendarCandidate[],b:readonly RoutineCalendarCandidate[])=>JSON.stringify(a)===JSON.stringify(b);
/** Do not offer opaque row IDs as a choice when everything the user can
 * recognize is the same. The ordinary exact routine list remains available. */
export function routineCalendarChoicesDistinct(rows:readonly RoutineCalendarCandidate[]):boolean{
 const identities=rows.map(({source,effort,important})=>JSON.stringify([source.startDay,source.days,source.clock,source.minutes,effort,important]));
 return new Set(identities).size===identities.length;
}

/** Archive metadata is part of the exact source identity. Every returned
 * row is validated before filtering by name, even if it won't be shown. */
export function parseStoppedRoutineCalendarSources(value:unknown,owner:string,title:string|null):RoutineCalendarCandidate[]|null{
 if(!Array.isArray(value)||value.length>500)return null;
 const archives=new Map<string,string>();
 for(const row of value){
  if(!row||typeof row.id!=='string'||typeof row.archived_at!=='string'||!/(Z|[+-]\d{2}:\d{2})$/.test(row.archived_at)||!Number.isFinite(Date.parse(row.archived_at))||archives.has(row.id))return null;
  archives.set(row.id,row.archived_at);
 }
 // Validate all rows, not only the named subset.
 const all=parseLiveRoutineCalendarSources(value.map(row=>({...row,archived_at:null})),owner,null);
 if(!all)return null;
 return all.filter(row=>title===null||exactMoveTitle(row.source.title)===exactMoveTitle(title)).map(row=>({...row,archivedAt:archives.get(row.source.id)!}));
}
