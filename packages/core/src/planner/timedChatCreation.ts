import {parseChatTaskMetadata,type ChatTaskMetadata} from './chatTaskMetadata';
import {validReviewedTaskDate} from './reviewedTaskCreation';
import {CHAT_DAY_SOURCE,CHAT_CLOCK_SOURCE,CHAT_REPEAT_SOURCE,normalizeChatClock,resolveChatTaskDay,splitChatDuration,containsUnresolvedChatSchedule,containsChatTimingCue,normalizeChatRepeatDays} from './chatTimeWords';
import type {CardNextTaskSeed} from './cardNextTask';
import type {LearningScheduleSeed} from './learningSchedule';
export type ChatTaskCreationDraft=ChatTaskMetadata & {title:string;kind:'one_off'|'routine';clock:string|null;durationMinutes:number|null;targetDay:string;routineDays:number[]|null;learningSource?:LearningScheduleSeed;cardNextSource?:CardNextTaskSeed};
export type ChatTaskCreationRequest={kind:'draft';draft:ChatTaskCreationDraft}|{kind:'clarify'};

const safeTitle=(title:string)=>!!title&&title.length<=120&&!containsUnresolvedChatSchedule(title)&&!/[;\n]/.test(title);
const clockSuffix=new RegExp('\\s+at\\s+('+CHAT_CLOCK_SOURCE+')(?=$|\\s+(?:starting )?'+CHAT_DAY_SOURCE+'$)','i');
const startSuffix=new RegExp('\\s+starting ('+CHAT_DAY_SOURCE+')$','i');
const dateSuffix=new RegExp('^(.+?)\\s+('+CHAT_DAY_SOURCE+')$','i');
const repeatSuffix=new RegExp('^(.+?)\\s+('+CHAT_REPEAT_SOURCE+')$','i');
/** Only explicit supported commands open an editor. Never turn ambiguous
 * timed/recurring language into an unscheduled title or infer dates/AM/PM. */
export function parseTimedChatCreation(message:string,today:string):ChatTaskCreationRequest|null{
 if(!validReviewedTaskDate(today,today))return null;
 const exact=/^(?:please )?(?:add(?: a)? (task|routine)\s*[:–-]\s*|add\s*:\s*|i need to |i have to )(.+)$/i.exec(message.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,''));
 if(!exact)return null;
 const attributes=parseChatTaskMetadata(exact[2]);
 if(!attributes)return {kind:'clarify'};
 const {body,metadata}=attributes,explicitRoutine=exact[1]?.toLowerCase()==='routine';
 if(!explicitRoutine&&!containsChatTimingCue(body))return null;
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
  const title=routine[1].trim(),days=normalizeChatRepeatDays(routine[2]);if(!days||!safeTitle(title))return {kind:'clarify'};
  const startDay=resolveChatTaskDay(start?.[1]??'today',today);
  if(!startDay)return {kind:'clarify'};
  return {kind:'draft',draft:{title,kind:'routine',clock,durationMinutes:minutes,targetDay:startDay,routineDays:days,...metadata}};
 }
 if(explicitRoutine||start||!clock)return {kind:'clarify'};
 const dated=dateSuffix.exec(rest);
 const title=(dated?.[1]??rest).trim(),when=dated?.[2].toLowerCase();
 const day=resolveChatTaskDay(when??'today',today);
 if(!safeTitle(title)||!day)return {kind:'clarify'};
 return {kind:'draft',draft:{title,kind:'one_off',clock,durationMinutes:minutes,targetDay:day,routineDays:null,...metadata}};
}
