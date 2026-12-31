import {normalizeChatClock,resolveChatTaskDay} from './chatTimeWords';
import {validProjectDate} from './projects';
import {resolveMedicationTargetAt,type MedicationRecord,type MedicationStore,type MedicationSlotTarget} from './medication';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import type {ProgressWindow} from './progressHistory';
export type PrivateReminderPrefill={name:string;times:string[];days?:number[];startDate:string;endDate:string|null};
export type MedicationHistoryFilter={kind:'all'}|{kind:'period';days:ProgressWindow;end:string}|{kind:'date';date:string};
export type PrivateOutcomeLookup={name:string;date:string;time:string;relative:boolean};
export type ChatPrivateReminderIntent={kind:'open'|'add'|'clarify'|'clarify_history'|'clarify_outcome'}|{kind:'draft';prefill:PrivateReminderPrefill}|{kind:'history';filter:MedicationHistoryFilter}|{kind:'outcome';lookup:PrivateOutcomeLookup};
export type ChatPrivateReminderSeed={owner:string;day:string;zone:string;store:MedicationStore;intent:ChatPrivateReminderIntent};
/** Prefix-first by design: a recognized private request is excluded from the
 * optional unsent chat-history draft as soon as the marker is typed. Never use
 * medical names or general conversational context to infer an intent. */
const marker='(?:private|medication|medicine|supplement)\\s+reminders?';
const prefix=new RegExp('^\\s*(?:please\\s+)?'+marker+'\\b','i');
const access=new RegExp('^\\s*(?:please\\s+)?(?:open|show|view|add|create|draft|set up)\\s+(?:(?:my|a|the)\\s+)?'+marker+'\\b','i');
const historyPrefix=/^\s*(?:please\s+)?(?:(?:open|show|view|review)\s+(?:me\s+)?(?:(?:my|the)\s+)?)?(?:private\s+reminders?|medication(?:\s+reminders?)?|medicine(?:\s+reminders?)?|supplement(?:\s+reminders?)?)\s+(?:correction\s+)?history\b/i;
const natural=/^\s*(?:please\s+)?remind me (?:to take|about)\s+(?:my\s+)?(?:medicine|medication|supplement|pill|tablet)s?\b/i;
// Explicit personal reports are private even when the schedule is incomplete.
// Do not infer medicine names from arbitrary conversation or log an outcome from text.
const outcomePrefix=/^\s*(?:please\s+)?(?:i\s+(?:took|skipped|missed|did not take|didn't take)|review(?: the)?|review my|show my)\s+(?:my\s+)?(?:medicine|medication|supplement|pill|tablet)s?\b/i;
function parseOutcome(text:string,today:string):ChatPrivateReminderIntent|null{
 const prefix=outcomePrefix.exec(text);if(!prefix)return null;
 const invalid={kind:'clarify_outcome'} as const;
 if(!validProjectDate(today)||/[;\r\n]/.test(text))return invalid;
 const match=/^\s+(?:called|named)\s+(.+?)\s+scheduled\s+(today|yesterday|on \d{4}-\d{2}-\d{2})\s+at\s+(.+)$/i.exec(text.slice(prefix[0].length));
 if(!match)return invalid;
 const name=match[1].trim().replace(/^["“]([^"”]+)["”]$/,'$1');
 const relative=!match[2].toLowerCase().startsWith('on '),day=match[2].toLowerCase();
 const date=day==='today'?today:day==='yesterday'?new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10):day.slice(3);
 const time=normalizeChatClock(match[3]);
 if(!name||name.length>100||!validProjectDate(date)||relative&&date>today||!time)return invalid;
 return {kind:'outcome',lookup:{name,date,time,relative}};
}
/** Only exact saved names and real elapsed scheduled slots are eligible.
 * A relative date is not interpreted in a different pinned reminder timezone.
 * Never choose between duplicate reminders, infer adherence or change a schedule. */
export function matchingPrivateOutcomeSlots(store:MedicationStore,lookup:PrivateOutcomeLookup,now:Date,profileZone:string):MedicationSlotTarget[]{
 return store.reminders.flatMap(reminder=>{
  if(reminder.name.trim().toLocaleLowerCase()!==lookup.name.trim().toLocaleLowerCase())return [];
  const target={reminderId:reminder.id,scheduledDate:lookup.date,scheduledTime:lookup.time};
  const slot=resolveMedicationTargetAt(store,target,now,profileZone);
  if(!slot||lookup.relative&&slot.zone!==profileZone)return [];
  const due=uniqueWallTimeDate(slot.date,slot.time,slot.zone);
  return due&&due.getTime()<=now.getTime()?[target]:[];
 });
}
export function isPrivateReminderText(text:string):boolean{return prefix.test(text)||access.test(text)||natural.test(text)||historyPrefix.test(text)||outcomePrefix.test(text);}
export function privateReminderHistoryDraft(text:string):string{return isPrivateReminderText(text)?'':text;}
/** Filter by the original scheduled date, never the correction timestamp or
 * the current profile zone. Preserve every correction and legacy entry. */
export function medicationHistoryRange(filter:MedicationHistoryFilter):{start:string;end:string}|null{
 if(!filter||filter.kind==='all')return null;
 if(filter.kind==='date')return validProjectDate(filter.date)?{start:filter.date,end:filter.date}:null;
 if(filter.kind!=='period'||![7,14,30].includes(filter.days)||!validProjectDate(filter.end))return null;
 const start=new Date(Date.parse(filter.end+'T00:00:00Z')+(1-filter.days)*86400000).toISOString().slice(0,10);
 return validProjectDate(start)?{start,end:filter.end}:null;
}
export function medicationHistoryRecords(records:readonly MedicationRecord[],filter:MedicationHistoryFilter):MedicationRecord[]{
 const range=medicationHistoryRange(filter);
 if(filter.kind!=='all'&&!range)return [];
 return [...records].reverse().filter(record=>!range||(record.scheduledDate>=range.start&&record.scheduledDate<=range.end));
}
/** Explicit history commands are private, read-only navigation. A malformed
 * range must not fall through to a new reminder/medication editor. */
function parseReminderHistory(text:string,today:string):ChatPrivateReminderIntent|null{
 const match=historyPrefix.exec(text);if(!match)return null;
 const invalid={kind:'clarify_history'} as const;
 if(!validProjectDate(today)||/[;\r\n]/.test(text))return invalid;
 const tail=text.slice(match[0].length).trim().toLowerCase();
 if(!tail)return {kind:'history',filter:{kind:'all'}};
 const period=/^(?:for )?(?:the )?(?:last|past) (7|14|30) days$/.exec(tail);
 if(period){const filter:MedicationHistoryFilter={kind:'period',days:Number(period[1]) as ProgressWindow,end:today};return medicationHistoryRange(filter)?{kind:'history',filter}:invalid;}
 const date=/^(?:on |for )?(today|yesterday|\d{4}-\d{2}-\d{2})$/.exec(tail);
 if(!date)return invalid;
 const value=date[1]==='today'?today:date[1]==='yesterday'?new Date(Date.parse(today+'T00:00:00Z')-86400000).toISOString().slice(0,10):date[1];
 return value&&validProjectDate(value)?{kind:'history',filter:{kind:'date',date:value}}:invalid;
}
/** Explicit schedules only: no dose, instructions, source, drug detection, or
 * medical timing inference. An ambiguous request opens a blank private form. */
export function parseChatPrivateReminder(message:string,today:string):ChatPrivateReminderIntent|null{
 if(!isPrivateReminderText(message))return null;
 const text=message.trim().replace(/[.!?]$/,'');
 const history=parseReminderHistory(text,today);if(history)return history;
 if(new RegExp('^(?:please\\s+)?(?:open|show|view)\\s+(?:(?:my|the)\\s+)?'+marker+'$','i').test(text)||new RegExp('^'+marker+'$','i').test(text))return {kind:'open'};
 if(new RegExp('^(?:please\\s+)?(?:add|create|draft|set up)\\s+(?:(?:my|a|the)\\s+)?'+marker+'$','i').test(text))return {kind:'add'};
 const outcome=parseOutcome(text,today);if(outcome)return outcome;
 // Explicitly named first-person requests can reuse the same reviewed
 // schedule grammar. A generic medicine/pill request is still a blank
 // editor: never infer a drug, dose, cadence or time from conversation.
 const naturalMatch=natural.exec(text);
 const named=naturalMatch&&/^\s+(?:called|named)\b/i.exec(text.slice(naturalMatch[0].length));
 if(naturalMatch&&!named)return {kind:'add'};
 if(!validProjectDate(today)||/[;\r\n]/.test(text))return {kind:'clarify'};
 let body=named?text.slice(naturalMatch![0].length+named[0].length).trim():new RegExp('^(?:please\\s+)?(?:add\\s+(?:a\\s+)?)?'+marker+'\\s*:\\s*(.+)$','i').exec(text)?.[1];
 if(!body)return {kind:'clarify'};
 if(named){
  // Accept the two common clock-before-cadence/clock-before-date
  // word orders, by normalizing only the explicit whole clause.
  const clockDaily=/^(.*?)\s+at\s+(.+?)\s+(every day|daily)(?:\s+starting\s+(today|tomorrow|\d{4}-\d{2}-\d{2}))?$/i.exec(body);
  const clockDate=/^(.*?)\s+at\s+(.+?)\s+(today|tomorrow|on \d{4}-\d{2}-\d{2})$/i.exec(body);
  const exactClocks=(value:string)=>value.split(/\s+and\s+/i).every(clock=>normalizeChatClock(clock)!==null);
  if(clockDaily&&exactClocks(clockDaily[2]))body=clockDaily[1]+' '+clockDaily[3]+' at '+clockDaily[2]+(clockDaily[4]?' starting '+clockDaily[4]:'');
  else if(clockDate&&exactClocks(clockDate[2]))body=clockDate[1]+' '+clockDate[3]+' at '+clockDate[2];
 }
 // A known daily cadence or an exact single date must be provided. Keep
 // labels verbatim; users enter the dose/unit/instruction source privately.
 const daily=/^(.*?)\s+(?:every day|daily)\s+at\s+(.+?)(?:\s+starting\s+(today|tomorrow|\d{4}-\d{2}-\d{2}))?$/i.exec(body);
 // Explicit written weekday grammar only, including a required starting date.
 const weekly=/^(.*?)\s+on\s+((?:mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?)(?:\s+and\s+(?:mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?))*)\s+at\s+(.+?)\s+starting\s+(today|tomorrow|\d{4}-\d{2}-\d{2})$/i.exec(body);
 const single=/^(.*?)\s+(today|tomorrow|on \d{4}-\d{2}-\d{2})\s+at\s+(.+)$/i.exec(body);
 if(!daily&&!single&&!weekly)return {kind:'clarify'};
 const rawName=(weekly?.[1]??daily?.[1]??single?.[1]??'').trim(),name=rawName.replace(/^["“]([^"”]+)["”]$/,'$1');
 if(!name||name.length>100||/[\r\n;]/.test(name))return {kind:'clarify'};
 if(named&&!/^["“][^"”]+["”]$/.test(rawName)&&/\b(?:at|starting|every day|daily|today|tomorrow)\b/i.test(name))return {kind:'clarify'};
 const rawClocks=weekly?.[3]??daily?.[2]??single?.[3]??'';
 const clocks=rawClocks.split(/\s+and\s+/i);if(!clocks.length||clocks.length>8)return {kind:'clarify'};
 const times=clocks.map(normalizeChatClock);if(times.some(time=>time===null)||new Set(times).size!==times.length)return {kind:'clarify'};
 const dayText=(weekly?.[4]??daily?.[3]??single?.[2]??'today').toLowerCase();
 const startDate=resolveChatTaskDay(/^\d{4}-/.test(dayText)?'on '+dayText:dayText,today);
 if(!startDate||startDate<today)return {kind:'clarify'};
 const days=weekly?weekly[2].toLowerCase().split(/\s+and\s+/).map(day=>['sunday','monday','tuesday','wednesday','thursday','friday','saturday'].indexOf(day.replace(/s$/,''))):undefined;
 if(days&&(days.some(day=>day<0)||new Set(days).size!==days.length))return {kind:'clarify'};
 return {kind:'draft',prefill:{name,...(days?{days:days.sort((a,b)=>a-b)}:{}),times:(times as string[]).sort(),startDate,endDate:single?startDate:null}};
}
