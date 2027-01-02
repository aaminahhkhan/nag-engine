import {profileDayKey} from '../clock/profileDay';
import type {HomeTaskItem} from '../home/taskOrdering';
import {makeStudyFocusSeed,type StudyFocusSeed} from '../planner/focusSession';
import {validLifeQuestTimezone} from '../planner/onboarding';
import {validProjectDate,type ProjectCard} from '../planner/projects';
import type {StudySession} from '../planner/studyWeek';
import {getTaskReminderTimes} from './taskTiming';
import {studyReminderDate,uniqueWallTimeDate} from './studyReminders';

export type TaskReminderTarget={kind:'task-reminder';owner:string;taskId:string;occurrenceId:string;day:string;zone:string;startsAt:number;atMs:number;beat:1|2};
export type StudyReminderTarget={kind:'study-reminder';owner:string;cardId:string;sessionId:string;atMs:number};
export type PlannerReminderTarget=TaskReminderTarget|StudyReminderTarget;
const id=(value:unknown):value is string=>typeof value==='string'&&value.length>0&&value.length<=140&&!/[\u0000-\u001f\u007f]/.test(value);
const time=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=8640000000000000;
const record=(v:unknown):Record<string,unknown>|null=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;

/** Only exact owner-scoped occurrence identities are actionable. Legacy
 * task-wide alerts still display, but cannot open an unverified task. */
export function parseTaskReminderTarget(raw:unknown):TaskReminderTarget|null{
 const r=record(raw);
 if(!r||r.kind!=='task-reminder'||!id(r.owner)||!id(r.taskId)||!id(r.occurrenceId)||
   typeof r.day!=='string'||!validProjectDate(r.day)||typeof r.zone!=='string'||!validLifeQuestTimezone(r.zone)||
   !time(r.startsAt)||!time(r.atMs)||(r.beat!==1&&r.beat!==2)||
   profileDayKey(new Date(r.startsAt),r.zone)!==r.day||
   (r.beat===1?r.atMs!==r.startsAt:r.atMs<=r.startsAt))return null;
 return {kind:'task-reminder',owner:r.owner,taskId:r.taskId,occurrenceId:r.occurrenceId,day:r.day,zone:r.zone,startsAt:r.startsAt,atMs:r.atMs,beat:r.beat};
}

/** Existing study identifiers already bind the account, card, session and
 * actual alarm instant. Never infer a target from a notification title. */
export function parseStudyReminderIdentifier(identifier:unknown):StudyReminderTarget|null{
 if(typeof identifier!=='string'||!identifier.startsWith('lq-study:')||identifier.length>800)return null;
 try{
  const parts:unknown=JSON.parse(identifier.slice(9));
  if(!Array.isArray(parts)||(parts.length!==4&&parts.length!==5)||!id(parts[0])||!id(parts[1])||!id(parts[2])||!time(parts[3])||(parts.length===5&&!id(parts[4])))return null;
  if(identifier!=='lq-study:'+JSON.stringify(parts))return null;
  return {kind:'study-reminder',owner:parts[0],cardId:parts[1],sessionId:parts[2],atMs:parts[3]};
 }catch{return null;}
}
export function parsePlannerReminderTarget(raw:unknown):PlannerReminderTarget|null{
 const task=parseTaskReminderTarget(raw);if(task)return task;
 const r=record(raw);
 if(!r||r.kind!=='study-reminder'||!id(r.owner)||!id(r.cardId)||!id(r.sessionId)||!time(r.atMs))return null;
 return {kind:'study-reminder',owner:r.owner,cardId:r.cardId,sessionId:r.sessionId,atMs:r.atMs};
}

export function plannerReminderResponse(raw:unknown):{target:PlannerReminderTarget;key:string}|null{
 const response=record(raw),notification=record(response?.notification),request=record(notification?.request),content=record(request?.content);
 if(response?.actionIdentifier!=='expo.modules.notifications.actions.DEFAULT'||typeof request?.identifier!=='string'||!content)return null;
 const identifier=request.identifier;
 const parse=(value:unknown)=>{
  const target=parseTaskReminderTarget(value);
  if(target&&identifier===`task_occurrence:${target.occurrenceId}_beat${target.beat}`)return target;
  return record(value)?.kind==='study-reminder'?parseStudyReminderIdentifier(identifier):null;
 };
 let target=parse(content.data);
 if(!target&&typeof content.dataString==='string'&&content.dataString.length<=4096){
  try{target=parse(JSON.parse(content.dataString));}catch{return null;}
 }
 if(!target)return null;
 // Some Android native callbacks omit notification.date. The exact original
 // target and instant are sufficient to dedupe across those response paths.
 return {target,key:JSON.stringify([identifier,target.owner,target.atMs])};
}

export function plannerReminderFresh(target:PlannerReminderTarget,owner:string,now:Date):boolean{
 const ms=now.getTime();
 return target.owner===owner&&Number.isFinite(ms)&&target.atMs<=ms+60000&&ms-target.atMs<=86400000;
}
export type PlannerReminderReview=
 | {kind:'task';task:HomeTaskItem}
 | {kind:'study';card:ProjectCard;session:StudySession;focus:StudyFocusSeed|null};

/** Review today's exact, still-saved record. Old-day, rescheduled, missing,
 * duplicate or different-owner alerts do not select another row by name. */
export function resolvePlannerReminder(target:PlannerReminderTarget,owner:string,day:string,zone:string,now:Date,
 tasks:readonly HomeTaskItem[],cards:readonly ProjectCard[]):PlannerReminderReview|null{
 if(!parsePlannerReminderTarget(target)||!plannerReminderFresh(target,owner,now)||profileDayKey(now,zone)!==day)return null;
 if(target.kind==='task-reminder'){
  if(target.day!==day||target.zone!==zone)return null;
  const rows=tasks.filter(t=>t.id===target.occurrenceId&&t.task_id===target.taskId&&t.occurrence_date===day);
  if(rows.length!==1)return null;
  const task=rows[0];
  if(!task.scheduled_at||!task.schedule_time)return null;
  const starts=uniqueWallTimeDate(day,task.schedule_time.slice(0,5),zone)?.getTime();
  const timing=getTaskReminderTimes(task.scheduled_at,task.duration_min);
  if(!timing||timing.startsAt!==target.startsAt||starts!==target.startsAt||
     target.atMs!==(target.beat===1?timing.startsAt:timing.checkInAt))return null;
  return {kind:'task',task};
 }
 const matches=cards.filter(card=>card.id===target.cardId&&card.kind==='exam'&&!card.archived&&!card.completed);
 if(matches.length!==1)return null;
 const card=matches[0],sessions=card.studyPlan?.sessions.filter(session=>session.id===target.sessionId&&session.day===day)??[];
 if(sessions.length!==1)return null;
 const session=sessions[0];
 if(!session.reminderTime||(session.plannedTime&&session.plannedTime!==session.reminderTime)||
  (session.plannedTime?uniqueWallTimeDate:studyReminderDate)(day,session.reminderTime,zone)?.getTime()!==target.atMs)return null;
 return {kind:'study',card,session,focus:makeStudyFocusSeed(owner,day,zone,card,session)};
}
