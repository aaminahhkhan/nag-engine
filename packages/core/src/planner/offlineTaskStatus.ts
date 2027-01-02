import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid=(v:unknown):v is string=>typeof v==='string'&&uuid.test(v);
const keys=(r:object,k:string[])=>Object.keys(r).length===k.length&&k.every(key=>Object.prototype.hasOwnProperty.call(r,key));
const exactClock=(v:unknown)=>v===null||typeof v==='string'&&/^([01][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9](\.[0-9]{1,6})?)?$/.test(v);
const exactInstant=(v:unknown)=>v===null||typeof v==='string'&&/T/.test(v)&&/(Z|[+-]\d{2}:\d{2})$/.test(v)&&Number.isFinite(Date.parse(v));
export type OfflineStatusSource={id:string;task_id:string;title:string;day:string;status:'pending'|'done';clock:string|null;at:string|null;minutes:number|null;task_revision:string;occurrence_revision:string};
export type OfflineStatusRequest={owner_id:string;request_id:string;day:string;zone:string;desired:'done'|'pending';source:OfflineStatusSource};
export type OfflineStatusIntent={version:1;stage:'local'|'uncertain';request:OfflineStatusRequest};
export type OfflineStatusOutcome='ready'|'saved'|'cancelled'|'calendar_changed'|'day_closed'|'changed'|'locked';
export function validOfflineStatusSource(value:unknown,day:string):value is OfflineStatusSource{
 if(!value||typeof value!=='object')return false;
 const s=value as OfflineStatusSource;
 return keys(s,['id','task_id','title','day','status','clock','at','minutes','task_revision','occurrence_revision'])&&
   isUuid(s.id)&&isUuid(s.task_id)&&isUuid(s.task_revision)&&isUuid(s.occurrence_revision)&&s.day===day&&validProjectDate(s.day)&&
   typeof s.title==='string'&&s.title.trim().length>0&&s.title.length<=120&&['pending','done'].includes(s.status)&&
   exactClock(s.clock)&&exactInstant(s.at)&&(s.minutes===null||Number.isInteger(s.minutes)&&s.minutes>=1&&s.minutes<=1440);
}
export function parseOfflineStatusSnapshot(value:unknown,owner:string,day:string,zone:string):OfflineStatusSource[]|null{
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(!isUuid(owner)||r.owner_id!==owner||r.day!==day||r.zone!==zone||r.outcome!=='snapshot'||!Array.isArray(r.rows)||r.rows.length>500)return null;
 const ids=new Set<string>();
 for(const row of r.rows){if(!validOfflineStatusSource(row,day)||ids.has(row.id))return null;ids.add(row.id);}
 return r.rows;
}
export function validOfflineStatusRequest(value:unknown,owner:string):value is OfflineStatusRequest{
 if(!value||typeof value!=='object')return false;
 const r=value as OfflineStatusRequest;
 return keys(r,['owner_id','request_id','day','zone','desired','source'])&&isUuid(owner)&&r.owner_id===owner&&isUuid(r.request_id)&&
  validProjectDate(r.day)&&validLifeQuestTimezone(r.zone)&&validOfflineStatusSource(r.source,r.day)&&
  (r.source.status==='pending'&&r.desired==='done'||r.source.status==='done'&&r.desired==='pending');
}
export function validOfflineStatusIntent(value:unknown,owner:string):value is OfflineStatusIntent{
 if(!value||typeof value!=='object')return false;
 const r=value as OfflineStatusIntent;
 return keys(r,['version','stage','request'])&&r.version===1&&['local','uncertain'].includes(r.stage)&&validOfflineStatusRequest(r.request,owner);
}
export function decodeOfflineStatusIntent(raw:string|null,owner:string):OfflineStatusIntent|null{
 if(raw===null)return null;
 try{const parsed:unknown=JSON.parse(raw);return validOfflineStatusIntent(parsed,owner)?parsed:null;}catch{return null;}
}
const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,n])=>[k,stable(n)])):v;
export function parseOfflineStatusReceipt(value:unknown,request:OfflineStatusRequest):OfflineStatusOutcome|null{
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(JSON.stringify(stable(r.request))!==JSON.stringify(stable(request)))return null;
 return ['ready','saved','cancelled','calendar_changed','day_closed','changed','locked'].includes(String(r.outcome))?r.outcome as OfflineStatusOutcome:null;
}

export const OFFLINE_STATUS_LIMIT=30;
export type OfflineStatusQueue={version:1;owner:string;items:OfflineStatusIntent[]};
export function validOfflineStatusQueue(value:unknown,owner:string):value is OfflineStatusQueue{
 if(!value||typeof value!=='object')return false;
 const q=value as OfflineStatusQueue;
 if(!keys(q,['version','owner','items'])||q.version!==1||q.owner!==owner||!isUuid(owner)||!Array.isArray(q.items)||q.items.length>OFFLINE_STATUS_LIMIT)return false;
 const ids=new Set<string>(),occurrences=new Set<string>();
 for(const item of q.items){
  if(!validOfflineStatusIntent(item,owner)||ids.has(item.request.request_id)||occurrences.has(item.request.source.id))return false;
  ids.add(item.request.request_id);occurrences.add(item.request.source.id);
 }
 return true;
}
export function decodeOfflineStatusQueue(raw:string|null,owner:string):OfflineStatusQueue|null{
 if(raw===null)return {version:1,owner,items:[]};
 try{const parsed:unknown=JSON.parse(raw);return validOfflineStatusQueue(parsed,owner)?parsed:null;}catch{return null;}
}
