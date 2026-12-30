import {profileDayKey} from '../clock/profileDay';
import type {HomeTaskItem} from '../home/taskOrdering';
import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import {parseTaskMoveRequest} from './taskMove';
import type {ChatMoveDestination} from './chatMoveLookup';
import {resolveChatMoveDestination} from './chatMoveLookup';
import type {SavedTaskRow} from './chatSavedTaskLookup';
import type {OneOffEditSource} from './reviewedOneOffEdit';
import {validOfflineStatusRequest,type OfflineStatusRequest} from './offlineTaskStatus';

export type TaskReferenceScope={owner:string;day:string;zone:string;serial:number};
export type TaskReference={scope:TaskReferenceScope;row:SavedTaskRow;at:number};
export type TaskReferenceFollowup={kind:'status';desired:'done'|'pending'}|{kind:'move';destination:ChatMoveDestination}|{kind:'clarify'};
export const TASK_REFERENCE_MS=120_000;
const referent='(?:it|that task|this task|that one|this one|the selected task)';
/** Only a complete, explicit reference action. Generic yes/done and quoted
 * literal task names are never interpreted as contextual commands. */
export function taskReferenceFollowup(message:string,today:string):TaskReferenceFollowup|null{
 if(/[;\r\n]/.test(message))return null;
 const text=message.trim().replace(/[.!?]+$/,'').trim();
 const normal=text.toLowerCase().replace(/\s+/g,' ');
 const status=new RegExp('^(?:please )?(?:mark |check off )'+referent+'(?: (?:as )?(done|complete|completed|pending|unfinished))?$').exec(normal);
 if(status){
  if(normal.includes('check off'))return !status[1]||['done','complete','completed'].includes(status[1])?{kind:'status',desired:'done'}:{kind:'clarify'};
  if(!status[1])return {kind:'clarify'};
  return {kind:'status',desired:['pending','unfinished'].includes(status[1])?'pending':'done'};
 }
 if(new RegExp('^(?:i finished|i completed|i have finished|i have completed) '+referent+'$').test(normal))return {kind:'status',desired:'done'};
 if(new RegExp('^(?:please )?undo(?: completion of)? '+referent+'$').test(normal)||/^(?:please )?undo (?:that|this) completion$/.test(normal))return {kind:'status',desired:'pending'};
 const move=new RegExp('^(?:please )?(?:move|reschedule) '+referent+'(?: |$)').exec(normal);
 if(move){
  // The ordinary date parser handles the supported exact date and clock
  // vocabulary; no implicit dates or chained actions in this reference path.
  const tail=normal.slice(move[0].length).trim();
  if(tail&&!tail.startsWith('to '))return {kind:'clarify'};
  const parsed=parseTaskMoveRequest('move "Selected reference"'+(tail?' '+tail:''));
  if(!parsed||tail&&!parsed.day)return {kind:'clarify'};
  const destination=resolveChatMoveDestination(parsed,today);
  return destination?{kind:'move',destination}:{kind:'clarify'};
 }
 if(new RegExp('^(?:please )?(?:mark|check off|move|reschedule|undo) '+referent+'(?: |$)').test(normal))return {kind:'clarify'};
 return null;
}
const clock=(v:string|null|undefined)=>v?.slice(0,5)??null;
const instant=(v:string|null|undefined)=>v?Date.parse(v):null;
const eligible=(r:SavedTaskRow)=>!!r.id&&!!r.task_id&&!r.archived&&!r.corrected_status&&!r.carried_on&&(r.status==='pending'||r.status==='done');
/** Only a currently selected row from a verified lookup may be referenced.
 * Scope/age are never hydrated from chat history. */
export function makeTaskReference(scope:TaskReferenceScope,row:SavedTaskRow,now:number):TaskReference|null{
 if(!scope.owner||!validProjectDate(scope.day)||!validLifeQuestTimezone(scope.zone)||!Number.isSafeInteger(scope.serial)||scope.serial<1||!Number.isFinite(now)||profileDayKey(new Date(now),scope.zone)!==scope.day||!eligible(row)||row.day<scope.day)return null;
 return {scope:{...scope},row:{...row},at:now};
}
export function taskReferenceCurrent(ref:TaskReference|null,scope:TaskReferenceScope,now:number):ref is TaskReference{
 return !!ref&&ref.scope.owner===scope.owner&&ref.scope.day===scope.day&&ref.scope.zone===scope.zone&&ref.scope.serial===scope.serial&&Number.isFinite(now)&&now>=ref.at&&now-ref.at<=TASK_REFERENCE_MS&&profileDayKey(new Date(now),scope.zone)===scope.day&&eligible(ref.row);
}
/** A number beside two visually identical rows doesn't establish which
 * occurrence the user means. Leave those results read-only. */
export function distinguishableTaskReference(row:SavedTaskRow,rows:readonly SavedTaskRow[]):boolean{
 return rows.filter(other=>other.title===row.title&&other.day===row.day&&other.kind===row.kind&&other.status===row.status&&other.archived===row.archived&&other.important===row.important&&other.minutes===row.minutes&&other.clock===row.clock&&other.corrected_status===row.corrected_status&&other.carried_on===row.carried_on).length===1;
}
export function sameTaskReferenceRow(a:SavedTaskRow,b:SavedTaskRow):boolean{
 return a.id===b.id&&a.task_id===b.task_id&&a.day===b.day&&a.title===b.title&&a.kind===b.kind&&a.status===b.status&&a.archived===b.archived&&a.important===b.important&&a.minutes===b.minutes&&a.clock===b.clock&&instant(a.at)===instant(b.at)&&a.corrected_status===b.corrected_status&&a.carried_on===b.carried_on;
}
/** Status references apply to today's actual pending/done Home occurrence.
 * Duplicate names are harmless because the exact selected ID is retained. */
export function referencedTodayTask(row:SavedTaskRow,tasks:readonly HomeTaskItem[],today:string):HomeTaskItem|null{
 if(!eligible(row)||row.day!==today)return null;
 const hits=tasks.filter(t=>t.id===row.id);
 if(hits.length!==1)return null;
 const t=hits[0];
 return t.task_id===row.task_id&&t.title===row.title&&t.occurrence_date===row.day&&t.kind===row.kind&&t.status===row.status&&t.important===row.important&&(t.duration_min??null)===row.minutes&&clock(t.schedule_time)===clock(row.clock)&&instant(t.scheduled_at)===instant(row.at)?t:null;
}
/** Move reference applies to one exact pending, nonarchived one-off. Fresh
 * canonical editor source contains other live fields for explicit review. */
export function matchesReferencedMove(row:SavedTaskRow,source:OneOffEditSource):boolean{
 return eligible(row)&&row.kind==='one_off'&&row.status==='pending'&&source.status==='pending'&&source.id===row.id&&source.task_id===row.task_id&&source.day===row.day&&source.title===row.title&&source.important===row.important&&source.minutes===row.minutes&&clock(source.clock)===clock(row.clock)&&instant(source.at)===instant(row.at);
}

/** Reuse the existing read-only exact status-check contract. Its fresh
 * revision check includes task metadata not shown in the lookup row. The
 * normal canonical status action remains the only mutation path. */
export function referenceStatusCheckRequest(task:HomeTaskItem,scope:TaskReferenceScope,desired:'done'|'pending',id:string):OfflineStatusRequest|null{
 if(task.occurrence_date!==scope.day||task.status==='skipped'||!task.taskRevision||!task.occurrenceRevision)return null;
 const r:OfflineStatusRequest={owner_id:scope.owner,request_id:id,day:scope.day,zone:scope.zone,desired,source:{id:task.id,task_id:task.task_id,title:task.title,day:task.occurrence_date,status:task.status,clock:task.schedule_time??null,at:task.scheduled_at??null,minutes:task.duration_min??null,task_revision:task.taskRevision,occurrence_revision:task.occurrenceRevision}};
 return validOfflineStatusRequest(r,scope.owner)?r:null;
}
