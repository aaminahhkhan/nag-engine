import {isPrivateReminderText} from './chatPrivateReminder';
import {isProtectedReminderText} from './chatProtectedTime';
import {parseChatTaskMetadata,type ChatTaskMetadata} from './chatTaskMetadata';
import {separateChatTaskTitle,reviewedChatTaskTitle} from './chatTaskTitle';
import {parseDatedChatTask} from './chatTaskBatch';
import {validReviewedTaskDate} from './reviewedTaskCreation';
import {CHAT_DAY_SOURCE,CHAT_CLOCK_SOURCE,CHAT_REPEAT_SOURCE,CHAT_DURATION_SOURCE,normalizeChatClock,resolveChatTaskDay,splitChatDuration,containsUnresolvedChatSchedule,containsChatTimingCue,normalizeChatRepeatDays} from './chatTimeWords';
import type {CardNextTaskSeed} from './cardNextTask';
import type {LearningScheduleSeed} from './learningSchedule';
export type ChatTaskCreationDraft=ChatTaskMetadata & {title:string;kind:'one_off'|'routine';clock:string|null;durationMinutes:number|null;targetDay:string;routineDays:number[]|null;reminderRequested?:true;practiceRoutine?:true;learningSource?:LearningScheduleSeed;cardNextSource?:CardNextTaskSeed};
export const isTaskReminderRequest=(message:string)=>/^(?:please )?remind me (?:to|about)\b/i.test(message.trim())&&!isPrivateReminderText(message)&&!isProtectedReminderText(message);
export type ChatTaskCreationRequest={kind:'draft';draft:ChatTaskCreationDraft}|{kind:'clarify'};

const ambiguousReminder=/^(?:not(?: to)?|don't|do not|if|unless)\b|\b(?:if|unless|depending on|or maybe|and then)\b/i;
const safeTitle=(title:string)=>!!title&&title.length<=120&&!containsUnresolvedChatSchedule(title)&&!/[;\n]/.test(title);
const clockSuffix=new RegExp('\\s+at\\s+('+CHAT_CLOCK_SOURCE+')(?=$|\\s+(?:starting )?'+CHAT_DAY_SOURCE+'$)','i');
const startSuffix=new RegExp('\\s+starting ('+CHAT_DAY_SOURCE+')$','i');
const dateSuffix=new RegExp('^(.+?)\\s+('+CHAT_DAY_SOURCE+')$','i');
const repeatSuffix=new RegExp('^(.+?)\\s+('+CHAT_REPEAT_SOURCE+')$','i');
// A natural recurring study/practice request is still an ordinary Agenda
// routine, not proof of studying or a new learning card. Recognize only
// prospective learning verbs with an explicit cadence and exact duration.
// The existing canonical routine parser validates the resulting clauses.
const practicePrefix=/^(?:please )?(?:(?:i (?:want|need|have) to|i would like to|i'd like to) )?(practice|practise|study|revise)\s+(.+)$/i;
const practiceCadence=/\b(?:a day|per day|every|daily|weekdays?|weekends?|weekly|monthly)\b/i;
const practiceBareDuration=new RegExp('\\s+(?:for\\s+)?('+CHAT_DURATION_SOURCE+')(?=\\s+(?:a day|per day|'+CHAT_REPEAT_SOURCE+'|starting |at )|$)','i');
export function naturalPracticeRoutine(message:string,today:string):ChatTaskCreationRequest|null{
 const raw=message.trim().replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const request=practicePrefix.exec(raw);
 if(!request||!practiceCadence.test(request[2]))return null;
 if(/[;?\r\n]/.test(message)||/\b(?:if|unless|depending on|or|and then|until|except|instead of|about|around|roughly|at least|up to)\b/i.test(request[2]))return {kind:'clarify'};
 const attrs=parseChatTaskMetadata(request[2]);
 if(!attrs)return {kind:'clarify'};
 // Convert "20 minutes a day" and "20 minutes every weekday" to the
 // existing duration grammar without carrying schedule text into the title.
 let body=attrs.body.replace(/\b(?:a day|per day)\b/i,'every day');
 const duration=practiceBareDuration.exec(body);
 if(!duration)return {kind:'clarify'};
 body=body.slice(0,duration.index)+' for '+duration[1]+body.slice(duration.index+duration[0].length);
 const title=request[1].charAt(0).toUpperCase()+request[1].slice(1).toLowerCase();
 const result=parseTimedChatCreation('Add routine: '+title+' '+body,today);
 if(result?.kind!=='draft'||result.draft.kind!=='routine'||result.draft.durationMinutes===null||result.draft.title===title)return {kind:'clarify'};
 return {kind:'draft',draft:{...result.draft,...attrs.metadata}};
}

/** Only explicit supported commands open an editor. Never turn ambiguous
 * timed/recurring language into an unscheduled title or infer dates/AM/PM. */
export function parseTimedChatCreation(message:string,today:string):ChatTaskCreationRequest|null{
 if(!validReviewedTaskDate(today,today))return null;
 const practice=naturalPracticeRoutine(message,today);if(practice)return practice;
 const reminder=isTaskReminderRequest(message);
 if(reminder&&/[;\r\n]/.test(message))return {kind:'clarify'};
 const normalized=message.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
 const reminderBody=reminder?/^(?:please )?remind me (?:to|about)\s+(.+)$/i.exec(normalized)?.[1]:undefined;
 if(reminder&&!reminderBody)return {kind:'clarify'};
 const exact=/^(?:please )?(?:add(?: a)? (task|routine)\s*[:–-]\s*|add\s*:\s*|i need to |i have to )(.+)$/i.exec(reminderBody?'Add task: '+reminderBody:normalized);
 if(!exact)return null;
 const named=separateChatTaskTitle(exact[2]);
 if(!named||reminder&&named.literal!==null)return {kind:'clarify'};
 const attributes=parseChatTaskMetadata(named.body);
 if(!attributes)return {kind:'clarify'};
 const {body,metadata}=attributes;
 if(reminder&&ambiguousReminder.test(body))return {kind:'clarify'};
 const explicitRoutine=exact[1]?.toLowerCase()==='routine';
 if(!explicitRoutine&&!containsChatTimingCue(body))return reminder?{kind:'clarify'}:null;
 if(/[;\n]/.test(message))return {kind:'clarify'};
 const duration=splitChatDuration(body);if(duration.invalid)return {kind:'clarify'};
 let rest=duration.body;const minutes=duration.minutes;
 let clock:string|null=null;
 // Accept explicit time after a date or before one; the remaining date
 // phrase is parsed separately. The minutes suffix was stripped first.
 const clockMatch=clockSuffix.exec(rest);
 if(clockMatch){
  clock=normalizeChatClock(clockMatch[1]);if(!clock)return {kind:'clarify'};rest=(rest.slice(0,clockMatch.index)+rest.slice(clockMatch.index+clockMatch[0].length)).trim();
 }
 const start=startSuffix.exec(rest);
 if(start)rest=rest.slice(0,start.index).trim();
 const routine=repeatSuffix.exec(rest);
 if(routine&&(explicitRoutine||!routine[2].toLowerCase().startsWith('on '))){
  const title=reviewedChatTaskTitle(routine[1].trim(),named.literal,true),days=normalizeChatRepeatDays(routine[2]);if(!days||!title||reminder&&!clock)return {kind:'clarify'};
  const startDay=resolveChatTaskDay(start?.[1]??'today',today);
  if(!startDay)return {kind:'clarify'};
  return {kind:'draft',draft:{title,kind:'routine',clock,durationMinutes:minutes,targetDay:startDay,routineDays:days,...metadata,...(reminder?{reminderRequested:true as const}:{})}};
 }
 // A conventional name can contain a cadence word while the only actual
 // schedule is a date. Let the canonical date-only review handle it.
 if(!explicitRoutine&&!reminder&&!start&&!clock&&parseDatedChatTask(message,today)?.kind==='draft')return null;
 if(explicitRoutine||start||!clock)return {kind:'clarify'};
 const dated=dateSuffix.exec(rest);
 const title=reviewedChatTaskTitle((dated?.[1]??rest).trim(),named.literal,true),when=dated?.[2].toLowerCase();
 const day=resolveChatTaskDay(when??'today',today);
 if(!title||!day)return {kind:'clarify'};
 return {kind:'draft',draft:{title,kind:'one_off',clock,durationMinutes:minutes,targetDay:day,routineDays:null,...metadata,...(reminder?{reminderRequested:true as const}:{})}};
}

/** Retain only an unambiguous title when a user asked for a reminder but
 * gave no timing. No personal-window/medical request, partial clock,
 * priority clause or conditional instruction becomes conversational state. */
export function plainTaskReminderTitle(message:string):string|null{
 if(!isTaskReminderRequest(message)||/[;|\r\n]/.test(message))return null;
 const title=/^(?:please )?remind me (?:to|about)\s+(.+)$/i.exec(message.trim().replace(/[.!?]+$/,''))?.[1].trim();
 if(!title||ambiguousReminder.test(title)||!safeTitle(title)||containsChatTimingCue(title))return null;
 const parsed=parseChatTaskMetadata(title);
 return parsed&&parsed.body===title&&Object.keys(parsed.metadata).length===0?title:null;
}
const reminderClockReply=new RegExp('^(?:(?:'+CHAT_DAY_SOURCE+')\\s+at\\s+(?:'+CHAT_CLOCK_SOURCE+')|at\\s+(?:'+CHAT_CLOCK_SOURCE+')(?:\\s+'+CHAT_DAY_SOURCE+')?)$','i');
/** Exact clock-only follow-up to the immediately previous title. A generic
 * yes, bare number, unrelated sentence or another command never saves. */
export function taskReminderClockFollowup(title:string,reply:string,today:string):ChatTaskCreationRequest|null{
 const value=reply.trim().replace(/[.!?]+$/,'').replace(/\s+/g,' ');
 if(plainTaskReminderTitle('Remind me to '+title)!==title||!reminderClockReply.test(value))return null;
 const result=parseTimedChatCreation('Remind me to '+title+' '+value,today);
 return result?.kind==='draft'&&result.draft.title===title?result:null;
}

/** One otherwise exact task request with a missing meridiem can retain
 * both explicitly reviewed possibilities. This is not an inferred clock,
 * an automatic reminder, or a separate parser for task metadata. */
export type TaskClockChoice={am:ChatTaskCreationDraft;pm:ChatTaskCreationDraft;amLabel:string;pmLabel:string};
const clockChoiceLabel=(clock:string,period:'AM'|'PM')=>String(Number(clock.slice(0,2))%12||12)+':'+clock.slice(3)+' '+period;
export function ambiguousTaskClockChoice(message:string,today:string):TaskClockChoice|null{
 if(/[;\r\n]/.test(message)||parseTimedChatCreation(message,today)?.kind!=='clarify')return null;
 // An ambiguous 'remind me to take ...' may be a medicine even if its
 // name is not in the explicit private-care vocabulary. Do not propose
 // clocks in that case; retain the existing exact user-entered review.
 if(/^(?:please )?remind me to take\b/i.test(message.trim()))return null;
 const clean=message.trim().replace(/\s+/g,' ');
 const prefix=/^(?:please )?(?:add(?: a)? (?:task|routine)\s*[:–-]\s*|add\s*:\s*|i need to |i have to |remind me (?:to|about)\s+)/i.exec(clean);
 const literal=prefix?separateChatTaskTitle(clean.slice(prefix[0].length)):null;
 const clockStart=prefix&&literal&&literal.literal!==null?prefix[0].length+literal.span:0;
 const matches=[...clean.matchAll(/\bat\s+(0?[1-9]|1[0-2])(?::([0-5]\d))?(?=$|\s|[,.!?])/gi)].filter(m=>m.index!>=clockStart);
 if(matches.length!==1)return null;
 const m=matches[0],start=m.index!,end=start+m[0].length;
 if(/^\s*[ap]\.?m\.?\b/i.test(clean.slice(end)))return null;
 const clock=m[1]+(m[2]?':'+m[2]:'');
 const explicit=(period:'am'|'pm')=>{
  const text=clean.slice(0,start)+'at '+clock+' '+period+clean.slice(end);
  const result=parseTimedChatCreation(text,today);
  if(result?.kind!=='draft'||!result.draft.clock)return null;
  return naturalPracticeRoutine(text,today)?.kind==='draft'?{...result.draft,practiceRoutine:true as const}:result.draft;
 };
 const am=explicit('am'),pm=explicit('pm');
 if(!am?.clock||!pm?.clock||am.clock===pm.clock||JSON.stringify({...am,clock:null})!==JSON.stringify({...pm,clock:null}))return null;
 return {am,pm,amLabel:clockChoiceLabel(am.clock,'AM'),pmLabel:clockChoiceLabel(pm.clock,'PM')};
}
/** The user may pick a displayed option or type an exact matching reply.
 * No yes, number-only, different clock, new command or conversational
 * text can apply a retained task. */
export function taskClockChoiceReply(choice:TaskClockChoice,message:string):ChatTaskCreationDraft|null{
 const text=message.trim().replace(/[.!?]+$/,'').trim().toLowerCase();
 if(/^a\.?m\.?$/.test(text))return choice.am;
 if(/^p\.?m\.?$/.test(text))return choice.pm;
 const clock=normalizeChatClock(text);
 return clock&&clock===choice.am.clock?choice.am:clock&&clock===choice.pm.clock?choice.pm:null;
}
