import {CHAT_CLOCK_SOURCE,CHAT_DAY_SOURCE,CHAT_WEEKDAY_SOURCE,normalizeChatClockRange,resolveChatTaskDay,CHAT_NAMED_DATE_SOURCE,normalizeChatDateCommas} from './chatTimeWords';
import {studySlotDay,type StudySlotDayWindow,type StudySlotWindow} from './studySlots';
/** Each clause retains the person's own date and explicit clocks until it
 * can be resolved against the live profile calendar. */
export type ChatStudyWindowDraft={dateText:string;window:StudySlotWindow};
const studyCommand=/^(?:please )?(?:plan (?:my )?(?:quiet )?study(?: time)?|find (?:me )?time to study|schedule (?:my )?study)\s+/i;
const agendaCommand=/^(?:please )?(?:plan (?:my )?(?:(?:several|multiple) )?(?:tasks|agenda)|schedule (?:my )?(?:existing )?tasks|find (?:me )?time for my tasks)\s+/i;
const mixedCommand=/^(?:please )?plan (?:my )?tasks (?:and|\+) study\s+/i;
const clause=new RegExp('^('+CHAT_DAY_SOURCE+') from ('+CHAT_CLOCK_SOURCE+') to ('+CHAT_CLOCK_SOURCE+')$','i');
const agendaClause=new RegExp('^('+CHAT_DAY_SOURCE+'|'+CHAT_WEEKDAY_SOURCE+'|'+CHAT_NAMED_DATE_SOURCE+'|\\d{4}-\\d{2}-\\d{2}) from ('+CHAT_CLOCK_SOURCE+') to ('+CHAT_CLOCK_SOURCE+')$','i');
function parseWindowClauses(text:string,command:RegExp,allowBareDate=false):ChatStudyWindowDraft[]|'invalid'|null{
 const cleaned=text.trim().replace(/\s+/g,' ').replace(/[!?]$/,'');
 const prefix=command.exec(cleaned);if(!prefix)return null;
 const body=cleaned.slice(prefix[0].length);
 // Single windows keep using the established parser. Multiple date clauses,
 // including malformed ones, never flatten into a single time or AI request.
 const pieces=normalizeChatDateCommas(body).split(/\s*[;,]\s*(?:and\s+)?|\s+and\s+/i);
 if(pieces.length<2)return null;
 if(pieces.length>7||pieces.some(p=>!p.trim()))return 'invalid';
 const out:ChatStudyWindowDraft[]=[],seen=new Set<string>();
 for(const part of pieces){
  const m=(allowBareDate?agendaClause:clause).exec(part.trim().replace(/[.]$/,''));if(!m)return 'invalid';
  const token=m[1].toLowerCase(),dateText=allowBareDate&&!/^(?:today|tomorrow|on )/.test(token)?'on '+token:token,window=normalizeChatClockRange(m[2],m[3]);
  if(!window||seen.has(dateText))return 'invalid';
  seen.add(dateText);out.push({dateText,window});
 }
 return out;
}
export function parseChatMixedAgendaWindows(text:string):ChatStudyWindowDraft[]|'invalid'|null{return parseWindowClauses(text,mixedCommand,true);}
export function parseChatStudyWindows(text:string):ChatStudyWindowDraft[]|'invalid'|null{return parseWindowClauses(text,studyCommand);}
export function parseChatAgendaWindows(text:string):ChatStudyWindowDraft[]|'invalid'|null{return parseWindowClauses(text,agendaCommand,true);}
export function resolveChatStudyWindows(drafts:readonly ChatStudyWindowDraft[],today:string):StudySlotDayWindow[]|null{
 if(drafts.length<2||drafts.length>7)return null;
 const last=studySlotDay(today,6);if(!last)return null;
 const out:StudySlotDayWindow[]=[],seen=new Set<string>();
 for(const d of drafts){
  const day=resolveChatTaskDay(d.dateText,today),window=normalizeChatClockRange(d.window.start,d.window.end);
  if(!day||day<today||day>last||seen.has(day)||!window)return null;
  seen.add(day);out.push({day,window});
 }
 return out.sort((a,b)=>a.day.localeCompare(b.day));
}

/** A single explicitly dated quiet-study request uses the same profile-date
 * horizon as the multi-day review. No bare calendar date creates a plan. */
export function resolveChatNamedStudyWindow(draft:ChatStudyWindowDraft,today:string):StudySlotWindow|null{
 const day=resolveChatTaskDay(draft.dateText,today),window=normalizeChatClockRange(draft.window.start,draft.window.end);
 const offset=day?Array.from({length:7},(_,i)=>studySlotDay(today,i)).indexOf(day):-1;
 if(!window||offset<0)return null;
 return {...window,dayOffset:offset as 0|1|2|3|4|5|6};
}

/** Accept a navigation seed only as a whole, in its already reviewed calendar.
 * It is not a task or plan receipt and must never become a partial selection. */
export function verifyChatStudyWindowSeed(rows:readonly StudySlotDayWindow[]|undefined,today:string,zone:string,originDay:string|undefined,originZone:string|undefined):StudySlotDayWindow[]|null{
 if(!Array.isArray(rows)||!zone||originDay!==today||originZone!==zone||rows.length<2||rows.length>7)return null;
 const last=studySlotDay(today,6);if(!last)return null;
 const out:StudySlotDayWindow[]=[];let previous='';
 for(const row of rows){
  if(!row||typeof row.day!=='string'||row.day<today||row.day>last||row.day<=previous||
    !Array.from({length:7},(_,i)=>studySlotDay(today,i)).includes(row.day)||!row.window||typeof row.window.start!=='string'||typeof row.window.end!=='string')return null;
  const w=normalizeChatClockRange(row.window.start,row.window.end);
  if(!w||w.start!==row.window.start||w.end!==row.window.end)return null;
  out.push({day:row.day,window:w});previous=row.day;
 }
 return out;
}


/** A navigation-only Agenda seed must still match the owner and entire calendar. */
export type ChatAgendaWindowSeed={owner:string;day:string;zone:string;windows:StudySlotDayWindow[]};
export function verifyChatAgendaWindowSeed(seed:ChatAgendaWindowSeed|undefined,owner:string,today:string,zone:string):StudySlotDayWindow[]|null{
 if(!seed||!owner||seed.owner!==owner)return null;
 return verifyChatStudyWindowSeed(seed.windows,today,zone,seed.day,seed.zone);
}
