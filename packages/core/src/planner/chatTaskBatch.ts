import { validProjectDate } from './projects';
import {validLifeQuestTimezone} from './onboarding';
import {profileDayKey} from '../clock/profileDay';
import {parseChatTaskMetadata} from './chatTaskMetadata';
import {separateChatTaskTitle,reviewedChatTaskTitle} from './chatTaskTitle';
import { normalizeRoutineDays } from './routineDays';
import {CHAT_DAY_SOURCE,splitChatDuration,resolveChatTaskDay,containsUnresolvedChatSchedule,hasChatCalendarDateHint} from './chatTimeWords';

export type ChatTaskLine = { title: string; durationMinutes: number | null };
export type ChatTaskBatchRow = ChatTaskLine & { effort: number; important: boolean; day: string; kind?:'one_off'|'routine'; routineDays?:number[] };
export type TaskBatchCalendar = {owner:string;day:string;zone:string};
export type ChatTaskBatch = { id: string; rows: ChatTaskBatchRow[]; calendar?:TaskBatchCalendar };
const MAX_ROWS = 8;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Split only explicit list separators, never the word "and" inside a title.
// Unrecognised time/recurrence language requires a new message rather than
// quietly converting a scheduled commitment into an unscheduled task.
export function parseChatTaskList(message: string): ChatTaskLine[] | null {
  const lines=splitTaskList(message);
  if(!lines)return null;
  const rows=lines.map(parsePlainTaskLine);
  return rows.every((row):row is ChatTaskLine=>row!==null)?rows:null;
}

function splitTaskList(message:string,minimum:1|2=2):string[]|null{
  const explicit = /^(?:please )?add\s+(?:these\s+)?tasks\s*[:\-]\s*([\s\S]+)$/i.exec(message.trim());
  if(!explicit||message.length>2400)return null;
  const lines=explicit[1].trim().split(/;|\r?\n/).map(s=>s.trim().replace(/^[-•]\s+|^\d+[.)]\s+/,''));
  return lines.length>=minimum&&lines.length<=MAX_ROWS&&lines.every(Boolean)?lines:null;
}

function parsePlainTaskLine(line:string):ChatTaskLine|null{
  const parsed=splitChatDuration(line.replace(/[.!]+$/,'').trim());
  const title=parsed.body.trim(),durationMinutes=parsed.minutes;
  return parsed.invalid||title.includes('|')||!title||title.length>120||containsUnresolvedChatSchedule(title)?null:{title,durationMinutes};
}

/** Keep individually authored dates in the same exact reviewed task batch.
 * An omitted date is the current profile day (visible/editable in review).
 * Time, recurrence and unresolved schedule language reject the entire list. */
export function parseDatedChatTaskList(message:string,today:string,minimum:1|2=2):{rows:ChatTaskBatchRow[];hasExplicitDates:boolean}|null{
  const lines=splitTaskList(message,minimum);
  if(!lines||!validProjectDate(today))return null;
  const rows:ChatTaskBatchRow[]=[];
  let hasExplicitDates=false;
  for(const line of lines){
    const attributes=parseChatTaskMetadata(line);
    if(!attributes)return null;
    const dated=parseDatedChatTask('Add task: '+attributes.body,today);
    if(dated?.kind==='clarify')return null;
    if(dated?.kind==='draft'){rows.push({...dated.row,...attributes.metadata});hasExplicitDates=true;continue;}
    const plain=parsePlainTaskLine(attributes.body);
    if(!plain)return null;
    rows.push({...plain,effort:2,important:false,day:today,...attributes.metadata});
  }
  return {rows,hasExplicitDates};
}

export type DatedChatTask={kind:'draft';row:ChatTaskBatchRow}|{kind:'clarify'};
/** Explicit dated task requests preserve their reviewed profile date. A
 * deadline, recurring task or timed reminder cannot be flattened into a
 * date-only task by this parser. */
export function parseDatedChatTask(message:string,today:string):DatedChatTask|null{
 const n=message.trim().replace(/’/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const explicit=/^(?:please )?(?:add(?: a)? task\s*[:–-]\s*|add\s*:\s*|i need to |i have to )(.+)$/i.exec(n);
 if(!explicit||!validProjectDate(today))return null;
 const named=separateChatTaskTitle(explicit[1]);
 if(!named)return {kind:'clarify'};
 const attributes=parseChatTaskMetadata(named.body);
 if(!attributes)return {kind:'clarify'};
 const {body,metadata}=attributes;
 const dateWords=/\b(?:today|tomorrow|tonight|(?:this|next) (?:week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:on )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d{4}-\d{2}-\d{2})\b/i;
 if(!dateWords.test(body)&&!hasChatCalendarDateHint(body)){
  if(!Object.keys(metadata).length&&named.literal===null)return null;
  const plain=parsePlainTaskLine(body);
  const title=plain?reviewedChatTaskTitle(plain.title,named.literal,false):null;
  return plain&&title&&!/[;\n]/.test(message)?{kind:'draft',row:{...plain,title,effort:2,important:false,day:today,...metadata}}:{kind:'clarify'};
 }
 const parsed=splitChatDuration(body),minutes=parsed.minutes;
 const match=new RegExp('^(.+?)\\s+('+CHAT_DAY_SOURCE+')$','i').exec(parsed.body);
 if(parsed.invalid||!match||/[;\n]/.test(message))return {kind:'clarify'};
 const title=reviewedChatTaskTitle(match[1].trim(),named.literal,true),day=resolveChatTaskDay(match[2],today);
 if(!title||!day)return {kind:'clarify'};
 return {kind:'draft',row:{title,durationMinutes:minutes,effort:2,important:false,day,...metadata}};
}
export function validTaskBatchCalendar(value:unknown):value is TaskBatchCalendar{
 if(!value||typeof value!=='object')return false;
 const cal=value as TaskBatchCalendar;
 return Object.keys(cal).length===3&&typeof cal.owner==='string'&&uuid.test(cal.owner)&&typeof cal.day==='string'&&validProjectDate(cal.day)&&typeof cal.zone==='string'&&validLifeQuestTimezone(cal.zone);
}
export function taskBatchCalendarCurrent(calendar:TaskBatchCalendar|undefined,owner:string,day:string,zone:string,now:Date):boolean{
 return validTaskBatchCalendar(calendar)&&calendar.owner===owner&&calendar.day===day&&calendar.zone===zone&&profileDayKey(now,zone)===day;
}
export function validateChatTaskBatch(value: unknown): value is ChatTaskBatch {
  if(!value || typeof value!=='object')return false;
  const batch=value as ChatTaskBatch;
  return typeof batch.id==='string' && uuid.test(batch.id) && (batch.calendar===undefined||validTaskBatchCalendar(batch.calendar)) && Array.isArray(batch.rows) && batch.rows.length>=1 && batch.rows.length<=MAX_ROWS &&
    batch.rows.every(row=>row && typeof row.title==='string' && row.title.trim().length>0 && row.title===row.title.trim() && row.title.length<=120 &&
      (row.durationMinutes===null || (Number.isInteger(row.durationMinutes) && row.durationMinutes!>=1 && row.durationMinutes!<=1440)) &&
      Number.isInteger(row.effort) && row.effort>=1 && row.effort<=5 && typeof row.important==='boolean' && typeof row.day==='string' && validProjectDate(row.day) && row.day.length===10 &&
      (row.kind==='routine'?!!normalizeRoutineDays(row.routineDays)&&normalizeRoutineDays(row.routineDays)!.length===row.routineDays!.length:
        (row.kind===undefined||row.kind==='one_off')&&row.routineDays===undefined));
}
