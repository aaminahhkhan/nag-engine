import {validProjectDate} from './projects';
import {normalizeChatNamedDate,CHAT_NAMED_DATE_SOURCE,hasChatCalendarDateHint} from './chatTimeWords';
import {validReminderTime} from '../notifications/studyReminders';

export type SavedTaskQuery={title:string;start:string;end:string};
export type SavedTaskQueryIntent={kind:'lookup';query:SavedTaskQuery}|{kind:'clarify'};
const shift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const exactTitle=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
export type AgendaSavedTaskRange='all'|'past'|'upcoming'|'date';
/** Ordinary Agenda search uses a literal name fragment and explicitly selected
 * range. Unlike chat, a name ending in date words has no special meaning. */
export function agendaSavedTaskQuery(phrase:string,today:string,range:AgendaSavedTaskRange,day:string):SavedTaskQuery|null{
 if(!validProjectDate(today)||typeof phrase!=='string'||/[\u0000-\u001f\u007f]/.test(phrase))return null;
 const title=phrase.trim().replace(/\s+/g,' ');
 if(title.length<2||title.length>120)return null;
 const low=shift(today,-30),high=shift(today,365);
 if(range==='date')return validProjectDate(day)&&day>=low&&day<=high?{title,start:day,end:day}:null;
 if(range==='all')return {title,start:low,end:high};
 if(range==='past')return {title,start:low,end:shift(today,-1)};
 if(range==='upcoming')return {title,start:today,end:high};
 return null;
}

/** Explicit read only. A statement such as "I finished Read notes" remains
 * the separate reviewed mutation intent. Quoted names keep date words literal. */
export function savedTaskLookupIntent(message:string,today:string):SavedTaskQueryIntent|null{
 const m=/^(?:(find task|look up task|task status)\s*:\s*(.*)|(did i (?:finish|complete|check off)|have i (?:finished|completed))\s+(?:task\s+)?(.*)|when is (?:my )?task\s+(.*))$/i.exec(message.trim().replace(/[?!]+$/,'').trim());
 if(!m)return null;
 if(!validProjectDate(today))return {kind:'clarify'};
 const text=(m[2]??m[4]??m[5]??'').trim();
 let title=text,date:string|undefined;
 const quoted=/^["“](.+?)["”](?:\s+(.*))?$/.exec(text);
 const suffix=new RegExp('^(.+?)\\s+(today|yesterday|tomorrow|on (?:\\d{4}-\\d{2}-\\d{2}|'+CHAT_NAMED_DATE_SOURCE+'))$','i').exec(text);
 if(quoted){title=quoted[1];date=quoted[2];}
 else if(suffix){title=suffix[1];date=suffix[2];}
 else if(hasChatCalendarDateHint(text)||/\bon (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s*$/i.test(text)||/\b(?:last|next|this) (?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s*$/i.test(text)||/\bon\s+\d{1,4}[-/]\d/i.test(text)||/^["“]/.test(text))return {kind:'clarify'};
 title=title.trim().replace(/\s+/g,' ');
 if(!title||title.length>120||/[\r\n;]/.test(text)||/^(?:everything|all tasks|it|that|them|my tasks)$/i.test(title))return {kind:'clarify'};
 if(date){
  const d=date.trim().toLowerCase();
  const day=d==='today'?today:d==='yesterday'?shift(today,-1):d==='tomorrow'?shift(today,1):d.startsWith('on ')?(validProjectDate(d.slice(3))?d.slice(3):normalizeChatNamedDate(d.slice(3))):null;
  if(!day||day<shift(today,-30)||day>shift(today,365))return {kind:'clarify'};
  return {kind:'lookup',query:{title,start:day,end:day}};
 }
 return {kind:'lookup',query:{title,start:m[3]||m[1]?.toLowerCase()==='task status'?today:m[5]?today:shift(today,-30),end:m[3]||m[1]?.toLowerCase()==='task status'?today:shift(today,365)}};
}
export type SavedTaskRow={id:string;task_id:string;day:string;title:string;kind:'routine'|'one_off';status:'pending'|'done'|'skipped';archived:boolean;important:boolean;minutes:number|null;clock:string|null;at:string|null;corrected_status:'pending'|'done'|'skipped'|null;carried_on:string|null};
export type SavedTaskResult={outcome:'found'|'too_many';rows:SavedTaskRow[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const status=(value:unknown)=>value==='pending'||value==='done'||value==='skipped';
export function parseSavedTaskLookup(value:unknown,owner:string,today:string,zone:string,query:SavedTaskQuery,match:'exact'|'contains'='exact'):SavedTaskResult|null{
 if(!value||typeof value!=='object'||!validProjectDate(today)||!owner||!zone||!validProjectDate(query.start)||!validProjectDate(query.end)||query.start<shift(today,-30)||query.end>shift(today,365)||query.end<query.start)return null;
 const r=value as Record<string,unknown>;
 if((match==='contains'&&(r.match!=='contains'||exactTitle(query.title).length<2)||match==='exact'&&r.match!==undefined)||r.owner_id!==owner||r.today!==today||r.zone!==zone||r.title!==query.title||r.start!==query.start||r.end!==query.end||(r.outcome!=='found'&&r.outcome!=='too_many')||!Array.isArray(r.rows)||r.rows.length>24||r.outcome==='too_many'&&r.rows.length)return null;
 const rows:SavedTaskRow[]=[];let previous='';const seen=new Set<string>();
 for(const row of r.rows){
  if(!row||typeof row!=='object'||typeof row.id!=='string'||!uuid.test(row.id)||typeof row.task_id!=='string'||!uuid.test(row.task_id)||seen.has(row.id.toLowerCase())||!validProjectDate(row.day)||row.day<query.start||row.day>query.end||typeof row.title!=='string'||(match==='exact'?exactTitle(row.title)!==exactTitle(query.title):!exactTitle(row.title).includes(exactTitle(query.title)))||
    (row.kind!=='one_off'&&row.kind!=='routine')||!status(row.status)||typeof row.important!=='boolean'||typeof row.archived!=='boolean'||row.archived&&row.day>=today||
    !(row.minutes===null||Number.isInteger(row.minutes)&&row.minutes>=1&&row.minutes<=1440)||
    !(row.clock===null||typeof row.clock==='string'&&validReminderTime(row.clock))||
    !(row.at===null||typeof row.at==='string'&&Number.isFinite(Date.parse(row.at))&&/T/.test(row.at)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(row.at))||
    !(row.corrected_status===null||status(row.corrected_status)&&row.day<today)||
    !(row.carried_on===null||validProjectDate(row.carried_on)&&row.carried_on>row.day))return null;
  const order=row.day+'/'+row.id.toLowerCase();if(order<=previous)return null;
  previous=order;seen.add(row.id.toLowerCase());rows.push(row);
 }
 return {outcome:r.outcome,rows};
}

/** Promise selection may read a saved pending one-off from today's date up
 * to the existing 365-day Agenda horizon. A returned routine projection,
 * settled/archived/changed record is never an eligible one-off target. */
export function eligiblePromiseOneOff(row:SavedTaskRow,today:string):boolean{
 return validProjectDate(today)&&validProjectDate(row.day)&&row.day>=today&&row.day<=shift(today,365)&&row.kind==='one_off'&&row.status==='pending'&&!row.archived&&!row.corrected_status&&!row.carried_on;
}
export function promiseOneOffSearchQuery(phrase:string,today:string,exactDay:string):SavedTaskQuery|null{
 const day=exactDay.trim(),query=agendaSavedTaskQuery(phrase,today,day?'date':'upcoming',day);
 return query&&query.start>=today?query:null;
}
