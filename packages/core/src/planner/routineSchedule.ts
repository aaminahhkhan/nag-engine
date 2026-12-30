import {validProjectDate} from './projects';
import {normalizeRoutineDays} from './routineDays';
import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';
import {validLifeQuestTimezone} from './onboarding';
import {routineHistorySource,type RoutineHistorySource,type RoutineHistoryStatus} from './routineHistory';
import type {ProgressWindow} from './progressHistory';
import type {EditableTask} from '../home/taskOrdering';

export type RoutineScheduleSource=RoutineHistorySource&{startDay:string|null;days:number[]|null;clock:string|null;minutes:number|null};
export type RoutineScheduleKind='saved'|'planned'|'off'|'before'|'closed'|'review';
export type RoutineScheduleDay={day:string;kind:RoutineScheduleKind;occurrenceId:string|null;status:RoutineHistoryStatus|null;clock:string|null;clockNeedsReview:boolean;clockUnverified:boolean;override:boolean};
export type RoutineSchedule={owner:string;today:string;zone:string;source:RoutineScheduleSource;window:ProgressWindow;days:RoutineScheduleDay[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validStatus=(value:unknown):value is RoutineHistoryStatus=>value==='done'||value==='pending'||value==='skipped';
// PostgreSQL returns time as HH:mm:ss. Do not silently round a nonzero
// seconds value into a different clock; 24:00 is unresolved as a start time.
function clockValue(v:unknown):string|null|undefined{
 if(v===null||v===undefined)return null;
 if(typeof v!=='string')return undefined;
 if(/^([01]\d|2[0-4]):[0-5]\d(?::00(?:\.0+)?)?$/.test(v))return v.slice(0,5);
 // Preserve a known non-minute-aligned database clock as unresolved.
 if(/^([01]\d|2[0-4]):[0-5]\d:[0-5]\d(?:\.\d+)?$/.test(v))return v;
 return undefined;
}
const startDate=(v:unknown)=>v===null||v===undefined?null:typeof v==='string'&&validProjectDate(v)?v:undefined;
const duration=(v:unknown)=>v===null||v===undefined?null:typeof v==='number'&&Number.isInteger(v)&&v>0&&v<=1440?v:undefined;
export function routineScheduleSource(task:EditableTask):RoutineScheduleSource|null{
 const original=routineHistorySource(task),startDay=startDate(task.routineStartDate),clock=clockValue(task.routineScheduleTime??task.schedule_time),minutes=duration(task.duration_min);
 if(!original||startDay===undefined||clock===undefined||minutes===undefined)return null;
 return {...original,startDay,days:normalizeRoutineDays(task.routineDays),clock,minutes};
}
export function routineScheduleDates(today:string,window:ProgressWindow):string[]{
 if(!validProjectDate(today)||![7,14,30].includes(window))return [];
 return Array.from({length:window},(_,i)=>new Date(Date.parse(today+'T00:00:00Z')+i*86400000).toISOString().slice(0,10));
}
export function parseRoutineSchedule(value:unknown,owner:string,today:string,zone:string,source:RoutineScheduleSource,window:ProgressWindow):RoutineSchedule|null{
 const dates=routineScheduleDates(today,window);
 if(!dates.length||!value||typeof value!=='object'||!uuid.test(owner)||!uuid.test(source.id)||!uuid.test(source.revision)||!validLifeQuestTimezone(zone))return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||r.zone!==zone||r.today!==today||r.task_id!==source.id||r.revision!==source.revision||r.title!==source.title||r.window_days!==window||
  !Object.hasOwn(r,'start_day')||!Object.hasOwn(r,'repeat_days')||!Object.hasOwn(r,'base_clock')||!Object.hasOwn(r,'minutes')||
  startDate(r.start_day)!==source.startDay||JSON.stringify(normalizeRoutineDays(r.repeat_days))!==JSON.stringify(source.days)||clockValue(r.base_clock)!==source.clock||duration(r.minutes)!==source.minutes||
  !Array.isArray(r.days)||r.days.length!==dates.length)return null;
 const rows:RoutineScheduleDay[]=[],seen=new Set<string>();
 for(let i=0;i<dates.length;i++){
  const d=r.days[i],day=dates[i];
  if(!d||typeof d!=='object'||d.day!==day||typeof d.closed!=='boolean')return null;
  let kind:RoutineScheduleKind,clock:string|null=null,clockNeedsReview=false,override=false;
  if(d.occurrence_id!==null){
   if(typeof d.occurrence_id!=='string'||!uuid.test(d.occurrence_id)||seen.has(d.occurrence_id.toLowerCase())||!validStatus(d.status)||typeof d.clock_override!=='boolean'||
    !Object.hasOwn(d,'planned_clock')||!(d.scheduled_at===null||typeof d.scheduled_at==='string'&&Number.isFinite(Date.parse(d.scheduled_at))&&/(Z|[+-]\d{2}:\d{2})$/.test(d.scheduled_at)))return null;
   const saved=clockValue(d.planned_clock);if(saved===undefined)return null;
   seen.add(d.occurrence_id.toLowerCase());kind='saved';clock=saved;override=d.clock_override;
   if(clock!==null){const expected=validReminderTime(clock)?uniqueWallTimeDate(day,clock,zone):null;
    clockNeedsReview=!expected||!d.scheduled_at||Date.parse(d.scheduled_at)!==expected.getTime();
   }else if(d.scheduled_at!==null)clockNeedsReview=true;
  }else{
   if(d.status!==null||d.planned_clock!==null||d.scheduled_at!==null||d.clock_override!==null)return null;
   if(d.closed)kind='closed';
   else if(!source.startDay||!source.days)kind='review';
   else if(day<source.startDay)kind='before';
   else if(source.days.includes(new Date(day+'T00:00:00Z').getUTCDay()||7)){
    kind='planned';clock=source.clock;clockNeedsReview=clock!==null&&(!validReminderTime(clock)||!uniqueWallTimeDate(day,clock,zone));
   }else kind='off';
  }
  rows.push({day,kind,occurrenceId:d.occurrence_id,status:d.status,clock,clockUnverified:clockNeedsReview,clockNeedsReview:clockNeedsReview&&(kind==='planned'||d.status==='pending'),override});
 }
 return {owner,today,zone,source,window,days:rows};
}
export function summarizeRoutineSchedule(rows:readonly RoutineScheduleDay[]){
 return {saved:rows.filter(d=>d.kind==='saved').length,planned:rows.filter(d=>d.kind==='planned').length,
  notScheduled:rows.filter(d=>d.kind==='off'||d.kind==='before').length,closed:rows.filter(d=>d.kind==='closed').length,
  needsReview:rows.filter(d=>d.kind==='review'||d.clockNeedsReview).length};
}
