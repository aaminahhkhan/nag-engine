import {validOfflineStatusSource,type OfflineStatusSource} from './offlineTaskStatus';
import {validLifeQuestTimezone} from './onboarding';
import {validProjectDate} from './projects';
import {taskClockNeedsReview,type HomeTaskItem} from '../home/taskOrdering';
import {validReminderTime} from '../notifications/studyReminders';

export type AgendaReadbackRow={id:string;title:string;day:string;time:string|null;minutes:number|null;status:'pending'|'done'|'skipped';clockNeedsReview:boolean;kind?:'routine'|'one_off';offlineSource?:OfflineStatusSource};
export type AgendaReadback={owner:string;zone:string;day:string;confirmedAt:string;rows:AgendaReadbackRow[]}&({version:1}|{version:2;scope:'day-only'});
const nextDay=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Read-only, device-local copy of the last complete Agenda read.
 * Never contains reward state, health data, event history or actionable
 * task objects. It must not be fed to the live nag or notification engines.
 */
export function makeAgendaReadback(owner:string,zone:string,day:string,confirmedAt:string,tasks:readonly HomeTaskItem[]):AgendaReadback|null{
 if(tasks.length>500||!validLifeQuestTimezone(zone))return null; // no silent truncation
 const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const rows=tasks.map(task=>{
  const clockNeedsReview=taskClockNeedsReview(task);
  const exact=task.scheduled_at?Date.parse(task.scheduled_at):NaN;
  const time=Number.isFinite(exact)?fmt.format(exact):task.schedule_time?.slice(0,5)??null;
  return {id:task.id,title:task.title,day:task.occurrence_date,time:clockNeedsReview?null:time,
    minutes:task.duration_min??null,status:task.status,clockNeedsReview,...(task.kind==='one_off'||task.kind==='routine'?{kind:task.kind}:{})};
 });
 const copy={version:1 as const,owner,zone,day,confirmedAt,rows};
 return validAgendaReadback(copy,owner)?copy:null;
}
/**
 * Only use for a verified complete seven-day server read. If its device
 * budget is exceeded, retain the whole current day, never a prefix of it.
 * Version 2 deliberately fails closed in older weekly-only clients.
 */
export function makeScopedAgendaReadback(owner:string,zone:string,day:string,confirmedAt:string,tasks:readonly HomeTaskItem[]):AgendaReadback|null{
 if(tasks.length<=500)return makeAgendaReadback(owner,zone,day,confirmedAt,tasks);
 if(!validProjectDate(day))return null;
 const last=nextDay(day,6),seen=new Set<string>(),today:HomeTaskItem[]=[];
 for(const task of tasks){
  if(!task.id||seen.has(task.id)||!validProjectDate(task.occurrence_date)||task.occurrence_date<day||task.occurrence_date>last)return null;
  seen.add(task.id);
  if(task.occurrence_date===day)today.push(task);
 }
 const base=makeAgendaReadback(owner,zone,day,confirmedAt,today);
 return base?{...base,version:2,scope:'day-only'}:null;
}
export function validAgendaReadback(value:unknown,owner:string):value is AgendaReadback{
 if(!value||typeof value!=='object'||!uuid.test(owner))return false;
 const s=value as AgendaReadback;
 if((s.version!==1&&(s.version!==2||s.scope!=='day-only'))||s.owner!==owner||!validLifeQuestTimezone(s.zone)||!validProjectDate(s.day)||
    typeof s.confirmedAt!=='string'||!Number.isFinite(Date.parse(s.confirmedAt))||!Array.isArray(s.rows)||s.rows.length>500)return false;
 const last=s.version===2?s.day:nextDay(s.day,6),seen=new Set<string>();
 for(const r of s.rows){
  if(!r||typeof r.id!=='string'||!r.id||seen.has(r.id)||typeof r.title!=='string'||!r.title.trim()||r.title.length>120||
     !validProjectDate(r.day)||r.day<s.day||r.day>last||(r.time!==null&&!validReminderTime(r.time))||
     (r.minutes!==null&&(!Number.isInteger(r.minutes)||r.minutes<1||r.minutes>1440))||!['pending','done','skipped'].includes(r.status)||typeof r.clockNeedsReview!=='boolean'||(r.kind!==undefined&&r.kind!=='one_off'&&r.kind!=='routine')||
     (r.clockNeedsReview&&r.time!==null)||r.offlineSource!==undefined&&(!validOfflineStatusSource(r.offlineSource,s.day)||!offlineSourceMatchesRow(r.offlineSource,r,s.zone)))return false;
  seen.add(r.id);
 }
 return true;
}
export function readAgendaReadback(raw:string|null,owner:string):AgendaReadback|null{
 if(!raw)return null;
 try{const value:unknown=JSON.parse(raw);return validAgendaReadback(value,owner)?value:null;}catch{return null;}
}

/** Optional canonical source attached only to a matching, authoritative
 * readback row. Previously cached v1 rows remain strictly read-only. */
function offlineSourceMatchesRow(source:OfflineStatusSource,row:AgendaReadbackRow,zone:string):boolean{
 if(source.id!==row.id||source.title!==row.title||source.day!==row.day||source.status!==row.status||source.minutes!==row.minutes)return false;
 const missing=source.status==='pending'&&source.clock!==null&&source.at===null;
 const time=missing?null:source.at?new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(source.at)):source.clock?.slice(0,5)??null;
 return row.clockNeedsReview===missing&&row.time===time;
}
export function attachOfflineStatusSources(snapshot:AgendaReadback,sources:readonly OfflineStatusSource[]):AgendaReadback{
 const byId=new Map(sources.map(source=>[source.id,source]));
 return {...snapshot,rows:snapshot.rows.map(row=>{
   const {offlineSource:_,...plain}=row,source=byId.get(row.id);
   return source&&validOfflineStatusSource(source,snapshot.day)&&offlineSourceMatchesRow(source,row,snapshot.zone)?{...plain,offlineSource:source}:plain;
 })};
}
