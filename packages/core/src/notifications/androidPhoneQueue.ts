import {parseTaskReminderTarget,parseStudyReminderIdentifier} from './plannerReminderTarget';
import {parseProtectedReminderTarget} from './protectedReminders';
import {parsePrayerReminderTarget,prayerReminderIdentifier} from './prayerReminders';
import type {DeviceAlertCategory,DeviceAlertPreferences} from './deviceAlertCategories';

export type QueuedPhoneAlert={category:DeviceAlertCategory;kind:'task-start'|'task-check-in'|'study'|'care'|'prayer';atMs:number};
export type AndroidPhoneQueueSnapshot={checkedAtMs:number;items:QueuedPhoneAlert[];unverified:boolean};
const record=(v:unknown):Record<string,unknown>|null=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:null;
const ms=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0&&v<=8640000000000000;
type OwnedTarget=QueuedPhoneAlert&{owner:string};

/** Only the app's exact same-owner task/study/care identifiers and intended
 * instant. No title, body, medication identity, task ID or foreign owner is
 * ever returned to the caller/display. Older task-wide requests are unknown. */
function target(identifier:string,raw:unknown):OwnedTarget|null{
 const data=record(raw);if(!data)return null;
 if(data.kind==='task-reminder'){
  const t=parseTaskReminderTarget(data);
  if(!t||identifier!==`task_occurrence:${t.occurrenceId}_beat${t.beat}`||data.lifeQuestAtMs!==t.atMs)return null;
  return {category:'task',kind:t.beat===1?'task-start':'task-check-in',owner:t.owner,atMs:t.atMs};
 }
 if(data.kind==='study-reminder'){
  const t=parseStudyReminderIdentifier(identifier);
  return t?{category:'study',kind:'study',owner:t.owner,atMs:t.atMs}:null;
 }
 if(data.kind==='prayer-reminder'){
  const t=parsePrayerReminderTarget(data);
  return t&&identifier===prayerReminderIdentifier(t)?{category:'prayer',kind:'prayer',owner:t.owner,atMs:t.atMs}:null;
 }
 if(data.kind==='protected-reminder'){
  const t=parseProtectedReminderTarget(data);
  if(!t||identifier!=='lq-protected:'+JSON.stringify([t.owner,t.windowId,t.day,t.clock,t.zone,t.atMs]))return null;
  return {category:'care',kind:'care',owner:t.owner,atMs:t.atMs};
 }
 return null;
}

/** Android Expo DateTrigger serializes its actual native timestamp as
 * {type:'date',repeats:false,value:<epoch ms>,channelId}. Do not substitute
 * the intended timestamp when the native trigger is missing or mismatched.
 * This is a read-only projection of the pending request registry, not proof
 * of a future notification delivery (or a check of the canonical plan). */
export function inspectAndroidPhoneQueue(raw:unknown,owner:string,now:Date):AndroidPhoneQueueSnapshot|null{
 const checkedAtMs=now.getTime();
 if(!owner||!ms(checkedAtMs)||!Array.isArray(raw)||raw.length>2000)return null;
 const items:QueuedPhoneAlert[]=[];let unverified=false;
 const seen=new Set<string>(),duplicates=new Set<string>();
 for(const entry of raw){
  const row=record(entry),identifier=row?.identifier;
  if(typeof identifier!=='string'||!(identifier.startsWith('task_')||identifier.startsWith('lq-study:')||identifier.startsWith('lq-protected:')||identifier.startsWith('lq-prayer:')))continue;
  if(seen.has(identifier))duplicates.add(identifier);seen.add(identifier);
 }
 for(const entry of raw){
  const row=record(entry),identifier=row?.identifier;
  if(typeof identifier!=='string'||!(identifier.startsWith('task_')||identifier.startsWith('lq-study:')||identifier.startsWith('lq-protected:')||identifier.startsWith('lq-prayer:')))continue;
  // Medication has an independent private store and explicitly opened queue
  // review. Never expose its counts/times in this general Settings projection.
  const content=record(row!.content);
  let a=target(identifier,content?.data),b:OwnedTarget|null=null;
  if(typeof content?.dataString==='string'&&content.dataString.length<=8192){
   try{b=target(identifier,JSON.parse(content.dataString));}catch{/* unverified */}
  }
  // Do not disclose the existence of another account's verified request.
  if((a&&a.owner!==owner)||(b&&b.owner!==owner)){if(a?.owner===owner||b?.owner===owner)unverified=true;continue;}
  if(a&&b&&(a.owner!==b.owner||a.atMs!==b.atMs||a.kind!==b.kind)){unverified=true;continue;}
  const exact=a??b;
  const native=record(row!.trigger);
  if(!exact||duplicates.has(identifier)||!native||native.type!=='date'||native.repeats!==false||
    native.channelId!=='task-reminders'||!ms(native.value)||native.value!==exact.atMs||exact.atMs<=checkedAtMs){unverified=true;continue;}
  items.push({category:exact.category,kind:exact.kind,atMs:exact.atMs});
 }
 items.sort((a,b)=>a.atMs-b.atMs||a.kind.localeCompare(b.kind));
 return {checkedAtMs,items,unverified};
}

export function pausedQueuedPhoneAlerts(snapshot:AndroidPhoneQueueSnapshot,savedGlobal:boolean,selected:DeviceAlertPreferences|null):number{
 return snapshot.items.filter(row=>!savedGlobal||selected?.[row.category]===false).length;
}
