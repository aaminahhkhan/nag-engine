// Explicit personal-time requests are not reward-bearing tasks. Recognize a
// bounded grammar and leave missing clocks/durations blank for human review.
import {protectedLabels,type ProtectedKind} from './protectedTime';
import {validProjectDate} from './projects';
import {CHAT_DAY_SOURCE,CHAT_CLOCK_SOURCE,CHAT_DURATION_SOURCE,CHAT_REPEAT_SOURCE,normalizeChatClock,resolveChatTaskDay,normalizeChatDuration,normalizeChatRepeatDays} from './chatTimeWords';

export type ChatProtectedTimeDraft={kind:ProtectedKind;title:string;day:string;time:string;minutes:string;days?:number[];reminderEnabled:boolean;reviewedDay:string;zone:string};
export type ChatProtectedTimeResult={kind:'draft';draft:ChatProtectedTimeDraft}|{kind:'clarify'}|null;

const aliases:Record<string,[ProtectedKind,string]> = {
 breakfast:['meal','Breakfast'],lunch:['meal','Lunch'],dinner:['meal','Dinner'],meal:['meal','Meal break'],
 'meal break':['meal','Meal break'],'eat lunch':['meal','Lunch'],'eat dinner':['meal','Dinner'],'eat breakfast':['meal','Breakfast'],
 water:['hydration','Water break'],'water break':['hydration','Water break'],'drink water':['hydration','Water break'],
 rest:['rest','Rest'],'rest break':['rest','Rest'],sleep:['sleep','Sleep'],appointment:['appointment','Appointment'],
 class:['class','Class'],classes:['class','Classes'],university:['class','University'],work:['work','Work'],tuition:['work','Tuition'],travel:['travel','Travel'],commute:['travel','Commute'],
};
const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const names=Object.keys(aliases).sort((a,b)=>b.length-a.length).map(esc).join('|');
const command=new RegExp('^(remind me to |remind me about |protect time for |block time for |set aside time for )('+names+')(?=$|\\s)(.*)$','i');

/** Recognizes an explicit request; an unrecognized suffix never silently
 * becomes a task or invents a duration, date, start time or reminder. */
export function captureProtectedTime(message:string,today:string,zone:string):ChatProtectedTimeResult{
 const match=command.exec(message.trim().replace(/[.!?]$/,''));
 if(!match)return null;
 if(!validProjectDate(today)||!zone)return {kind:'clarify'};
 const [kind,title]=aliases[match[2].toLowerCase()]??['rest',protectedLabels.rest];
 let tail=match[3].trim(), day=today,time='',minutes='',hasDay=false,days:number[]|undefined;
 const reminder=match[1].toLowerCase().startsWith('remind');
 // One start date, clock, integer duration and explicit repeat preset.
 // Other repeat languages or ambiguous 12-hour clocks are clarified.
 while(tail){
  const date=new RegExp('^('+CHAT_DAY_SOURCE+'|(?:on )?(?:today|tomorrow|\\d{4}-\\d{2}-\\d{2}))(?=\\s|$)','i').exec(tail);
  if(date&&!hasDay){
   const value=date[1].toLowerCase().replace(/^on (today|tomorrow)$/,'$1');
   const target=resolveChatTaskDay(/^\d{4}-/.test(value)?'on '+value:value,today);
   if(!target)return {kind:'clarify'};day=target;
   hasDay=true;tail=tail.slice(date[0].length).trim();continue;
  }
  const repeat=new RegExp('^('+CHAT_REPEAT_SOURCE+')(?=\\s|$)','i').exec(tail);
  if(repeat&&!days&&!repeat[1].toLowerCase().startsWith('on ')){
   const normalized=normalizeChatRepeatDays(repeat[1]);if(!normalized)return {kind:'clarify'};
   days=normalized;tail=tail.slice(repeat[0].length).trim();continue;
  }
  const clock=new RegExp('^at\\s+('+CHAT_CLOCK_SOURCE+')(?=\\s|$)','i').exec(tail);
  if(clock&&!time){const next=normalizeChatClock(clock[1]);if(!next)return {kind:'clarify'};time=next;tail=tail.slice(clock[0].length).trim();continue;}
  const duration=new RegExp('^for\\s+('+CHAT_DURATION_SOURCE+')(?=\\s|$)','i').exec(tail);
  if(duration&&!minutes){const n=normalizeChatDuration(duration[1]);if(n===null)return {kind:'clarify'};minutes=String(n);tail=tail.slice(duration[0].length).trim();continue;}
  return {kind:'clarify'};
 }
 // This alert type is only implemented for meal/water; never quietly
 // promise a phone reminder for an unsupported window.
 if(reminder&&kind!=='meal'&&kind!=='hydration')return {kind:'clarify'};
 return {kind:'draft',draft:{kind,title,day,time,minutes,...(days?{days}:{}),reminderEnabled:reminder,reviewedDay:today,zone}};
}
