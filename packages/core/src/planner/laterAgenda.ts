import {validProjectDate} from './projects';
import {validReminderTime} from '../notifications/studyReminders';
export const LATER_PAGE_SIZE=20;
export type LaterAgendaWindow={start:string;end:string};
export type LaterAgendaCursor={day:string;id:string};
export type LaterAgendaRow={id:string;task_id:string;day:string;title:string;effort:number;important:boolean;minutes:number|null;status:'pending'|'done'|'skipped';clock:string|null;at:string|null};
export type LaterAgendaPage={rows:LaterAgendaRow[];hasMore:boolean};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const shift=(date:string,n:number)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export function laterAgendaWindow(today:string,offset:number,singleDay=false):LaterAgendaWindow|null{
 if(!validProjectDate(today)||!Number.isInteger(offset)||offset<7||offset>365)return null;
 return {start:shift(today,offset),end:shift(today,singleDay?offset:Math.min(365,offset+29))};
}
export function laterAgendaOffset(today:string,start:string):number|null{
 if(!validProjectDate(today)||!validProjectDate(start))return null;
 const offset=(Date.parse(start+'T00:00Z')-Date.parse(today+'T00:00Z'))/86400000;
 return Number.isInteger(offset)&&offset>=7&&offset<=365?offset:null;
}
/** A Chat navigation request is a private, calendar-bound view seed only.
 * It never carries task contents or makes a save. */
export type LaterAgendaSeed={owner:string;today:string;zone:string;date:string;includeCards?:boolean};
export function verifiedLaterAgendaSeed(seed:LaterAgendaSeed|undefined,owner:string,today:string,zone:string):number|null{
 if(!seed||!owner||!zone||seed.owner!==owner||seed.today!==today||seed.zone!==zone)return null;
 return laterAgendaOffset(today,seed.date);
}
function isRow(value:unknown,range:LaterAgendaWindow):value is LaterAgendaRow{
 if(!value||typeof value!=='object')return false;
 const r=value as LaterAgendaRow;
 return typeof r.id==='string'&&uuid.test(r.id)&&typeof r.task_id==='string'&&uuid.test(r.task_id)
  &&typeof r.day==='string'&&validProjectDate(r.day)&&r.day>=range.start&&r.day<=range.end
  &&typeof r.title==='string'&&r.title.trim().length>0&&Number.isInteger(r.effort)&&r.effort>=1&&r.effort<=5&&typeof r.important==='boolean'
  &&(r.minutes===null||Number.isInteger(r.minutes)&&r.minutes>=1&&r.minutes<=1440)
  &&['pending','done','skipped'].includes(r.status)
  &&(r.clock===null||typeof r.clock==='string'&&validReminderTime(r.clock))
  &&(r.at===null||typeof r.at==='string'&&Number.isFinite(Date.parse(r.at))&&/T/.test(r.at)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(r.at));
}
const compare=(a:LaterAgendaCursor,b:LaterAgendaCursor)=>a.day===b.day?a.id.toLowerCase().localeCompare(b.id.toLowerCase(),'en'):a.day.localeCompare(b.day,'en');
export function parseLaterAgendaPage(value:unknown,owner:string,today:string,zone:string,range:LaterAgendaWindow,after:LaterAgendaCursor|null):LaterAgendaPage|null{
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||r.today!==today||r.zone!==zone||r.start!==range.start||r.end!==range.end||r.after_day!==(after?.day??null)||r.after_id!==(after?.id??null)
  ||typeof r.has_more!=='boolean'||!Array.isArray(r.rows)||r.rows.length>LATER_PAGE_SIZE||(r.has_more&&r.rows.length!==LATER_PAGE_SIZE))return null;
 const rows:LaterAgendaRow[]=[];let previous=after;
 for(const row of r.rows){if(!isRow(row,range)||previous&&compare(previous,row)>=0)return null;rows.push(row);previous=row;}
 return {rows,hasMore:r.has_more};
}
export function laterAgendaClock(row:Pick<LaterAgendaRow,'at'|'clock'|'day'>,zone:string):string{
 if(!row.at)return row.clock?'Time needs review · no alarm':'Any time';
 try{
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(row.at));
  const get=(key:string)=>parts.find(p=>p.type===key)?.value??'';
  const day=get('year')+'-'+get('month')+'-'+get('day'),clock=get('hour')+':'+get('minute');
  return day!==row.day||row.clock&&clock!==row.clock||!validReminderTime(clock)?'Time needs review · no alarm':clock;
 }catch{return 'Time needs review · no alarm';}
}
