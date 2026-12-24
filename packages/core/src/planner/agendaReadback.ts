import {validLifeQuestTimezone} from './onboarding';
import {validProjectDate} from './projects';
import {taskClockNeedsReview,type HomeTaskItem} from '../home/taskOrdering';
import {validReminderTime} from '../notifications/studyReminders';

export type AgendaReadbackRow={id:string;title:string;day:string;time:string|null;minutes:number|null;status:'pending'|'done'|'skipped';clockNeedsReview:boolean};
export type AgendaReadback={version:1;owner:string;zone:string;day:string;confirmedAt:string;rows:AgendaReadbackRow[]};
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
    minutes:task.duration_min??null,status:task.status,clockNeedsReview};
 });
 const copy={version:1 as const,owner,zone,day,confirmedAt,rows};
 return validAgendaReadback(copy,owner)?copy:null;
}
export function validAgendaReadback(value:unknown,owner:string):value is AgendaReadback{
 if(!value||typeof value!=='object'||!uuid.test(owner))return false;
 const s=value as AgendaReadback;
 if(s.version!==1||s.owner!==owner||!validLifeQuestTimezone(s.zone)||!validProjectDate(s.day)||
    typeof s.confirmedAt!=='string'||!Number.isFinite(Date.parse(s.confirmedAt))||!Array.isArray(s.rows)||s.rows.length>500)return false;
 const last=nextDay(s.day,6),seen=new Set<string>();
 for(const r of s.rows){
  if(!r||typeof r.id!=='string'||!r.id||seen.has(r.id)||typeof r.title!=='string'||!r.title.trim()||r.title.length>120||
     !validProjectDate(r.day)||r.day<s.day||r.day>last||(r.time!==null&&!validReminderTime(r.time))||
     (r.minutes!==null&&(!Number.isInteger(r.minutes)||r.minutes<1||r.minutes>1440))||!['pending','done','skipped'].includes(r.status)||typeof r.clockNeedsReview!=='boolean'||
     (r.clockNeedsReview&&r.time!==null))return false;
  seen.add(r.id);
 }
 return true;
}
export function readAgendaReadback(raw:string|null,owner:string):AgendaReadback|null{
 if(!raw)return null;
 try{const value:unknown=JSON.parse(raw);return validAgendaReadback(value,owner)?value:null;}catch{return null;}
}
