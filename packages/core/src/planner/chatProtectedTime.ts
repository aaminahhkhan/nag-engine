// Explicit personal-time requests are not reward-bearing tasks. Recognize a
// bounded grammar and leave missing clocks/durations blank for human review.
import {protectedLabels,protectedOccurrence,validProtectedRepeatEnd,type ProtectedKind,type ProtectedTime,validProtectedTime} from './protectedTime';
import {exactMoveTitle} from './chatMoveLookup';
import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import {CHAT_DAY_SOURCE,CHAT_CLOCK_SOURCE,CHAT_DURATION_SOURCE,CHAT_REPEAT_SOURCE,normalizeChatClock,normalizeChatClockRange,resolveChatTaskDay,normalizeChatDuration,normalizeChatRepeatDays,containsUnresolvedChatSchedule} from './chatTimeWords';

export type ChatProtectedTimeDraft={kind:ProtectedKind;title:string;day:string;time:string;minutes:string;days?:number[];repeatUntil?:string;reminderEnabled:boolean;reviewedDay:string;zone:string};
export type ChatProtectedTimeResult={kind:'draft';draft:ChatProtectedTimeDraft}|{kind:'batch';drafts:ChatProtectedTimeDraft[]}|{kind:'clarify'}|null;

const aliases:Record<string,[ProtectedKind,string]> = {
 breakfast:['meal','Breakfast'],lunch:['meal','Lunch'],dinner:['meal','Dinner'],meal:['meal','Meal break'],
 'meal break':['meal','Meal break'],'eat lunch':['meal','Lunch'],'eat dinner':['meal','Dinner'],'eat breakfast':['meal','Breakfast'],
 water:['hydration','Water break'],'water break':['hydration','Water break'],'drink water':['hydration','Water break'],
 rest:['rest','Rest'],'rest break':['rest','Rest'],sleep:['sleep','Sleep'],appointment:['appointment','Appointment'],
 class:['class','Class'],classes:['class','Classes'],university:['class','University'],uni:['class','University'],school:['class','School'],work:['work','Work'],tuition:['work','Tuition'],travel:['travel','Travel'],commute:['travel','Commute'], 'exam sitting':['exam','Exam sitting'],
};
const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const names=Object.keys(aliases).sort((a,b)=>b.length-a.length).map(esc).join('|');
const command=new RegExp('^(?:please )?(remind me to |remind me about |protect time for |block time for |set aside time for )('+names+')(?=$|\\s)(.*)$','i');

export function isProtectedReminderText(message:string):boolean{const match=command.exec(message.trim());return !!match&&match[1].toLowerCase().startsWith('remind');}

/** Recognizes an explicit request; an unrecognized suffix never silently
 * becomes a task or invents a duration, date, start time or reminder. */
// Natural fixed commitments require an explicit date or repeat, and a
// complete clock range or start + duration. No assumption about availability.
const natural=new RegExp("^(?:i have (?:a |an |my )?|my )("+names+")(?=$|\\s)(.*)$",'i');
const bare=new RegExp('^('+names+')(?=$|\\s)(.*)$','i');
const scheduleTail=/^(?:from|at|today|tomorrow|on|every|weekdays|weekends|daily)\b/i;
const rangeSource=new RegExp('^from\\s+('+CHAT_CLOCK_SOURCE+')\\s+to\\s+('+CHAT_CLOCK_SOURCE+')(?=\\s|$)','i');
const minuteOf=(clock:string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3));
type SingleResult=Exclude<ChatProtectedTimeResult,{kind:'batch'}>;
function captureSingle(message:string,today:string,zone:string,allowBare=false):SingleResult{
 const text=message.trim().replace(/[.!?]$/,'');
 const explicit=command.exec(text),named=natural.exec(text)??(allowBare?bare.exec(text):null);
 if(!explicit&&(!named||!scheduleTail.test(named[2].trim())))return null;
 if(!validProjectDate(today)||!validLifeQuestTimezone(zone))return {kind:'clarify'};
 const [kind,title]=aliases[(explicit?.[2]??named![1]).toLowerCase()]??['rest',protectedLabels.rest];
 let tail=(explicit?.[3]??named![2]).trim(),day=today,time='',minutes='',hasDay=false,days:number[]|undefined,rangeEnd:string|undefined,repeatUntil:string|undefined;
 const reminder=!!explicit&&explicit[1].toLowerCase().startsWith('remind');
 while(tail){
  const date=new RegExp('^('+CHAT_DAY_SOURCE+'|(?:on )?(?:today|tomorrow|\\d{4}-\\d{2}-\\d{2}))(?=\\s|$)','i').exec(tail);
  if(date&&!hasDay){
   const value=date[1].toLowerCase().replace(/^on (today|tomorrow)$/,'$1');
   const target=resolveChatTaskDay(/^\d{4}-/.test(value)?'on '+value:value,today);
   if(!target)return {kind:'clarify'};day=target;hasDay=true;tail=tail.slice(date[0].length).trim();continue;
  }
  const repeat=new RegExp('^('+CHAT_REPEAT_SOURCE+')(?=\\s|$)','i').exec(tail);
  if(repeat&&!days&&!repeat[1].toLowerCase().startsWith('on ')){
   const normalized=normalizeChatRepeatDays(repeat[1]);if(!normalized)return {kind:'clarify'};
   days=normalized;tail=tail.slice(repeat[0].length).trim();continue;
  }
  const until=/^until\s+(\d{4}-\d{2}-\d{2})(?=\s|$)/i.exec(tail);
  if(until&&!repeatUntil){repeatUntil=until[1];tail=tail.slice(until[0].length).trim();continue;}
  const range=rangeSource.exec(tail);
  if(range&&!time&&!minutes){
   const normalized=normalizeChatClockRange(range[1],range[2]);
   if(!normalized)return {kind:'clarify'};
   time=normalized.start;rangeEnd=normalized.end;minutes=String(minuteOf(normalized.end)-minuteOf(normalized.start));
   tail=tail.slice(range[0].length).trim();continue;
  }
  const clock=new RegExp('^at\\s+('+CHAT_CLOCK_SOURCE+')(?=\\s|$)','i').exec(tail);
  if(clock&&!time){const next=normalizeChatClock(clock[1]);if(!next)return {kind:'clarify'};time=next;tail=tail.slice(clock[0].length).trim();continue;}
  const duration=new RegExp('^for\\s+('+CHAT_DURATION_SOURCE+')(?=\\s|$)','i').exec(tail);
  if(duration&&!minutes){const n=normalizeChatDuration(duration[1]);if(n===null)return {kind:'clarify'};minutes=String(n);tail=tail.slice(duration[0].length).trim();continue;}
  return {kind:'clarify'};
 }
 if(repeatUntil!==undefined&&!validProtectedRepeatEnd(day,days,repeatUntil))return {kind:'clarify'};
 if(!explicit&&(!time||!minutes||(!hasDay&&!days)))return {kind:'clarify'};
 // Do not reinterpret date-only exam-card requests or guess the exam date.
 if(kind==='exam'&&(!hasDay||days!==undefined||reminder))return {kind:'clarify'};
 // A typed range means the stated wall-clock end, not a guessed duration
 // across a DST transition. Refuse a missing/repeated first occurrence.
 if(rangeEnd){
  const occurrence=protectedOccurrence({id:'preview',kind,title,day,time,minutes:Number(minutes),days,...(repeatUntil?{repeatUntil}:{}),...(kind==='exam'?{examZone:zone}:{})},zone);
  const end=occurrence&&uniqueWallTimeDate(occurrence.date,rangeEnd,zone);
  if(!end||end.toISOString()!==occurrence!.endsAt)return {kind:'clarify'};
 }
 if(reminder&&kind!=='meal'&&kind!=='hydration')return {kind:'clarify'};
 return {kind:'draft',draft:{kind,title,day,time,minutes,...(days?{days}:{}),...(repeatUntil?{repeatUntil}:{}),reminderEnabled:reminder,reviewedDay:today,zone}};
}

/** Batch capture is all-or-nothing. A trailing unsupported task, reminder,
 * or missing clock can't disappear from the proposal. Only deliberate
 * semicolons/newlines or comma-and separators separate commitments. */
export function captureProtectedTime(message:string,today:string,zone:string):ChatProtectedTimeResult{
 const parts=message.trim().split(/\s*(?:;|\r?\n|,\s+and\s+)\s*/i);
 if(parts.length===1)return captureSingle(message,today,zone);
 const first=captureSingle(parts[0],today,zone);
 if(!first)return null;
 if(parts.length>6||first.kind!=='draft')return {kind:'clarify'};
 const drafts=[first.draft];
 for(const part of parts.slice(1)){
  const next=captureSingle(part,today,zone,true);
  if(next?.kind!=='draft')return {kind:'clarify'};
  drafts.push(next.draft);
 }
 if(drafts.some(d=>d.reminderEnabled||!d.time||!d.minutes))return {kind:'clarify'};
 return {kind:'batch',drafts};
}

// An edit never becomes a new protected window. It captures the exact saved
// source(s), and any proposed changes are just prefilled review fields.
export type ChatProtectedEditRequest={title:string;proposal:{time?:string;minutes?:number;days?:number[];repeatUntil?:string|null}};
export type ChatProtectedEditIntent={kind:'review';request:ChatProtectedEditRequest}|{kind:'clarify'};
export type ChatProtectedEditSeed={owner:string;reviewedDay:string;zone:string;request:ChatProtectedEditRequest;rows:ProtectedTime[]};
export function parseChatProtectedEdit(message:string):ChatProtectedEditIntent|null{
 const match=/^(?:please\s+)?(?:edit|review|change|move|reschedule)\s+(?:my\s+)?protected (?:time|window)\b\s*:?\s*(.*)$/i.exec(message.trim());
 if(!match)return null;
 const clarify={kind:'clarify'} as const,body=match[1].trim();
 if(!body||/[;\r\n]/.test(body))return clarify;
 const quoted=/^["“]([^"”]+)["”](?:\s+to\s+(.+))?$/i.exec(body),split=quoted?null:/^(.+?)\s+to\s+(.+)$/i.exec(body);
 const title=(quoted?.[1]??split?.[1]??body).trim(),tail=(quoted?.[2]??split?.[2])?.replace(/[.!?]$/,'').trim();
 if(!title||title.length>80||(!quoted&&!split&&containsUnresolvedChatSchedule(title)))return clarify;
 const proposal:ChatProtectedEditRequest['proposal']={};
 if(tail){
  const repeat=new RegExp('^('+CHAT_REPEAT_SOURCE+')(?:\\s+at\\s+(.+))?$','i').exec(tail);
  const duration=new RegExp('^(?:for\\s+)?('+CHAT_DURATION_SOURCE+')$','i').exec(tail);
  const until=/^(?:repeat\s+)?until\s+(\d{4}-\d{2}-\d{2})$/i.exec(tail);
  if(until){if(!validProjectDate(until[1]))return clarify;proposal.repeatUntil=until[1];}
  else if(/^no end date$/i.test(tail))proposal.repeatUntil=null;
  else if(repeat){const days=normalizeChatRepeatDays(repeat[1]);if(!days)return clarify;proposal.days=days;if(repeat[2]){const time=normalizeChatClock(repeat[2]);if(!time)return clarify;proposal.time=time;}}
  else if(duration){const minutes=normalizeChatDuration(duration[1]);if(minutes===null||minutes>1440)return clarify;proposal.minutes=minutes;}
  else{const time=normalizeChatClock(tail);if(!time)return clarify;proposal.time=time;}
 }
 return {kind:'review',request:{title,proposal}};
}
export function matchingProtectedEditWindows(rows:readonly ProtectedTime[],title:string):ProtectedTime[]|null{
 if(!rows.every(validProtectedTime)||new Set(rows.map(x=>x.id)).size!==rows.length)return null;
 const matches=rows.filter(x=>x.kind!=='prayer'&&exactMoveTitle(x.title)===exactMoveTitle(title));
 if(matches.length>12)return null;
 return matches.sort((a,b)=>(a.day+a.time+a.id).localeCompare(b.day+b.time+b.id));
}
export function protectedEditSelection(seed:ChatProtectedEditSeed,row:ProtectedTime,owner:string,today:string,zone:string):ProtectedTime|null{
 if(seed.owner!==owner||seed.reviewedDay!==today||seed.zone!==zone)return null;
 const exact=matchingProtectedEditWindows(seed.rows,seed.request.title)?.find(x=>x.id===row.id&&JSON.stringify(x)===JSON.stringify(row));
 if(exact?.kind==='exam'&&(seed.request.proposal.days!==undefined||(seed.request.proposal.time!==undefined&&exact.examZone!==zone)))return null;
 if(exact&&seed.request.proposal.repeatUntil!==undefined&&!exact.days?.length)return null;
 return exact??null;
}
