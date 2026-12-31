import type {TaskContext,UserState} from '../rules/types';
import {profileDayKey} from '../clock/profileDay';
import {validProjectDate} from '../planner/projects';
import {verifiedTaskPlannedStart} from '../home/taskPlannedWindow';
import {getTaskReminderTimes} from './taskTiming';
import {reviewTaskReminderCandidates} from './scheduler';

export type ChatTaskReminderRead={kind:'settings'}|{kind:'clarify'}|{kind:'private'}|{kind:'task';title:string;day?:string};
export type ChatTaskReminderSource={tasks:readonly TaskContext[];state:UserState;deviceAlert:boolean|null;accountEnabled:boolean};
const normalize=(s:string)=>s.trim().replace(/\s+/g,' ').toLowerCase();
const dayOffset=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);

const normalizeQuestion=(message:string)=>message.trim().replace(/[’‘]/g,"'").replace(/[.!?]+$/,'').replace(/^(?:x,? |please )/i,'').replace(/ please$/i,'');
const namedQuestion=/^(?:why (?:didn't|did not|don't|do not) (?:you remind me|i get (?:an? |my )?(?:reminder|notification|alert)) (?:about|for)|(?:check|review|show)(?: me)? (?:the |my )?(?:task )?reminder (?:for|about)|why (?:no|was there no) (?:reminder|notification|alert) (?:for|about))(?:\s+([\s\S]*))?$/i;
const privateKind=/^"?(?:my |the )?(?:private|medicine|medication|supplement|pill|tablet)s?\b/i;

/** Redact the unsent form as soon as a private reminder kind is stated.
 * This is classification only, not an inference about drug names/doses. */
export function isPrivateTaskReminderQuestion(message:string):boolean{
 return privateKind.test(namedQuestion.exec(normalizeQuestion(message))?.[1]??'');
}

export function chatTaskReminderRead(message:string,today:string):ChatTaskReminderRead|null{
 const raw=normalizeQuestion(message),query=namedQuestion.exec(raw);
 if(privateKind.test(query?.[1]??''))return {kind:'private'};
 if(/[;\r\n]/.test(raw))return null;
 if(/^(?:open|show|view)(?: me)? (?:my |the )?reminder settings$/i.test(raw))return {kind:'settings'};
 if(!query)return null;
 let title=(query[1]??'').trim(),day:string|undefined;
 if(!validProjectDate(today))return {kind:'clarify'};
 const dated=/^(.*?)(?:(?:\s+on\s+|\s+)(today|tomorrow|yesterday)|\s+on\s+(\d{4}-\d{2}-\d{2}))$/i.exec(title);
 if(dated){
   title=dated[1].trim();
   const when=(dated[2]??dated[3]).toLowerCase();
   day=when==='today'?today:when==='tomorrow'?dayOffset(today,1):when==='yesterday'?dayOffset(today,-1):when;
   if(!validProjectDate(day))return {kind:'clarify'};
 }
 if(title.startsWith('"')&&title.endsWith('"'))title=title.slice(1,-1).trim();
 if(!title||title.length>120||/["|]|\b(?:and then|and (?:add|create|cancel|delete|move|remind|mark|complete|enable|disable|turn))\b/i.test(title))return {kind:'clarify'};
 return {kind:'task',title,...(day?{day}:{})};
}

const unavailable='I can’t verify your saved task reminder plan right now. Refresh Agenda and ask again. Nothing changed.';
const disclaimer='This is the last confirmed plan, not proof of phone registration or delivery. Say “Open reminder settings” to check the device controls.';
const fmt=(ms:number,zone:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms));

/** Read the same canonical current-day/upcoming-pending snapshot used by Agenda.
 * No historical delivery claims, no alarm creation, no mutation. */
export function explainTaskReminder(request:Extract<ChatTaskReminderRead,{kind:'task'}>,source:ChatTaskReminderSource|undefined,scope:{owner:string;today:string;zone:string;now:Date}):string{
 const {owner,today,zone,now}=scope;
 if(!source||!owner||source.state.user_id!==owner||source.state.timezone!==zone||!validProjectDate(today)||profileDayKey(now,zone)!==today||typeof source.accountEnabled!=='boolean'||![true,false,null].includes(source.deviceAlert))return unavailable;
 try{new Intl.DateTimeFormat('en-GB',{timeZone:zone}).format(now);}catch{return unavailable;}
 const last=dayOffset(today,6),seen=new Set<string>();
 for(const task of source.tasks){
   if(!task.id||!task.occurrence_id||seen.has(task.occurrence_id)||!task.occurrence_date||!validProjectDate(task.occurrence_date)||task.occurrence_date<today||task.occurrence_date>last||!task.title?.trim()||!['pending','done','skipped'].includes(task.status??''))return unavailable;
   seen.add(task.occurrence_id);
 }
 if(source.state.nags_enabled!==(source.accountEnabled&&source.deviceAlert===true))return unavailable;
 if(request.day&&(request.day<today||request.day>last))return 'I can check today and the next six days of the current task reminder plan. I can’t verify delivery or the saved settings from a past date. Nothing changed.';
 const matches=source.tasks.filter(t=>normalize(t.title)===normalize(request.title)&&(!request.day||t.occurrence_date===request.day));
 if(!matches.length)return 'I couldn’t find that exact task in today’s entries or the next six days of pending tasks. Check the saved title and date in Agenda. Nothing changed.';
 if(matches.length!==1)return 'More than one saved entry has that title. Ask again with its exact date, like “Check reminder for '+request.title+' on '+today+'”. If there are two on the same date, check the individual entries in Agenda. Nothing changed.';
 const task=matches[0],day=task.occurrence_date!;
 const head='“'+task.title+'” · '+day+' ('+zone+').';
 const settings=!source.accountEnabled?'Saved X reminders are off.':source.deviceAlert===null?'The task phone-alert category isn’t verified on this device.':source.deviceAlert===false?'Task phone alerts are paused on this device.':'Saved X reminders and this device’s task-alert category are on.';
 if(task.status!=='pending')return head+' It is marked '+task.status+' now, so there are no new task alarms to plan for this entry. '+disclaimer;
 if(!task.scheduled_time&&!task.scheduled_at)return head+' There’s no saved task clock, so there is no timed task reminder. '+disclaimer;
 const saved=typeof task.scheduled_at==='string'?task.scheduled_at:task.scheduled_at instanceof Date&&Number.isFinite(+task.scheduled_at)?task.scheduled_at.toISOString():null;
 const start=verifiedTaskPlannedStart({schedule_time:task.scheduled_time??null,scheduled_at:saved,occurrence_date:day},zone);
 if(start===null)return head+' The saved clock and scheduled instant need review. I can’t verify a reminder time. '+disclaimer;
 const timing=getTaskReminderTimes(new Date(start),task.duration_min);
 if(!timing)return unavailable;
 const row=reviewTaskReminderCandidates([task],source.state,now)[0];
 const beat=(label:string,at:number,n:1|2)=>{
   const time=fmt(at,zone),status=row?.beats.find(b=>b.beat===n)?.status;
   if(at<=now.getTime())return label+' '+time+' has passed; I can’t tell whether it appeared then.';
   if(status==='planned')return label+' '+time+' is planned by the saved settings.';
   if(status==='quiet')return label+' '+time+' falls in current quiet hours.';
   if(status==='off')return label+' '+time+' is not planned with the current alert settings.';
   return label+' '+time+' is not a verified reminder candidate.';
 };
 return head+'\n\n'+settings+' '+beat('Start',start,1)+(timing.checkInAt===null?' No duration is saved, so no follow-up check-in is planned.':' '+beat('Check-in',timing.checkInAt,2))+'\n\n'+disclaimer;
}
