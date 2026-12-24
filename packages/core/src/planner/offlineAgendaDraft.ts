import {validateChatTaskBatch,type ChatTaskBatch} from './chatTaskBatch';
import {validLifeQuestTimezone} from './onboarding';
import {validProjectDate} from './projects';

/** Device-only pending user intent, NOT a second task ledger. The exact
 * existing ChatTaskBatch payload becomes immutable only before a reviewed
 * canonical submission. No reward, clock or recurring rule here. */
export type OfflineAgendaDraft={version:1;owner:string;stage:'draft'|'uncertain';savedDay:string|null;savedZone:string|null;batch:ChatTaskBatch};
export function validOfflineAgendaDraft(value:unknown,owner:string):value is OfflineAgendaDraft{
 if(!value||typeof value!=='object')return false;
 const v=value as OfflineAgendaDraft;
 const only=(obj:object,keys:readonly string[])=>Object.keys(obj).every(key=>keys.includes(key));
 return only(v,['version','owner','stage','savedDay','savedZone','batch'])&&v.version===1&&v.owner===owner&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner)&&['draft','uncertain'].includes(v.stage)&&
  (v.savedDay===null||typeof v.savedDay==='string'&&validProjectDate(v.savedDay))&&
  (v.savedZone===null||typeof v.savedZone==='string'&&validLifeQuestTimezone(v.savedZone))&&
  validateChatTaskBatch(v.batch)&&only(v.batch,['id','rows'])&&v.batch.rows.every(r=>only(r,['title','day','effort','important','durationMinutes','kind'])&&(r.kind===undefined||r.kind==='one_off')&&!r.routineDays);
}
export function decodeOfflineAgendaDraft(raw:string|null,owner:string):OfflineAgendaDraft|null{
 if(raw===null)return null;
 const v:unknown=JSON.parse(raw);
 if(!validOfflineAgendaDraft(v,owner))throw Error('Saved offline task review is unreadable.');
 return v;
}
