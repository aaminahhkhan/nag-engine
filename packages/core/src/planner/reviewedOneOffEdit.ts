import {validProjectDate} from './projects';
import {validReviewedTaskDate} from './reviewedTaskCreation';
import {uniqueWallTimeDate,validReminderTime,type UniqueWallTimeResolver} from '../notifications/studyReminders';
import {profileDayKey} from '../clock/profileDay';
import {activeStudyBlocks} from './taskMove';
import {protectedTimeBlocks,unresolvedProtectedTimes,type ProtectedTime} from './protectedTime';
import {privateReminderPlanning} from './privateReminderPlanning';
import {unresolvedStudySessions} from './studyWeek';
import type {ProjectCard} from './projects';
import type {MedicationStore} from './medication';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const keys=(r:object,expected:string[])=>Object.keys(r).length===expected.length&&expected.every(k=>Object.prototype.hasOwnProperty.call(r,k));
const wall=(v:unknown):v is string|null=>v===null||typeof v==='string'&&/^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9](\.[0-9]{1,6})?)?$/.test(v);
const instant=(v:unknown):v is string|null=>v===null||typeof v==='string'&&Number.isFinite(Date.parse(v))&&/T/.test(v)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(v);
const minutes=(v:unknown):v is number|null=>v===null||typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=1440;
const shift=(date:string,n:number)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export type OneOffEditSource={id:string;task_id:string;day:string;title:string;effort:number;important:boolean;minutes:number|null;status:'pending';clock:string|null;task_clock:string|null;at:string|null;override:boolean};
export type OneOffEditChange={action:'archive'}|{action:'edit';title:string;effort:number;important:boolean;minutes:number|null;day:string;clock:string|null};
export type ReviewedOneOffEdit={owner:string;id:string;day:string;zone:string;source:OneOffEditSource;change:OneOffEditChange};
export function validOneOffEditSource(value:unknown,today:string):value is OneOffEditSource{
 if(!value||typeof value!=='object')return false;
 const r=value as OneOffEditSource;
 return keys(r,['id','task_id','day','title','effort','important','minutes','status','clock','task_clock','at','override'])
  &&typeof r.id==='string'&&uuid.test(r.id)&&typeof r.task_id==='string'&&uuid.test(r.task_id)&&validReviewedTaskDate(r.day,today)
  &&typeof r.title==='string'&&r.title.trim().length>0&&Number.isInteger(r.effort)&&r.effort>=1&&r.effort<=5&&typeof r.important==='boolean'
  &&minutes(r.minutes)&&r.status==='pending'&&wall(r.clock)&&wall(r.task_clock)&&instant(r.at)&&typeof r.override==='boolean';
}
export function validReviewedOneOffEdit(value:unknown,owner:string):value is ReviewedOneOffEdit{
 if(!value||typeof value!=='object')return false;
 const r=value as ReviewedOneOffEdit,c=r.change;
 if(!keys(r,['owner','id','day','zone','source','change'])||r.owner!==owner||typeof r.id!=='string'||!uuid.test(r.id)||!validProjectDate(r.day)
  ||typeof r.zone!=='string'||!r.zone||!validOneOffEditSource(r.source,r.day)||!c||typeof c!=='object')return false;
 try{new Intl.DateTimeFormat('en',{timeZone:r.zone});}catch{return false;}
 if(c.action==='archive')return keys(c,['action']);
 return c.action==='edit'&&keys(c,['action','title','effort','important','minutes','day','clock'])&&typeof c.title==='string'&&c.title===c.title.trim()&&c.title.length>=1&&c.title.length<=120
  &&Number.isInteger(c.effort)&&c.effort>=1&&c.effort<=5&&typeof c.important==='boolean'&&minutes(c.minutes)&&validReviewedTaskDate(c.day,r.day)&&wall(c.clock)
  &&(c.clock===r.source.clock||c.clock===null||validReminderTime(c.clock));
}
export function parseOneOffEditReview(value:unknown,owner:string,today:string,zone:string,id:string):OneOffEditSource|null{
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 return r.owner_id===owner&&r.today===today&&r.zone===zone&&r.occurrence_id===id&&r.outcome==='review'&&validOneOffEditSource(r.source,today)&&r.source.id===id?r.source:null;
}
export function decodeReviewedOneOffEdit(raw:string|null,owner:string):ReviewedOneOffEdit|null{
 if(raw===null)return null;
 try{const value:unknown=JSON.parse(raw);return validReviewedOneOffEdit(value,owner)?value:null;}catch{return null;}
}
const stableJson=(value:unknown):unknown=>Array.isArray(value)?value.map(stableJson):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,v])=>[k,stableJson(v)])):value;
const receiptReviewMatches=(value:unknown,request:ReviewedOneOffEdit)=>JSON.stringify(stableJson(value))===JSON.stringify(stableJson({zone:request.zone,today:request.day,source:request.source,change:request.change}));
export type OneOffEditOutcome='saved'|'archived'|'calendar_changed'|'changed'|'day_closed'|'locked'|'date_unavailable'|'clock_unavailable'|'conflict'|'none'|'cancelled';
export function parseOneOffEditReceipt(value:unknown,request:ReviewedOneOffEdit):OneOffEditOutcome|null{
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==request.owner||r.request_id!==request.id)return null;
 if(['saved','archived','cancelled'].includes(String(r.outcome))&&!receiptReviewMatches(r.review,request))return null;
 if(r.outcome==='saved'||r.outcome==='archived'){
  if(r.task_id!==request.source.task_id||r.occurrence_id!==request.source.id)return null;
  if(r.outcome==='archived')return request.change.action==='archive'?'archived':null;
  if(request.change.action!=='edit'||r.day!==request.change.day||!wall(r.clock)||!instant(r.at))return null;
  const expected=request.change.clock;
  if(r.clock===null?expected!==null:expected===null||String(r.clock).slice(0,5)!==expected.slice(0,5))return null;
  if(oneOffEditScheduleChanged(request)){
   if(expected===null){if(r.at!==null)return null;}
   else{
    const minute=expected.slice(0,5);
    const at=validReminderTime(minute)&&(!expected.includes(':',5)||/^\d{2}:\d{2}:00(?:\.0+)?$/.test(expected))?uniqueWallTimeDate(request.change.day,minute,request.zone):null;
    if(!at||typeof r.at!=='string'||Date.parse(r.at)!==at.getTime()||String(r.clock).slice(0,5)!==minute)return null;
   }
  }else if(r.at===null?request.source.at!==null:request.source.at===null||Date.parse(String(r.at))!==Date.parse(request.source.at))return null;
  return 'saved';
 }
 return ['calendar_changed','changed','day_closed','locked','date_unavailable','clock_unavailable','conflict','none','cancelled'].includes(String(r.outcome))?r.outcome as OneOffEditOutcome:null;
}
export function oneOffEditScheduleChanged(request:ReviewedOneOffEdit){
 const c=request.change,s=request.source;
 return c.action==='edit'&&(c.day!==s.day||c.clock!==s.clock||c.minutes!==s.minutes);
}
/** Select target-date private commitments locally, including preceding
 * overnight work. Never transmit their titles, times or health records. */
export function privateTaskWindowCheck(day:string,clock:string,minutes:number|null,zone:string,cards:readonly ProjectCard[],protectedRows:readonly ProtectedTime[],medications:MedicationStore,allowOvernight=false,resolve:UniqueWallTimeResolver=uniqueWallTimeDate):string|null{
 const minute=clock.slice(0,5);
 if(!validReminderTime(minute)||clock.length>5&&!/^\d{2}:\d{2}:00(?:\.0+)?$/.test(clock))return 'Choose a 24-hour time without seconds.';
 const start=resolve(day,minute,zone);
 if(!start)return 'This clock is unavailable in the saved time zone.';
 const end=new Date(start.getTime()+(minutes??1)*60000);
 if(!allowOvernight&&profileDayKey(new Date(end.getTime()-1),zone)!==day)return 'Choose a time and length that end on the selected day.';
 const priorDay=shift(day,-1),anchor=new Date(start.getTime()-2*86400000);
 if(unresolvedProtectedTimes(protectedRows,priorDay,zone,resolve).length||unresolvedStudySessions(cards,priorDay,zone).length)
  return 'A saved private commitment has an unresolved clock near this date. Review it first.';
 const medication=privateReminderPlanning(medications,day,zone);
 if(medication.needsReview)return 'A private reminder near this date needs time-zone review.';
 const all=[...activeStudyBlocks(cards,anchor,zone),...protectedTimeBlocks(protectedRows,anchor,zone,resolve),...medication.points];
 if(all.some(b=>Date.parse(b.starts_at)<end.getTime()&&Date.parse(b.ends_at)>start.getTime()))return 'That time overlaps a saved study or private commitment. Choose another time.';
 return null;
}
export function oneOffEditPrivateCheck(request:ReviewedOneOffEdit,cards:readonly ProjectCard[],protectedRows:readonly ProtectedTime[],medications:MedicationStore):string|null{
 const c=request.change;
 if(c.action==='archive'||!oneOffEditScheduleChanged(request)||c.clock===null)return null;
 return privateTaskWindowCheck(c.day,c.clock,c.minutes,request.zone,cards,protectedRows,medications);
}
