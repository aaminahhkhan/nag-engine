import { validProjectDate } from './projects';
import { normalizeRoutineDays } from './routineDays';

export type ChatTaskLine = { title: string; durationMinutes: number | null };
export type ChatTaskBatchRow = ChatTaskLine & { effort: number; important: boolean; day: string; kind?:'one_off'|'routine'; routineDays?:number[] };
export type ChatTaskBatch = { id: string; rows: ChatTaskBatchRow[] };
const MAX_ROWS = 8;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Split only explicit list separators, never the word "and" inside a title.
// Unrecognised time/recurrence language requires a new message rather than
// quietly converting a scheduled commitment into an unscheduled task.
export function parseChatTaskList(message: string): ChatTaskLine[] | null {
  const explicit = /^add\s+(?:these\s+)?tasks\s*[:\-]\s*([\s\S]+)$/i.exec(message.trim());
  if (!explicit) return null;
  const lines = explicit[1].trim().split(/;|\r?\n/).map(s=>s.trim().replace(/^[-•]\s+|^\d+[.)]\s+/,''));
  if (lines.length < 2 || lines.length > MAX_ROWS) return null;
  const rows: ChatTaskLine[] = [];
  for (const line of lines) {
    const duration = /\s+for\s+(\d{1,4})\s*(?:minutes?|mins?)\.?$/i.exec(line);
    const title = (duration ? line.slice(0,duration.index) : line).trim().replace(/[.!]+$/,'').trim();
    if (!title || title.length>120 || /\b(?:tomorrow|today|tonight|every|daily|weekly|monthly|remind|repeat|next\s+(?:week|month|year)|(?:at|by|before|after)\s+(?:\d|noon|midnight|lunch|dinner)|on\s+\d|(?:on|by|before|after|this|next)\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d{4}-\d{2}-\d{2}|\d+\s*(?:am|pm|hours?|minutes?|mins?))\b/i.test(title)) return null;
    const durationMinutes=duration?Number(duration[1]):null;
    if(durationMinutes!==null && (durationMinutes<1 || durationMinutes>1440))return null;
    rows.push({title,durationMinutes});
  }
  return rows;
}

export type DatedChatTask={kind:'draft';row:ChatTaskBatchRow}|{kind:'clarify'};
/** Explicit dated task requests preserve their reviewed profile date. A
 * deadline, recurring task or timed reminder cannot be flattened into a
 * date-only task by this parser. */
export function parseDatedChatTask(message:string,today:string):DatedChatTask|null{
 const n=message.trim().replace(/’/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const explicit=/^(?:please )?(?:add(?: a)? task\s*[:–-]\s*|add\s*:\s*|i need to |i have to )(.+)$/i.exec(n);
 if(!explicit||!validProjectDate(today))return null;
 let body=explicit[1].trim(),minutes:number|null=null;
 const dateWords=/\b(?:today|tomorrow|tonight|(?:this|next) (?:week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:on )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|\d{4}-\d{2}-\d{2})\b/i;
 if(!dateWords.test(body))return null;
 // Allow one duration either before or after the exact date.
 const duration=/\s+for\s+(\d{1,4})\s*(?:minutes?|mins?)(?=\s+(?:today|tomorrow|on \d{4}-\d{2}-\d{2})$|$)/i.exec(body);
 if(duration){minutes=Number(duration[1]);body=(body.slice(0,duration.index)+body.slice(duration.index+duration[0].length)).trim();}
 const match=/^(.+?)\s+(today|tomorrow|on \d{4}-\d{2}-\d{2})$/i.exec(body);
 if(!match||minutes!==null&&(minutes<1||minutes>1440))return {kind:'clarify'};
 const title=match[1].trim(),date=match[2].toLowerCase();
 if(!title||title.length>120||dateWords.test(title)||/\b(?:by|before|after|until|at|on|for)$/.test(title.toLowerCase())||/[;\n]|\b(?:every|daily|weekly|monthly|repeat|remind|(?:at|by|before|after)\s+(?:\d|noon|midnight|lunch|dinner)|\d+\s*(?:am|pm|hours?|minutes?|mins?)|and (?:i )?(?:need|have|want) to)\b/i.test(title))return {kind:'clarify'};
 let day=today;
 if(date==='tomorrow'){const next=new Date(today+'T00:00:00Z');next.setUTCDate(next.getUTCDate()+1);day=next.toISOString().slice(0,10);}
 else if(date!=='today')day=date.slice(3);
 if(!validProjectDate(day)||day<today||(Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000>365)return {kind:'clarify'};
 return {kind:'draft',row:{title,durationMinutes:minutes,effort:2,important:false,day}};
}
export function validateChatTaskBatch(value: unknown): value is ChatTaskBatch {
  if(!value || typeof value!=='object')return false;
  const batch=value as ChatTaskBatch;
  return typeof batch.id==='string' && uuid.test(batch.id) && Array.isArray(batch.rows) && batch.rows.length>=1 && batch.rows.length<=MAX_ROWS &&
    batch.rows.every(row=>row && typeof row.title==='string' && row.title.trim().length>0 && row.title===row.title.trim() && row.title.length<=120 &&
      (row.durationMinutes===null || (Number.isInteger(row.durationMinutes) && row.durationMinutes!>=1 && row.durationMinutes!<=1440)) &&
      Number.isInteger(row.effort) && row.effort>=1 && row.effort<=5 && typeof row.important==='boolean' && typeof row.day==='string' && validProjectDate(row.day) && row.day.length===10 &&
      (row.kind==='routine'?!!normalizeRoutineDays(row.routineDays)&&normalizeRoutineDays(row.routineDays)!.length===row.routineDays!.length:
        (row.kind===undefined||row.kind==='one_off')&&row.routineDays===undefined));
}
