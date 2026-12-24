import {validReviewedTaskDate} from './reviewedTaskCreation';
import {validReminderTime} from '../notifications/studyReminders';
import {ISO_WEEKDAYS,WEEKDAY_LABELS,normalizeRoutineDays} from './routineDays';

/** Exact clocks only: AM/PM is explicitly stated. Bare "3" and mixed
 * 24-hour/AM wording are ambiguous, never guessed. */
export function normalizeChatClock(value:string):string|null{
 const text=value.trim().toLowerCase();
 if(text==='noon')return '12:00';
 if(text==='midnight')return '00:00';
 if(validReminderTime(text))return text;
 const m=/^(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*([ap])\.?m\.?$/.exec(text);
 if(!m)return null;
 const hour=Number(m[1])%12+(m[3]==='p'?12:0);
 return String(hour).padStart(2,'0')+':'+(m[2]??'00');
}

/** A weekday explicitly introduced by "on" means the next strictly future
 * matching day. Same-day weekday wording can mean today or next week, so
 * require the person to say today or provide the date instead. */
export function resolveChatTaskDay(value:string,today:string):string|null{
 if(!validReviewedTaskDate(today,today))return null;
 const text=value.trim().toLowerCase(),date=new Date(today+'T00:00:00Z');
 if(text==='today')return today;
 if(text==='tomorrow'){date.setUTCDate(date.getUTCDate()+1);return date.toISOString().slice(0,10);}
 const explicit=/^on (\d{4}-\d{2}-\d{2})$/.exec(text);
 if(explicit)return validReviewedTaskDate(explicit[1],today)?explicit[1]:null;
 const weekday=/^on (monday|tuesday|wednesday|thursday|friday|saturday|sunday)$/.exec(text);
 if(!weekday)return null;
 const target=WEEKDAY_LABELS.findIndex(day=>day.toLowerCase()===weekday[1])+1;
 const current=date.getUTCDay()||7,delta=(target-current+7)%7;
 if(!target||!delta)return null;
 date.setUTCDate(date.getUTCDate()+delta);return date.toISOString().slice(0,10);
}

/** Only simple unambiguous duration suffixes. Invalid exact numbers are
 * returned as null so the caller can request clarification, not flatten. */
export function normalizeChatDuration(value:string):number|null{
 const text=value.trim().toLowerCase().replace(/\s+/g,' ');
 if(text==='half an hour'||text==='half a hour')return 30;
 if(text==='an hour'||text==='a hour'||text==='one hour')return 60;
 const minutes=/^(\d{1,4})\s*(?:minutes?|mins?)$/.exec(text);
 const hours=/^(\d{1,3})\s*hours?(?:\s+(?:and\s+)?(\d{1,2})\s*(?:minutes?|mins?))?$/.exec(text);
 const n=minutes?Number(minutes[1]):hours&&Number(hours[2]??0)<60?Number(hours[1])*60+Number(hours[2]??0):null;
 return n!==null&&n>=1&&n<=1440?n:null;
}

/** Shared explicit suffix grammar. Keep the sources in one place so the
 * timed, date-only, list and untimed paths do not disagree. Matching a
 * candidate does not establish validity; normalize before constructing it. */
export const CHAT_WEEKDAY_SOURCE='(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)';
export const CHAT_DAY_SOURCE='(?:today|tomorrow|on (?:\\d{4}-\\d{2}-\\d{2}|'+CHAT_WEEKDAY_SOURCE+'))';
export const CHAT_CLOCK_SOURCE='(?:\\d{1,2}(?::\\d{2})?\\s*[ap]\\.?m\\.?|\\d{1,2}:\\d{2}|noon|midnight|\\d{1,2})';
export const CHAT_DURATION_SOURCE='(?:\\d{1,4}\\s*(?:minutes?|mins?)|\\d{1,4}\\s*hours?(?:\\s+(?:and\\s+)?\\d{1,3}\\s*(?:minutes?|mins?))?|(?:half\\s+)?(?:an|a|one)\\s+hour)';
const durationSuffix=new RegExp('\\s+for\\s+('+CHAT_DURATION_SOURCE+')(?=$|\\s+(?:today\\b|tomorrow\\b|on\\s|starting\\s|at\\s|every\\s|daily\\b|weekdays?\\b|weekends?\\b))','i');
export type ChatDurationSplit={body:string;minutes:number|null;invalid:boolean};
/** Accept an exact duration at the end, or before another explicitly parsed
 * schedule clause. Unsupported residual time words are rejected by the
 * caller, never saved as part of the task's title. */
export function splitChatDuration(body:string):ChatDurationSplit{
 const match=durationSuffix.exec(body);
 if(!match)return {body,minutes:null,invalid:false};
 const minutes=normalizeChatDuration(match[1]);
 return {body:(body.slice(0,match.index)+body.slice(match.index+match[0].length)).trim(),minutes,invalid:minutes===null};
}
/** Fail closed on schedule wording left behind after suffix extraction. This
 * also protects the plain draft and multi-task fallback paths. */
const clockWordSource='(?:noon|midnight|midday|breakfast|lunch|dinner|morning|evening|night|bedtime|dawn|dusk|sunrise|sunset|tea time|around|about|half past|quarter (?:past|to)|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?=$|[.!?]|\\s+(?:today|tomorrow|on|for|am|pm|o’clock|o\\x27clock|in the)\\b))';
const clockCue=new RegExp('\\b(?:at|by|before|after|until|from)\\s+(?:\\d|'+clockWordSource+'\\b)','i');
/** Find a time-like request even when the exact normalizer will reject it
 * (for instance 3pm without a space, "at 3", or "by noon"). */
export function containsChatTimingCue(body:string):boolean{
 return clockCue.test(body)||/\b(?:every|daily|weekdays?|weekends?|weekly|monthly|repeat|remind)\b/i.test(body);
}
const residualSchedule=new RegExp('\\b(?:today|tomorrow|tonight|yesterday|every|daily|weekdays?|weekends?|weekly|monthly|repeat|remind|(?:next|this) (?:week|month|year|'+CHAT_WEEKDAY_SOURCE+')|'+CHAT_WEEKDAY_SOURCE+
 '|(?:by|before|after|until)\\s+(?:bed|class|tuition|uni(?:versity)?|school|work|prayer|end of)\\b|on\\s+\\d|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}:\\d{2}|\\d+\\s*(?:[ap]\\.?m\\.?|hours?|minutes?|mins?|hrs?)|(?:half\\s+)?(?:an|a|one)\\s+hour|for\\s+(?:about\\s+|around\\s+|roughly\\s+|at least\\s+|up to\\s+)?\\d+(?:\\.\\d+)?\\s*(?:h|m|hr|hrs|mins?)\\b|and (?:i )?(?:need|have|want) to|also i)\\b','i');
export function containsUnresolvedChatSchedule(title:string):boolean{
 return clockCue.test(title)||residualSchedule.test(title)||/\b(?:by|before|after|until|at|on|for|starting)$/i.test(title.trim());
}

/** A range is a same-day scheduling window. Never infer AM/PM or silently
 * turn a reversed pair into an overnight plan. */
export function normalizeChatClockRange(start:string,end:string):{start:string;end:string}|null{
 const a=normalizeChatClock(start),b=normalizeChatClock(end);
 return a&&b&&a<b?{start:a,end:b}:null;
}

export const CHAT_REPEAT_SOURCE='(?:every day|daily|weekdays|weekends|every weekday|every weekend|(?:on|every) '+CHAT_WEEKDAY_SOURCE+'(?:\\s*,\\s*(?:and\\s+)?'+CHAT_WEEKDAY_SOURCE+'|\\s+and\\s+'+CHAT_WEEKDAY_SOURCE+')*)';
export function normalizeChatRepeatDays(value:string):number[]|null{
 const text=value.trim().toLowerCase();
 if(text==='every day'||text==='daily')return [...ISO_WEEKDAYS];
 if(text==='weekdays'||text==='every weekday')return [1,2,3,4,5];
 if(text==='weekends'||text==='every weekend')return [6,7];
 const prefix=text.startsWith('on ')?3:text.startsWith('every ')?6:0;
 if(!prefix)return null;
 const names=text.slice(prefix).split(/\s*,\s*(?:and\s+)?|\s+and\s+/);
 const values=names.map(name=>WEEKDAY_LABELS.findIndex(d=>d.toLowerCase()===name)+1);
 if(values.some(v=>!v)||new Set(values).size!==values.length)return null;
 return normalizeRoutineDays(values);
}
