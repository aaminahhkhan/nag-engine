// Explicit personal-time requests are not reward-bearing tasks. Recognize a
// bounded grammar and leave missing clocks/durations blank for human review.
import {protectedLabels,type ProtectedKind} from './protectedTime';
import {validProjectDate} from './projects';
import {validReminderTime} from '../notifications/studyReminders';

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
  const date=/^(?:on\s+)?(today|tomorrow|\d{4}-\d{2}-\d{2})(?=\s|$)/i.exec(tail);
  if(date&&!hasDay){
   const value=date[1].toLowerCase();
   day=value==='today'?today:value==='tomorrow'?new Date(Date.parse(today+'T00:00:00Z')+86400000).toISOString().slice(0,10):value;
   if(!validProjectDate(day)||day<today)return {kind:'clarify'};
   hasDay=true;tail=tail.slice(date[0].length).trim();continue;
  }
  const repeat=/^(weekdays|weekends|every day)(?=\s|$)/i.exec(tail);
  if(repeat&&!days){const value=repeat[1].toLowerCase();days=value==='weekdays'?[1,2,3,4,5]:value==='weekends'?[6,7]:[1,2,3,4,5,6,7];tail=tail.slice(repeat[0].length).trim();continue;}
  const clock=/^at\s+(\d{2}:\d{2})(?=\s|$)/i.exec(tail);
  if(clock&&!time){if(!validReminderTime(clock[1]))return {kind:'clarify'};time=clock[1];tail=tail.slice(clock[0].length).trim();continue;}
  const duration=/^for\s+(\d{1,4})\s*(?:minutes?|mins?)(?=\s|$)/i.exec(tail);
  if(duration&&!minutes){const n=Number(duration[1]);if(n<1||n>1440)return {kind:'clarify'};minutes=String(n);tail=tail.slice(duration[0].length).trim();continue;}
  return {kind:'clarify'};
 }
 // This alert type is only implemented for meal/water; never quietly
 // promise a phone reminder for an unsupported window.
 if(reminder&&kind!=='meal'&&kind!=='hydration')return {kind:'clarify'};
 return {kind:'draft',draft:{kind,title,day,time,minutes,...(days?{days}:{}),reminderEnabled:reminder,reviewedDay:today,zone}};
}
