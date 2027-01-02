import {laterAgendaClock,laterAgendaOffset,LATER_PAGE_SIZE} from './laterAgenda';
import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';

export type LaterRoutineRow={task_id:string;day:string;title:string;effort:number;important:boolean;minutes:number|null;kind:'plan'|'saved'|'exception';occurrence_id:string|null;status:'pending'|'done'|'skipped'|null;clock:string|null;at:string|null;end_at?:string};
export type LaterRoutinePage={rows:LaterRoutineRow[];hasMore:boolean;unresolved:number;fingerprint:string};
export type LaterRoutineCursor={id:string;fingerprint:string};
export type LaterRoutineContinuationCursor=LaterRoutineCursor&{day:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=/^[0-9a-f]{32}$/;
function rowValid(v:unknown,day:string):v is LaterRoutineRow{
 if(!v||typeof v!=='object')return false;
 const r=v as LaterRoutineRow;
 return typeof r.task_id==='string'&&uuid.test(r.task_id)&&r.day===day
  &&typeof r.title==='string'&&r.title.trim().length>0&&Number.isInteger(r.effort)&&r.effort>=1&&r.effort<=5&&typeof r.important==='boolean'
  &&(r.minutes===null||Number.isInteger(r.minutes)&&r.minutes>=1&&r.minutes<=1440)
  &&(r.clock===null||typeof r.clock==='string'&&(validReminderTime(r.clock)||r.clock==='24:00'))
  &&(r.at===null||typeof r.at==='string'&&Number.isFinite(Date.parse(r.at))&&/T/.test(r.at)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(r.at))
  &&(r.kind==='plan'?r.occurrence_id===null&&r.status===null&&(r.clock!==null||r.at===null):['saved','exception'].includes(r.kind)&&typeof r.occurrence_id==='string'&&uuid.test(r.occurrence_id)&&['pending','done','skipped'].includes(r.status??''));
}
export function parseLaterRoutineDay(value:unknown,owner:string,today:string,zone:string,day:string,after:LaterRoutineCursor|null):LaterRoutinePage|null{
 if(!value||typeof value!=='object'||laterAgendaOffset(today,day)===null)return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||r.zone!==zone||r.today!==today||r.day!==day||r.after_id!==(after?.id??null)
 ||typeof r.fingerprint!=='string'||!hash.test(r.fingerprint)||after&&after.fingerprint!==r.fingerprint
 ||typeof r.unresolved!=='number'||!Number.isSafeInteger(r.unresolved)||r.unresolved<0
 ||typeof r.has_more!=='boolean'||!Array.isArray(r.rows)||r.rows.length>LATER_PAGE_SIZE||(r.has_more&&r.rows.length!==LATER_PAGE_SIZE))return null;
 const rows:LaterRoutineRow[]=[];let previous=after?.id.toLowerCase()??'';
 for(const row of r.rows){if(!rowValid(row,day)||row.task_id.toLowerCase()<=previous)return null;rows.push(row);previous=row.task_id.toLowerCase();}
 return {rows,hasMore:r.has_more,unresolved:r.unresolved,fingerprint:r.fingerprint};
}
// Keep projected plans visually distinct from saved status. A missing,
// ambiguous or inconsistent wall clock is never an invented alarm.
export const laterRoutineClock=(row:LaterRoutineRow,zone:string)=>row.clock==='24:00'?'Time needs review · no alarm':laterAgendaClock(row,zone);

/** Previous-date continuations are separate from starts on the chosen date.
 * Require a complete elapsed interval, exact source date/time and scoped page.
 * A saved skipped occurrence is never presented as occupied time. */
export function parseLaterRoutineContinuations(value:unknown,owner:string,today:string,zone:string,day:string,after:LaterRoutineContinuationCursor|null):LaterRoutinePage|null{
 if(!value||typeof value!=='object'||laterAgendaOffset(today,day)===null)return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||r.zone!==zone||r.today!==today||r.day!==day||r.after_id!==(after?.id??null)||r.after_day!==(after?.day??null)
 ||typeof r.fingerprint!=='string'||!hash.test(r.fingerprint)||after&&after.fingerprint!==r.fingerprint
 ||typeof r.unresolved!=='number'||!Number.isSafeInteger(r.unresolved)||r.unresolved<0
 ||typeof r.has_more!=='boolean'||!Array.isArray(r.rows)||r.rows.length>LATER_PAGE_SIZE||(r.has_more&&r.rows.length!==LATER_PAGE_SIZE))return null;
 const prior=[-2,-1].map(n=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10));
 const boundary=uniqueWallTimeDate(day,'00:00',zone)?.getTime();
 const rows:LaterRoutineRow[]=[];let previous=after?after.day+':'+after.id.toLowerCase():'';
 for(const row of r.rows){
  if(!row||!prior.includes(row.day)||!rowValid(row,row.day)||row.status==='skipped'||!row.clock||!row.at||row.minutes===null
   ||typeof row.end_at!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/.test(row.end_at)||boundary===undefined
   ||laterRoutineClock(row,zone)!==row.clock)return null;
  const start=Date.parse(row.at),end=Date.parse(row.end_at);
  if(!Number.isFinite(end)||end-start!==row.minutes*60_000||start>=boundary||end<=boundary
   ||profileDayKey(new Date(start),zone)!==row.day||row.day+':'+row.task_id.toLowerCase()<=previous)return null;
  rows.push(row);previous=row.day+':'+row.task_id.toLowerCase();
 }
 return {rows,hasMore:r.has_more,unresolved:r.unresolved,fingerprint:r.fingerprint};
}
export function laterRoutineEnd(row:LaterRoutineRow,zone:string):{day:string;clock:string}|null{
 if(!row.end_at)return null;
 try{
  const at=new Date(row.end_at),day=profileDayKey(at,zone);
  if(!day)return null;
  return {day,clock:new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(at)};
 }catch{return null;}
}

/** One-offs are saved occurrences only; a projected plan is invalid here. */
export function parseLaterOneOffContinuations(value:unknown,owner:string,today:string,zone:string,day:string,after:LaterRoutineContinuationCursor|null):LaterRoutinePage|null{
 const page=parseLaterRoutineContinuations(value,owner,today,zone,day,after);
 return page&&page.rows.every(row=>row.kind!=='plan')?page:null;
}
