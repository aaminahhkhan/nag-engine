import {progressHistoryDays,type ProgressWindow} from './progressHistory';
import type {EditableTask} from '../home/taskOrdering';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const status=(v:unknown):v is RoutineHistoryStatus=>v==='done'||v==='pending'||v==='skipped';
export type RoutineHistoryStatus='done'|'pending'|'skipped';
export type RoutineHistorySource={id:string;revision:string;title:string};
export type RoutineHistoryDay={day:string;occurrenceId:string|null;status:RoutineHistoryStatus|null;correctedStatus:RoutineHistoryStatus|null};
export type RoutineHistory={owner:string;today:string;zone:string;source:RoutineHistorySource;window:ProgressWindow;days:RoutineHistoryDay[]};
export function routineHistorySource(task:EditableTask):RoutineHistorySource|null{
 return task.kind==='routine'&&uuid.test(task.task_id)&&typeof task.routineRevision==='string'&&uuid.test(task.routineRevision)&&typeof task.title==='string'&&task.title.trim().length>0&&task.title.length<=120?{id:task.task_id,revision:task.routineRevision,title:task.title}:null;
}
export function parseRoutineHistory(value:unknown,owner:string,today:string,zone:string,source:RoutineHistorySource,window:ProgressWindow):RoutineHistory|null{
 if(!value||typeof value!=='object'||!uuid.test(owner)||!uuid.test(source.id)||!uuid.test(source.revision)||!zone)return null;
 const expected=progressHistoryDays(today,window),r=value as Record<string,unknown>;
 if(!expected.length||r.owner_id!==owner||r.today!==today||r.zone!==zone||r.task_id!==source.id||r.revision!==source.revision||r.title!==source.title||r.window_days!==window||!Array.isArray(r.days)||r.days.length!==expected.length)return null;
 const rows:RoutineHistoryDay[]=[],ids=new Set<string>();
 for(let i=0;i<expected.length;i++){
  const row=r.days[i];
  if(!row||typeof row!=='object'||row.day!==expected[i])return null;
  if(row.occurrence_id===null){if(row.status!==null||row.corrected_status!==null)return null;}
  else{
   if(typeof row.occurrence_id!=='string'||!uuid.test(row.occurrence_id)||ids.has(row.occurrence_id.toLowerCase())||!status(row.status)||!(row.corrected_status===null||row.day<today&&status(row.corrected_status)))return null;
   ids.add(row.occurrence_id.toLowerCase());
  }
  rows.push({day:row.day,occurrenceId:row.occurrence_id,status:row.status,correctedStatus:row.corrected_status});
 }
 return {owner,today,zone,source,window,days:rows};
}
export function summarizeRoutineHistory(days:readonly RoutineHistoryDay[]){
 return {done:days.filter(d=>d.status==='done').length,pending:days.filter(d=>d.status==='pending').length,skipped:days.filter(d=>d.status==='skipped').length,noRecord:days.filter(d=>d.status===null).length,corrected:days.filter(d=>d.correctedStatus!==null).length};
}

/** Build the same calendar from bounded exact RLS rows for an archived
 * series. Original occurrence statuses are never replaced by corrections. */
export function parseStoppedRoutineHistory(occurrences:unknown,corrections:unknown,owner:string,today:string,zone:string,source:RoutineHistorySource,window:ProgressWindow):RoutineHistory|null{
 const dates=progressHistoryDays(today,window),byDay=new Map<string,{id:string;status:RoutineHistoryStatus}>(),byId=new Map<string,string>();
 if(!dates.length||!Array.isArray(occurrences)||occurrences.length>dates.length||!Array.isArray(corrections)||corrections.length>500)return null;
 for(const row of occurrences){
  if(!row||row.user_id!==owner||row.task_id!==source.id||typeof row.id!=='string'||!uuid.test(row.id)||!dates.includes(row.occurrence_date)||!status(row.status)||byDay.has(row.occurrence_date)||byId.has(row.id.toLowerCase()))return null;
  byDay.set(row.occurrence_date,{id:row.id,status:row.status});byId.set(row.id.toLowerCase(),row.occurrence_date);
 }
 const latest=new Map<string,{revision:number;reported:RoutineHistoryStatus}>(),seen=new Set<string>();
 for(const row of corrections){
  if(!row||row.user_id!==owner||row.task_id!==source.id||typeof row.occurrence_id!=='string'||!uuid.test(row.occurrence_id)||!Number.isSafeInteger(row.revision)||row.revision<1||!status(row.reported_status))return null;
  const day=byId.get(row.occurrence_id.toLowerCase()),original=day?byDay.get(day):null;
  if(!day||day!==row.source_day||day>=today||!original||row.original_status!==original.status)return null;
  const revisionKey=day+':'+row.revision;if(seen.has(revisionKey))return null;seen.add(revisionKey);
  const previous=latest.get(day);if(!previous||row.revision>previous.revision)latest.set(day,{revision:row.revision,reported:row.reported_status});
 }
 return parseRoutineHistory({owner_id:owner,today,zone,task_id:source.id,revision:source.revision,title:source.title,window_days:window,
  days:dates.map(day=>({day,occurrence_id:byDay.get(day)?.id??null,status:byDay.get(day)?.status??null,corrected_status:latest.get(day)?.reported??null}))},owner,today,zone,source,window);
}
