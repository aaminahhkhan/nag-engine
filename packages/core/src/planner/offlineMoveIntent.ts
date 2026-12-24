import {validLifeQuestTimezone} from './onboarding';
import {validReviewedTaskDate} from './reviewedTaskCreation';
import {validReminderTime} from '../notifications/studyReminders';
import {validOfflineStatusSource,type OfflineStatusSource} from './offlineTaskStatus';
import {validAgendaReadback,type AgendaReadback} from './agendaReadback';
import {validOneOffEditSource,type OneOffEditSource} from './reviewedOneOffEdit';
import type {ChatMoveSeed} from './chatMoveLookup';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const exact=(obj:object,keys:string[])=>Object.keys(obj).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(obj,k));
const stable=(v:unknown):unknown=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b,'en')).map(([k,n])=>[k,stable(n)])):v;
const matches=(a:unknown,b:unknown)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
const sameInstant=(a:string|null,b:string|null)=>a===null||b===null?a===b:Date.parse(a)===Date.parse(b);
export const OFFLINE_MOVE_LIMIT=15;
export type OfflineMoveIntent={version:1;owner:string;id:string;day:string;zone:string;source:OfflineStatusSource;destination:{day:string;clock:string|null}};
export type OfflineMoveQueue={version:1;owner:string;items:OfflineMoveIntent[]};
/** Local reschedule note. A null clock means keep the existing wall clock in
 * the eventual review; it never silently makes a task untimed. */
export function validOfflineMoveIntent(value:unknown,owner:string):value is OfflineMoveIntent{
 if(!value||typeof value!=='object')return false;
 const r=value as OfflineMoveIntent;
 return exact(r,['version','owner','id','day','zone','source','destination'])&&r.version===1&&uuid.test(owner)&&r.owner===owner&&uuid.test(r.id)&&
  validLifeQuestTimezone(r.zone)&&validOfflineStatusSource(r.source,r.day)&&r.source.status==='pending'&&!!r.destination&&typeof r.destination==='object'&&
  exact(r.destination,['day','clock'])&&validReviewedTaskDate(r.destination.day,r.day)&&(r.destination.clock===null||validReminderTime(r.destination.clock))&&
  (r.destination.day!==r.source.day||r.destination.clock!==null&&r.destination.clock!==r.source.clock?.slice(0,5));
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
 const old=note.source;
 if(source.id!==old.id||source.task_id!==old.task_id||source.day!==old.day||source.title!==old.title||source.status!==old.status||source.minutes!==old.minutes||source.clock!==old.clock||!sameInstant(source.at,old.at))return null;
 return {owner,today,zone,source,destination:{day:note.destination.day,...(note.destination.clock!==null?{time:note.destination.clock}:{})}};
}
