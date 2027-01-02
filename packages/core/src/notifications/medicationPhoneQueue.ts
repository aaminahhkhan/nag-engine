import {latestMedicationOutcome,resolveMedicationTargetAt,reviewMedicationSchedule,type MedicationStore} from '../planner/medication';
import {validProjectDate} from '../planner/projects';
import {validLifeQuestTimezone} from '../planner/onboarding';

export type MedicationPhoneQueueItem={kind:'scheduled'|'snoozed';atMs:number};
export type MedicationPhoneQueueSnapshot={checkedAtMs:number;items:MedicationPhoneQueueItem[];expectedRegular:number;unverified:boolean};
const obj=(v:unknown):Record<string,unknown>|null=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const epoch=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=8640000000000000;
export const validMedicationAlertOwner=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=128&&/^[a-zA-Z0-9_-]+$/.test(v);
type Slot={reminderId:string;scheduledDate:string;scheduledTime:string};
export function medicationAlertIdentifier(slot:Slot,snooze=false):string|null{
 if(!slot.reminderId||slot.reminderId.length>128||!validProjectDate(slot.scheduledDate)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.scheduledTime))return null;
 try{return (snooze?'lq-med-snooze:':'lq-med:')+encodeURIComponent(slot.reminderId)+':'+slot.scheduledDate+':'+slot.scheduledTime.replace(':','');}catch{return null;}
}
export function ownedMedicationAlert(identifier:string,value:unknown):({owner:string;kind:'scheduled'|'snoozed';atMs:number}&Slot)|null{
 const d=obj(value);if(!d||!validMedicationAlertOwner(d.owner)||!epoch(d.lifeQuestAtMs)||
  typeof d.reminderId!=='string'||typeof d.scheduledDate!=='string'||typeof d.scheduledTime!=='string'||
  d.kind!=='medication-reminder'&&d.kind!=='medication-snooze')return null;
 const slot={reminderId:d.reminderId,scheduledDate:d.scheduledDate,scheduledTime:d.scheduledTime};
 const snooze=d.kind==='medication-snooze';
 return medicationAlertIdentifier(slot,snooze)===identifier?{...slot,owner:d.owner,atMs:d.lifeQuestAtMs,kind:snooze?'snoozed':'scheduled'}:null;
}
/** Explicit read-only native projection. Never report names, slot identifiers,
 * dosage, content, foreign or legacy ownerless requests. Native time must
 * equal the authored request and the current account's saved schedule. */
export function inspectMedicationPhoneQueue(raw:unknown,owner:string,store:MedicationStore,zone:string,now:Date):MedicationPhoneQueueSnapshot|null{
 const checkedAtMs=now.getTime();
 if(!validMedicationAlertOwner(owner)||!validLifeQuestTimezone(zone)||!epoch(checkedAtMs)||!Array.isArray(raw)||raw.length>2000)return null;
 const expected=reviewMedicationSchedule(store,zone,now).items,byId=new Map(expected.map(i=>[i.id,i.triggerTime.getTime()]));
 const ids=new Map<string,number>();
 for(const v of raw){const id=obj(v)?.identifier;if(typeof id==='string'&&(id.startsWith('lq-med:')||id.startsWith('lq-med-snooze:')))ids.set(id,(ids.get(id)??0)+1);}
 const items:MedicationPhoneQueueItem[]=[];let unverified=false;
 for(const v of raw){
  const row=obj(v),id=row?.identifier;
  if(typeof id!=='string'||!ids.has(id))continue;
  const content=obj(row!.content),data=obj(content?.data);let serialized:Record<string,unknown>|null=null;
  if(typeof content?.dataString==='string'&&content.dataString.length<=8192){try{serialized=obj(JSON.parse(content.dataString));}catch{}}
  // Foreign and ownerless request existence is not disclosed; a contradictory
  // payload may be flagged only if one source actually claims this owner.
  if(data?.owner!==owner&&serialized?.owner!==owner)continue;
  if(data?.owner!==undefined&&data.owner!==owner||serialized?.owner!==undefined&&serialized.owner!==owner){unverified=true;continue;}
  const a=ownedMedicationAlert(id,data),b=ownedMedicationAlert(id,serialized);
  if(a&&b&&JSON.stringify(a)!==JSON.stringify(b)||data?.owner===owner&&!a||serialized?.owner===owner&&!b){unverified=true;continue;}
  const exact=a??b,native=obj(row!.trigger);
  if(!exact||ids.get(id)!==1||!native||native.type!=='date'||native.repeats!==false||native.channelId!=='medication-reminders'||!epoch(native.value)||native.value!==exact.atMs||exact.atMs<=checkedAtMs){unverified=true;continue;}
  if(exact.kind==='scheduled'?byId.get(id)!==exact.atMs:
    !resolveMedicationTargetAt(store,exact,now,zone)?.canSnooze||latestMedicationOutcome(store,exact.reminderId,exact.scheduledDate,exact.scheduledTime)?.outcome!=='snoozed'){unverified=true;continue;}
  items.push({kind:exact.kind,atMs:exact.atMs});
 }
 items.sort((a,b)=>a.atMs-b.atMs||a.kind.localeCompare(b.kind));
 return {checkedAtMs,items,expectedRegular:expected.length,unverified};
}
