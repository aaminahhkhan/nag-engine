import {validLifeQuestTimezone} from './onboarding';
import {validReviewedTaskDate} from './reviewedTaskCreation';
import {validReminderTime} from '../notifications/studyReminders';
import {validOfflineStatusSource,type OfflineStatusSource} from './offlineTaskStatus';
import {validAgendaReadback,type AgendaReadback} from './agendaReadback';
import {validOneOffEditSource,validReviewedOneOffEdit,type OneOffEditSource,type ReviewedOneOffEdit} from './reviewedOneOffEdit';
import type {ChatMoveSeed} from './chatMoveLookup';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const exact=(obj:object,keys:string[])=>Object.keys(obj).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(obj,k));
const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,n])=>[k,stable(n)])):v;
const matches=(a:unknown,b:unknown)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const sameInstant=(a:string|null,b:string|null)=>a===null||b===null?a===b:Date.parse(a)===Date.parse(b);
export const OFFLINE_MOVE_LIMIT=15;
export type OfflineMoveDestination={day:string;clock:string|null;clearClock?:true;title?:string;minutes?:number|null;effort?:number;important?:boolean};
export type OfflineMoveIntent={version:1;owner:string;id:string;day:string;zone:string;source:OfflineStatusSource;destination:OfflineMoveDestination};
export type OfflineMoveQueue={version:1;owner:string;items:OfflineMoveIntent[]};
const has=(obj:object,key:string)=>Object.prototype.hasOwnProperty.call(obj,key);
/** Legacy date/clock notes and optional, explicit detail changes share the
 * same private queue. Blank clock retains the saved time unless clearClock
 * is explicitly true. Blank work duration is represented as explicit null. */
function validDestination(d:OfflineMoveDestination,source:OfflineStatusSource,today:string):boolean{
 if(!d||typeof d!=='object'||!has(d,'day')||!has(d,'clock')||Object.keys(d).some(k=>!['day','clock','clearClock','title','minutes','effort','important'].includes(k)))return false;
 if(!validReviewedTaskDate(d.day,today)||(d.clock!==null&&(typeof d.clock!=='string'||!validReminderTime(d.clock))))return false;
 if(has(d,'clearClock')&&(d.clearClock!==true||d.clock!==null||source.clock===null))return false;
 if(has(d,'title')&&(typeof d.title!=='string'||d.title!==d.title.trim()||d.title.length<1||d.title.length>120))return false;
 if(has(d,'minutes')&&d.minutes!==null&&!(typeof d.minutes==='number'&&Number.isInteger(d.minutes)&&d.minutes>=1&&d.minutes<=1440))return false;
 if(has(d,'effort')&&!(typeof d.effort==='number'&&Number.isInteger(d.effort)&&d.effort>=1&&d.effort<=5))return false;
 if(has(d,'important')&&typeof d.important!=='boolean')return false;
 return d.day!==source.day||d.clock!==null&&d.clock!==source.clock?.slice(0,5)||d.clearClock===true||
  has(d,'title')&&d.title!==source.title||has(d,'minutes')&&d.minutes!==source.minutes||has(d,'effort')||has(d,'important');
}

export function validOfflineMoveIntent(value:unknown,owner:string):value is OfflineMoveIntent{
 if(!value||typeof value!=='object')return false;
 const r=value as OfflineMoveIntent;
 return exact(r,['version','owner','id','day','zone','source','destination'])&&r.version===1&&uuid.test(owner)&&r.owner===owner&&typeof r.id==='string'&&uuid.test(r.id)&&
  validLifeQuestTimezone(r.zone)&&validOfflineStatusSource(r.source,r.day)&&r.source.status==='pending'&&!!r.destination&&typeof r.destination==='object'&&
  validDestination(r.destination,r.source,r.day);
}
export function validOfflineMoveQueue(value:unknown,owner:string):value is OfflineMoveQueue{
 if(!value||typeof value!=='object')return false;
 const q=value as OfflineMoveQueue;
 return exact(q,['version','owner','items'])&&q.version===1&&uuid.test(owner)&&q.owner===owner&&Array.isArray(q.items)&&q.items.length<=OFFLINE_MOVE_LIMIT&&
  q.items.every(i=>validOfflineMoveIntent(i,owner))&&new Set(q.items.map(i=>i.id)).size===q.items.length&&new Set(q.items.map(i=>i.source.id)).size===q.items.length;
}
export function readOfflineMoveQueue(raw:string|null,owner:string):OfflineMoveQueue|null{
 if(raw===null)return uuid.test(owner)?{version:1,owner,items:[]}:null;
 try{const value=JSON.parse(raw);return validOfflineMoveQueue(value,owner)?value:null;}catch{return null;}
}
/** Capture requires an exact eligible cached one-off, never an untyped older
 * readback, skipped/done/routine task, another owner or a past date. */
export function makeOfflineMoveIntent(snapshot:AgendaReadback|null,owner:string,today:string,zone:string,id:string,occurrenceId:string,destination:OfflineMoveIntent['destination']):OfflineMoveIntent|null{
 if(!snapshot||!validAgendaReadback(snapshot,owner)||snapshot.zone!==zone||snapshot.day!==today)return null;
 const rows=snapshot.rows.filter(r=>r.id===occurrenceId);
 const row=rows.length===1?rows[0]:null;
 if(!row||row.kind!=='one_off'||row.day!==today||row.status!=='pending'||!row.offlineSource)return null;
 const next:OfflineMoveIntent={version:1,owner,id,day:today,zone,source:row.offlineSource,destination};
 return validOfflineMoveIntent(next,owner)?next:null;
}
/** Never mutate from offline bytes. After reconnect the existing owner-bound
 * snapshot must match the cached revision and current editable one-off must
 * independently match the visible source. Only then prefill the normal editor.
 * The actual user confirmation and exact save receipt are elsewhere. */
export function offlineMoveReviewSeed(note:OfflineMoveIntent,owner:string,today:string,zone:string,liveSources:readonly OfflineStatusSource[],source:OneOffEditSource|null):ChatMoveSeed|null{
 if(!validOfflineMoveIntent(note,owner)||note.day!==today||note.zone!==zone||!source||!validOneOffEditSource(source,today))return null;
 const candidates=liveSources.filter(s=>s.id===note.source.id);
 if(candidates.length!==1||!matches(candidates[0],note.source))return null;
 if(!sameNoteSource(note.source,source))return null;
 const {day,clock,...proposedDetails}=note.destination;
 return {owner,today,zone,source,destination:{day,...(clock!==null?{time:clock}:{})},...(Object.keys(proposedDetails).length?{proposedDetails}:{})};
}

function sameNoteSource(old:OfflineStatusSource,source:OneOffEditSource):boolean{
 return source.id===old.id&&source.task_id===old.task_id&&source.day===old.day&&source.title===old.title&&source.status===old.status&&source.minutes===old.minutes&&source.clock===old.clock&&sameInstant(source.at,old.at);
}
/** An existing durable edit may concern the same task but a different
 * proposal. Only a matching reviewed request can resolve a private note;
 * do not attach or clear it based on task identity alone. */
export function offlineMoveRecoveryMatches(note:OfflineMoveIntent,request:ReviewedOneOffEdit):boolean{
 if(!validOfflineMoveIntent(note,request.owner)||!validReviewedOneOffEdit(request,note.owner)||request.day!==note.day||request.zone!==note.zone||
   request.change.action!=='edit'||!sameNoteSource(note.source,request.source))return false;
 const d=note.destination,s=request.source;
 const clock=d.clearClock?null:d.clock===null||d.clock===s.clock?.slice(0,5)?s.clock:d.clock;
 const intended={action:'edit',day:d.day,clock,title:d.title??s.title,minutes:d.minutes===undefined?s.minutes:d.minutes,effort:d.effort??s.effort,important:d.important??s.important};
 return matches(request.change,intended);
}
