import {normalizeChatClock,resolveChatTaskDay} from './chatTimeWords';
import {validProjectDate} from './projects';
import type {MedicationStore} from './medication';
export type PrivateReminderPrefill={name:string;times:string[];days?:number[];startDate:string;endDate:string|null};
export type ChatPrivateReminderIntent={kind:'open'|'add'|'clarify'}|{kind:'draft';prefill:PrivateReminderPrefill};
export type ChatPrivateReminderSeed={owner:string;day:string;zone:string;store:MedicationStore;intent:ChatPrivateReminderIntent};
/** Prefix-first by design: a recognized private request is excluded from the
 * optional unsent chat-history draft as soon as the marker is typed. Never use
 * medical names or general conversational context to infer an intent. */
const marker='(?:private|medication|medicine|supplement)\\s+reminders?';
const prefix=new RegExp('^\\s*(?:please\\s+)?'+marker+'\\b','i');
const access=new RegExp('^\\s*(?:please\\s+)?(?:open|show|view|add|create|draft|set up)\\s+(?:(?:my|a|the)\\s+)?'+marker+'\\b','i');
const natural=/^\s*(?:please\s+)?remind me (?:to take|about)\s+(?:my\s+)?(?:medicine|medication|supplement|pill|tablet)s?\b/i;
export function isPrivateReminderText(text:string):boolean{return prefix.test(text)||access.test(text)||natural.test(text);}
export function privateReminderHistoryDraft(text:string):string{return isPrivateReminderText(text)?'':text;}
/** Explicit schedules only: no dose, instructions, source, drug detection, or
 * medical timing inference. An ambiguous request opens a blank private form. */
export function parseChatPrivateReminder(message:string,today:string):ChatPrivateReminderIntent|null{
 if(!isPrivateReminderText(message))return null;
 const text=message.trim().replace(/[.!?]$/,'');
 if(new RegExp('^(?:please\\s+)?(?:open|show|view)\\s+(?:(?:my|the)\\s+)?'+marker+'$','i').test(text)||new RegExp('^'+marker+'$','i').test(text))return {kind:'open'};
 if(new RegExp('^(?:please\\s+)?(?:add|create|draft|set up)\\s+(?:(?:my|a|the)\\s+)?'+marker+'$','i').test(text))return {kind:'add'};
 if(natural.test(text))return {kind:'add'};
 if(!validProjectDate(today)||/[;\r\n]/.test(text))return {kind:'clarify'};
 const body=new RegExp('^(?:please\\s+)?(?:add\\s+(?:a\\s+)?)?'+marker+'\\s*:\\s*(.+)$','i').exec(text)?.[1];
 if(!body)return {kind:'clarify'};
 // A known daily cadence or an exact single date must be provided. Keep
 // labels verbatim; users enter the dose/unit/instruction source privately.
 const daily=/^(.*?)\s+(?:every day|daily)\s+at\s+(.+?)(?:\s+starting\s+(today|tomorrow|\d{4}-\d{2}-\d{2}))?$/i.exec(body);
 // Explicit written weekday grammar only, including a required starting date.
 const weekly=/^(.*?)\s+on\s+((?:mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?)(?:\s+and\s+(?:mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?))*)\s+at\s+(.+?)\s+starting\s+(today|tomorrow|\d{4}-\d{2}-\d{2})$/i.exec(body);
 const single=/^(.*?)\s+(today|tomorrow|on \d{4}-\d{2}-\d{2})\s+at\s+(.+)$/i.exec(body);
 if(!daily&&!single&&!weekly)return {kind:'clarify'};
 const rawName=(weekly?.[1]??daily?.[1]??single?.[1]??'').trim(),name=rawName.replace(/^["“]([^"”]+)["”]$/,'$1');
 if(!name||name.length>100||/[\r\n;]/.test(name))return {kind:'clarify'};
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
