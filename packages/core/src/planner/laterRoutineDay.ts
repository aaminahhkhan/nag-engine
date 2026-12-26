import {laterAgendaClock,laterAgendaOffset,LATER_PAGE_SIZE} from './laterAgenda';
import {validReminderTime} from '../notifications/studyReminders';

export type LaterRoutineRow={task_id:string;day:string;title:string;effort:number;important:boolean;minutes:number|null;kind:'plan'|'saved'|'exception';occurrence_id:string|null;status:'pending'|'done'|'skipped'|null;clock:string|null;at:string|null};
export type LaterRoutinePage={rows:LaterRoutineRow[];hasMore:boolean;unresolved:number;fingerprint:string};
export type LaterRoutineCursor={id:string;fingerprint:string};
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
