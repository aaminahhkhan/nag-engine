import {profileDayKey} from '../clock/profileDay';
import {normalizeRoutineDays} from './routineDays';
export type ReviewedRoutineSource={id:string;revision:string;start:string|null;title:string;effort:number;important:boolean;duration:number|null;clock:string|null;days:number[]};
export type ReviewedTaskCreation={
 owner:string;id:string;day:string;zone:string;private_overlap_ack?:true;private_ack_token?:string;
 task:{title:string;kind:'one_off'|'routine';effort:number;important:boolean;duration:number|null;clock:string|null;days:number[]|null;target_day?:string;conflict_policy?:'check'|'allow';series?:ReviewedRoutineSource;projection_token?:string;distinct_title?:true};
};
const date=/^\d{4}-\d{2}-\d{2}$/;
export function validReviewedTaskDate(day:string,today:string):boolean{
 const actual=(v:string)=>typeof v==='string'&&date.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 return actual(day)&&actual(today)&&day>=today&&(Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000<=365;
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const keys=(value:object,expected:string[])=>Object.keys(value).length===expected.length&&expected.every(k=>Object.prototype.hasOwnProperty.call(value,k));
export function validReviewedTaskCreation(value:unknown,owner:string):value is ReviewedTaskCreation{
 if(!value||typeof value!=='object')return false;
 const r=value as ReviewedTaskCreation,t=r.task;
 if(!keys(r,['owner','id','day','zone','task',...('private_overlap_ack' in r?['private_overlap_ack']:[]),...('private_ack_token' in r?['private_ack_token']:[])])||('private_overlap_ack' in r&&r.private_overlap_ack!==true)||r.owner!==owner||!uuid.test(r.id)||typeof r.day!=='string'||!date.test(r.day)
  ||!Number.isFinite(Date.parse(r.day+'T00:00:00Z'))||new Date(r.day+'T00:00:00Z').toISOString().slice(0,10)!==r.day
  ||typeof r.zone!=='string'||!r.zone||r.zone.length>128||!t||typeof t!=='object'
  ||!keys(t,['title','kind','effort','important','duration','clock','days',...('target_day' in t?['target_day']:[]),...('conflict_policy' in t?['conflict_policy']:[]),...('series' in t?['series']:[]),...('projection_token' in t?['projection_token']:[]),...('distinct_title' in t?['distinct_title']:[])]))return false;
 try{new Intl.DateTimeFormat('en',{timeZone:r.zone});}catch{return false;}
 if(typeof t.title!=='string'||!t.title.trim()||t.title!==t.title.trim()||t.title.length>120
  ||!Number.isInteger(t.effort)||t.effort<1||t.effort>5||typeof t.important!=='boolean'
  ||(t.duration!==null&&(!Number.isInteger(t.duration)||t.duration<1||t.duration>1440))
  ||(t.clock!==null&&(typeof t.clock!=='string'||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t.clock))))return false;
 if('distinct_title' in t&&(t.distinct_title!==true||t.kind!=='one_off'||t.series||t.projection_token))return false;
 if('series' in t){
  const s=t.series;
  if(!s||typeof s!=='object'||!keys(s,['id','revision','start','title','effort','important','duration','clock','days'])||t.kind!=='routine'||'target_day' in t||(('projection_token' in t)!==('conflict_policy' in t))||('projection_token' in t&&(!/^[0-9a-f]{32}$/.test(t.projection_token!)||!['check','allow'].includes(t.conflict_policy!)))||('private_overlap_ack' in r&&!t.projection_token)||!uuid.test(s.id)||!uuid.test(s.revision)||typeof s.title!=='string'||!s.title.trim()||!Number.isInteger(s.effort)||s.effort<1||s.effort>5||typeof s.important!=='boolean'||(s.duration!==null&&(!Number.isInteger(s.duration)||s.duration<1||s.duration>1440))||(s.clock!==null&&(typeof s.clock!=='string'||!/^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.\d{1,6})?$/.test(s.clock)))||(s.start!==null&&(!date.test(s.start)||!Number.isFinite(Date.parse(s.start+'T00:00:00Z'))||new Date(s.start+'T00:00:00Z').toISOString().slice(0,10)!==s.start))||!Array.isArray(s.days)||JSON.stringify(normalizeRoutineDays(s.days))!==JSON.stringify(s.days))return false;
 }
 if('conflict_policy' in t&&(t.conflict_policy!=='check'&&t.conflict_policy!=='allow'||t.clock===null&&!t.series))return false;
 if('projection_token' in t&&!t.series)return false;
 if('private_ack_token' in r&&(!t.series||!r.private_overlap_ack||typeof r.private_ack_token!=='string'||!/^[0-9a-f]{64}$/.test(r.private_ack_token)))return false;
 if(t.series&&r.private_overlap_ack&&!r.private_ack_token)return false;
 if('private_overlap_ack' in r&&t.clock===null&&!t.series)return false;
 if('target_day' in t&&!validReviewedTaskDate(t.target_day!,r.day))return false;
 if(t.kind==='one_off')return t.days===null;
 if(t.kind!=='routine'||!Array.isArray(t.days))return false;
 const days=normalizeRoutineDays(t.days);
 return !!days&&JSON.stringify(days)===JSON.stringify(t.days);
}
export function decodeReviewedTaskCreation(raw:string|null,owner:string):ReviewedTaskCreation|null{
 if(raw===null)return null;
 try{const value:unknown=JSON.parse(raw);return validReviewedTaskCreation(value,owner)?value:null;}catch{return null;}
}
export type ReviewedTaskCreationOutcome='saved'|'calendar_changed'|'day_closed'|'clock_unavailable'|'date_unavailable'|'conflict'|'cancelled'|'series_changed'|'duplicate'|'none';
const stableJson=(value:unknown):unknown=>Array.isArray(value)?value.map(stableJson):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,v])=>[k,stableJson(v)])):value;
export function parseReviewedTaskCreationReceipt(value:unknown,request:ReviewedTaskCreation):ReviewedTaskCreationOutcome|null{
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==request.owner||r.request_id!==request.id)return null;
 if(['saved','conflict','cancelled','series_changed','duplicate'].includes(String(r.outcome))&&(request.task.series||request.task.distinct_title||request.task.conflict_policy||r.outcome!=='saved'||r.review!==undefined)&&JSON.stringify(stableJson(r.review))!==JSON.stringify(stableJson({zone:request.zone,today:request.day,task:request.task})))return null;
 if(r.outcome==='duplicate'&&!request.task.distinct_title)return null;
 if(r.outcome==='conflict'&&request.task.series&&request.task.projection_token){
  const first=seriesReviewStart(request);
  if(typeof r.conflict_day!=='string'||r.conflict_day!==request.day&&!seriesDateInRange(r.conflict_day,first))return null;
 }
 if(r.outcome==='saved'){
  if(typeof r.task_id!=='string'||!uuid.test(r.task_id)||(request.task.series&&r.task_id!==request.task.series.id))return null;
  if(request.task.kind==='one_off'?(typeof r.occurrence_id!=='string'||!uuid.test(r.occurrence_id)):r.occurrence_id!==null)return null;
  return 'saved';
 }
 return r.outcome==='calendar_changed'||r.outcome==='day_closed'||r.outcome==='clock_unavailable'||r.outcome==='date_unavailable'||r.outcome==='conflict'||r.outcome==='cancelled'||r.outcome==='series_changed'||r.outcome==='duplicate'||r.outcome==='none'?r.outcome:null;
}

const seriesReviewStart=(request:ReviewedTaskCreation)=>request.task.series?.start&&request.task.series.start>request.day?request.task.series.start:new Date(Date.parse(request.day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const seriesDateInRange=(day:string,first:string)=>validReviewedTaskDate(day,first)&&(Date.parse(day+'T00:00:00Z')-Date.parse(first+'T00:00:00Z'))/86400000<365;
export type RoutineEditProjection={token:string;rows:{day:string;clock:string|null;at:string|null}[]};
export function parseRoutineEditProjection(value:unknown,request:ReviewedTaskCreation):RoutineEditProjection|null{
 if(!value||typeof value!=='object'||!request.task.series)return null;
 const r=value as Record<string,unknown>,{projection_token:token,conflict_policy:policy,...proposal}=request.task;
 if(r.outcome!=='review'||r.owner_id!==request.owner||r.day!==request.day||r.zone!==request.zone||r.task_id!==proposal.series!.id||r.revision!==proposal.series!.revision
  ||typeof r.token!=='string'||!/^[0-9a-f]{32}$/.test(r.token)||!Array.isArray(r.rows)||r.rows.length>366
  ||JSON.stringify(stableJson(r.proposal))!==JSON.stringify(stableJson(proposal)))return null;
 const first=seriesReviewStart(request);
 let previous='';
 for(const row of r.rows){
  if(!row||typeof row!=='object'||!keys(row,['day','clock','at'])||typeof row.day!=='string'||row.day<=previous
   ||(row.day!==request.day&&(!seriesDateInRange(row.day,first)||!proposal.days?.includes(new Date(row.day+'T00:00:00Z').getUTCDay()||7)))||(row.day===request.day&&request.task.duration===proposal.series!.duration)
   ||(row.clock!==null&&(typeof row.clock!=='string'||!/^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9](?:\.\d{1,6})?$/.test(row.clock)))
   ||(row.at!==null&&(typeof row.at!=='string'||!/(?:Z|[+-]\d{2}:\d{2})$/.test(row.at)||!Number.isFinite(Date.parse(row.at)))))return null;
  if(row.clock===null&&row.at===null)return null;
  if(row.at!==null&&profileDayKey(new Date(row.at),request.zone)!==row.day)return null;
  previous=row.day;
 }
 return {token:r.token,rows:r.rows};
}
