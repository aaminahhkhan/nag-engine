import {ISO_WEEKDAYS,WEEKDAY_LABELS,normalizeRoutineDays} from './routineDays';
import {validReviewedTaskDate} from './reviewedTaskCreation';
import {validReminderTime} from '../notifications/studyReminders';
export type ChatTaskCreationDraft={title:string;kind:'one_off'|'routine';clock:string|null;durationMinutes:number|null;targetDay:string;routineDays:number[]|null};
export type ChatTaskCreationRequest={kind:'draft';draft:ChatTaskCreationDraft}|{kind:'clarify'};

const scheduleWord=/\b(?:today|tomorrow|tonight|every|daily|weekdays?|weekends?|weekly|monthly|repeat|remind|(?:next|this) (?:week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:at|by|before|after|until)\s+(?:\d+|noon|midnight|lunch|dinner)|on\s+(?:\d+|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d{4}-\d{2}-\d{2}|\d+\s*(?:am|pm|hours?|minutes?|mins?)|and (?:i )?(?:need|have|want) to)\b/i;
const safeTitle=(title:string)=>!!title&&title.length<=120&&!scheduleWord.test(title)&&!/[;\n]/.test(title);
const nextDate=(today:string)=>new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10);
function parseDays(text:string):number[]|null{
 const clean=text.toLowerCase();
 if(clean==='every day'||clean==='daily')return [...ISO_WEEKDAYS];
 if(clean==='weekdays'||clean==='every weekday')return [1,2,3,4,5];
 if(clean==='weekends'||clean==='every weekend')return [6,7];
 if(!clean.startsWith('on '))return null;
 const names=clean.slice(3).split(/\s*,\s*(?:and\s+)?|\s+and\s+/);
 const values=names.map(name=>WEEKDAY_LABELS.findIndex(d=>d.toLowerCase()===name)+1);
 if(values.some(v=>!v)||new Set(values).size!==values.length)return null;
 return normalizeRoutineDays(values);
}
/** Only explicit supported commands open an editor. Never turn ambiguous
 * timed/recurring language into an unscheduled title or infer dates/AM/PM. */
export function parseTimedChatCreation(message:string,today:string):ChatTaskCreationRequest|null{
 if(!validReviewedTaskDate(today,today))return null;
 const exact=/^(?:please )?(?:add(?: a)? (task|routine)\s*[:–-]\s*|add\s*:\s*|i need to |i have to )(.+)$/i.exec(message.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,''));
 if(!exact)return null;
 const body=exact[2].trim(),explicitRoutine=exact[1]?.toLowerCase()==='routine';
 if(!explicitRoutine&&!/\b(?:at\s+(?:\d+|noon|midnight|lunch|dinner)|every|daily|weekday|weekdays|weekend|weekends|weekly|monthly|repeat|remind)\b/i.test(body))return null;
 if(/[;\n]/.test(message))return {kind:'clarify'};
 let rest=body,minutes:number|null=null;
 const duration=/\s+for\s+(\d{1,4})\s*(?:minutes?|mins?)$/i.exec(rest);
 if(duration){minutes=Number(duration[1]);rest=rest.slice(0,duration.index).trim();}
 if(minutes!==null&&(minutes<1||minutes>1440))return {kind:'clarify'};
 let clock:string|null=null;
 // Accept explicit time after a date or before one; the remaining date
 // phrase is parsed separately. The minutes suffix was stripped first.
 const clockMatch=/\s+at\s+(\d{2}:\d{2})(?=$|\s+(?:starting )?(?:today|tomorrow|on \d{4}-\d{2}-\d{2})$)/i.exec(rest);
 if(clockMatch){
  if(!validReminderTime(clockMatch[1]))return {kind:'clarify'};
  clock=clockMatch[1];rest=(rest.slice(0,clockMatch.index)+rest.slice(clockMatch.index+clockMatch[0].length)).trim();
 }
 const start=/\s+starting (today|tomorrow|on \d{4}-\d{2}-\d{2})$/i.exec(rest);
 if(start)rest=rest.slice(0,start.index).trim();
 const routine=/^(.+?)\s+(every day|daily|weekdays|weekends|every weekday|every weekend|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s*,\s*(?:and\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\s+and\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))*)$/i.exec(rest);
 if(routine){if(!explicitRoutine&&routine[2].toLowerCase().startsWith('on '))return {kind:'clarify'};const title=routine[1].trim(),days=parseDays(routine[2]);if(!days||!safeTitle(title))return {kind:'clarify'};
  const when=start?.[1].toLowerCase(),startDay=when==='tomorrow'?nextDate(today):when?.startsWith('on ')?when.slice(3):today;
  if(!validReviewedTaskDate(startDay,today))return {kind:'clarify'};
  return {kind:'draft',draft:{title,kind:'routine',clock,durationMinutes:minutes,targetDay:startDay,routineDays:days}};
 }
 if(explicitRoutine||start||!clock)return {kind:'clarify'};
 const dated=/^(.+?)\s+(today|tomorrow|on \d{4}-\d{2}-\d{2})$/i.exec(rest);
 const title=(dated?.[1]??rest).trim(),when=dated?.[2].toLowerCase();
 const day=when==='tomorrow'?nextDate(today):when?.startsWith('on ')?when.slice(3):today;
 if(!safeTitle(title)||!validReviewedTaskDate(day,today))return {kind:'clarify'};
 return {kind:'draft',draft:{title,kind:'one_off',clock,durationMinutes:minutes,targetDay:day,routineDays:null}};
}
