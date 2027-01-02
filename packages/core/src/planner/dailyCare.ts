import {validProjectDate} from './projects';
import {validLifeQuestTimezone} from './onboarding';
import {validReminderTime,uniqueWallTimeDate} from '../notifications/studyReminders';
export type CareWater={id:string;kind:'water';day:string;time:string;zone:string;at:string;ml:number;recordedAt:string};
export type CareSleep={id:string;kind:'sleep';startDay:string;startTime:string;wakeDay:string;wakeTime:string;zone:string;startsAt:string;endsAt:string;recordedAt:string};
export const careMealLabels={breakfast:'Breakfast',lunch:'Lunch',dinner:'Dinner',snack:'Snack',other:'Other meal'} as const;
export type CareMealKind=keyof typeof careMealLabels;
export type CareMeal={id:string;kind:'meal';meal:CareMealKind;day:string;time:string;zone:string;at:string;recordedAt:string};
export type CareEntry=CareWater|CareSleep|CareMeal;
export type CareInput={kind:'water';day:string;time:string;ml:string}|{kind:'sleep';startDay:string;startTime:string;wakeDay:string;wakeTime:string}|{kind:'meal';day:string;time:string;meal:CareMealKind|''};
type CareResult={value:CareEntry}|{error:string};
const mealOk=(meal:unknown):meal is CareMealKind=>typeof meal==='string'&&Object.prototype.hasOwnProperty.call(careMealLabels,meal);
const idOk=(id:unknown)=>typeof id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(id);
const instant=(v:unknown):v is string=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const wall=(day:unknown,time:unknown)=>typeof day==='string'&&validProjectDate(day)&&typeof time==='string'&&validReminderTime(time);
const clocks=new Map<string,Intl.DateTimeFormat>();
function exactWall(at:string,day:string,time:string,zone:string):boolean{
 try{
   if(!at.endsWith(':00.000Z'))return false;
   let format=clocks.get(zone);
   if(!format){if(clocks.size>=32)clocks.delete(clocks.keys().next().value!);
     format=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});clocks.set(zone,format);}
   const parts=format.formatToParts(new Date(at));const part=(k:string)=>parts.find(p=>p.type===k)?.value;
   return [part('year'),part('month'),part('day')].join('-')===day&&[part('hour'),part('minute')].join(':')===time;
 }catch{return false;}
}
export const MAX_CARE_ENTRIES=5000;
export function validCareEntry(value:unknown):value is CareEntry{
 if(!value||typeof value!=='object')return false;
 const entry=value as CareEntry;
 if(!idOk(entry.id)||typeof entry.zone!=='string'||!entry.zone||entry.zone.length>100||!instant(entry.recordedAt))return false;
 if(entry.kind==='water')return wall(entry.day,entry.time)&&instant(entry.at)&&entry.at<=entry.recordedAt&&exactWall(entry.at,entry.day,entry.time,entry.zone)&&Number.isInteger(entry.ml)&&entry.ml>=1&&entry.ml<=10000;
 if(entry.kind==='meal')return mealOk(entry.meal)&&wall(entry.day,entry.time)&&instant(entry.at)&&entry.at<=entry.recordedAt&&exactWall(entry.at,entry.day,entry.time,entry.zone);
 if(entry.kind==='sleep')return wall(entry.startDay,entry.startTime)&&wall(entry.wakeDay,entry.wakeTime)&&instant(entry.startsAt)&&instant(entry.endsAt)&&entry.startsAt<entry.endsAt&&entry.endsAt<=entry.recordedAt&&exactWall(entry.startsAt,entry.startDay,entry.startTime,entry.zone)&&exactWall(entry.endsAt,entry.wakeDay,entry.wakeTime,entry.zone)&&Date.parse(entry.endsAt)-Date.parse(entry.startsAt)<=48*3600000;
 return false;
}
export function careEntriesValid(entries:readonly CareEntry[]):boolean{
 if(entries.length>MAX_CARE_ENTRIES||!entries.every(validCareEntry)||new Set(entries.map(row=>row.id)).size!==entries.length)return false;
 const meals=entries.filter((e):e is CareMeal=>e.kind==='meal');
 if(new Set(meals.map(e=>e.meal+'|'+e.at)).size!==meals.length)return false;
 const sleep=entries.filter((e):e is CareSleep=>e.kind==='sleep').sort((a,b)=>a.startsAt.localeCompare(b.startsAt));
 return sleep.every((e,i)=>i===0||sleep[i-1].endsAt<=e.startsAt);
}
export function decodeDailyCare(raw:string|null):CareEntry[]{
 if(raw===null)return [];
 const value:unknown=JSON.parse(raw);
 if(!value||typeof value!=='object'||(value as {version:unknown}).version!==1||
  !Array.isArray((value as {entries?:unknown}).entries)||!careEntriesValid((value as {entries:CareEntry[]}).entries))
  throw Error('Unreadable daily care log');
 return (value as {entries:CareEntry[]}).entries;
}
export function reviewedCareEntry(input:CareInput,zone:string,id:string,now:Date,existing:readonly CareEntry[]):CareResult{
 if(!Number.isFinite(now.getTime())||!validLifeQuestTimezone(zone)||!idOk(id))return {error:'Your profile time zone is unavailable.'};
 if(input.kind==='water'){
  if(!wall(input.day,input.time))return {error:'Enter the date and a 24-hour time (HH:MM).'};
  const at=uniqueWallTimeDate(input.day,input.time,zone);
  if(!at)return {error:'That clock time is missing or repeated in this timezone. Choose an unambiguous time.'};
  if(at>now)return {error:'Record water you actually drank, not a future time.'};
  if(!/^\d{1,5}$/.test(input.ml.trim())||Number(input.ml)<1||Number(input.ml)>10000)return {error:'Enter the measured amount in millilitres, from 1 to 10000.'};
  return {value:{id,kind:'water',day:input.day,time:input.time,zone,at:at.toISOString(),ml:Number(input.ml),recordedAt:now.toISOString()}};
 }
 if(input.kind==='meal'){
  if(!mealOk(input.meal))return {error:'Choose the meal you actually had.'};
  if(!wall(input.day,input.time))return {error:'Enter the actual meal date and a 24-hour time (HH:MM).'};
  const at=uniqueWallTimeDate(input.day,input.time,zone);
  if(!at)return {error:'That clock time is missing or repeated in this timezone. Choose an unambiguous time.'};
  if(at>now)return {error:'Record a meal you actually had, not a future time.'};
  if(existing.some(e=>e.kind==='meal'&&e.id!==id&&e.meal===input.meal&&e.at===at.toISOString()))return {error:'That exact meal and time is already saved. Edit the record instead.'};
  return {value:{id,kind:'meal',meal:input.meal,day:input.day,time:input.time,zone,at:at.toISOString(),recordedAt:now.toISOString()}};
 }
 if(!wall(input.startDay,input.startTime)||!wall(input.wakeDay,input.wakeTime))return {error:'Enter both actual dates and times (HH:MM).'};
 const start=uniqueWallTimeDate(input.startDay,input.startTime,zone),end=uniqueWallTimeDate(input.wakeDay,input.wakeTime,zone);
 if(!start||!end)return {error:'A clock time is missing or repeated in this timezone. Choose an unambiguous time.'};
 if(end>now)return {error:'Record sleep after you wake, not time in the future.'};
 if(end<=start||end.getTime()-start.getTime()>48*3600000)return {error:'Wake time must follow sleep time, within 48 hours. Check both dates.'};
 const startsAt=start.toISOString(),endsAt=end.toISOString();
 if(existing.some(e=>e.kind==='sleep'&&e.id!==id&&e.startsAt<endsAt&&e.endsAt>startsAt))return {error:'This overlaps another saved sleep interval. Edit that entry instead.'};
 return {value:{id,kind:'sleep',startDay:input.startDay,startTime:input.startTime,wakeDay:input.wakeDay,wakeTime:input.wakeTime,zone,startsAt,endsAt,recordedAt:now.toISOString()}};
}
export const careDay=(e:CareEntry)=>e.kind==='sleep'?e.wakeDay:e.day;
export function careSummary(entries:readonly CareEntry[],day:string){
 const dayRows=entries.filter(e=>careDay(e)===day);
 const water=dayRows.filter((e):e is CareWater=>e.kind==='water');
 const sleep=dayRows.filter((e):e is CareSleep=>e.kind==='sleep');
 return {waterMl:water.reduce((sum,e)=>sum+e.ml,0),waterCount:water.length,
  sleepMinutes:sleep.reduce((sum,e)=>sum+(Date.parse(e.endsAt)-Date.parse(e.startsAt))/60000,0),sleepCount:sleep.length,mealCount:dayRows.filter(e=>e.kind==='meal').length};
}
export function careDuration(minutes:number){const rounded=Math.round(minutes);return Math.floor(rounded/60)+'h '+rounded%60+'m';}

/** Calendar offsets apply to the recorded profile-day label, not elapsed local
 * clock hours. Reject out-of-range labels instead of producing a broken date. */
export function careDateOffset(day:string,offset:number):string|null{
 if(!validProjectDate(day)||!Number.isSafeInteger(offset)||Math.abs(offset)>7)return null;
 const result=new Date(Date.parse(day+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
 return validProjectDate(result)?result:null;
}
export type CareHistoryPeriod=7|14|30;
export const validCareHistoryPeriod=(value:unknown):value is CareHistoryPeriod=>value===7||value===14||value===30;
/** Unlike the single-week helper, this is bounded to a supported history range. */
export function careHistoryDateOffset(day:string,offset:number):string|null{
 if(!validProjectDate(day)||!Number.isSafeInteger(offset)||Math.abs(offset)>30)return null;
 const result=new Date(Date.parse(day+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
 return validProjectDate(result)?result:null;
}
export type CareHistoryDay={day:string;waterMl:number|null;waterCount:number;sleepMinutes:number|null;sleepCount:number;mealCount:number};
/** Readback only: water belongs to its saved day, sleep to its saved wake
 * day, even after a zone change. An absent metric is unknown, not zero.
 * The interval ends on a selected day, not later than today's profile day. */
export function careHistoryWindow(entries:readonly CareEntry[],endDay:string,today:string,period:CareHistoryPeriod=7){
 if(!validCareHistoryPeriod(period)||!validProjectDate(today)||!validProjectDate(endDay)||endDay>today||!careHistoryDateOffset(endDay,1-period))return null;
 const startDay=careHistoryDateOffset(endDay,1-period)!;
 const byDay=new Map<string,CareEntry[]>();
 for(const entry of entries){const day=careDay(entry);if(day<startDay||day>endDay)continue;const rows=byDay.get(day);if(rows)rows.push(entry);else byDay.set(day,[entry]);}
 const days:CareHistoryDay[]=Array.from({length:period},(_,index)=>{
  const day=careHistoryDateOffset(endDay,-index)!;
  const total=careSummary(byDay.get(day)??[],day);
  return {day,waterMl:total.waterCount?total.waterMl:null,waterCount:total.waterCount,sleepMinutes:total.sleepCount?total.sleepMinutes:null,sleepCount:total.sleepCount,mealCount:total.mealCount};
 });
 const waterDays=days.filter(d=>d.waterCount>0).length,sleepDays=days.filter(d=>d.sleepCount>0).length;
 return {endDay,startDay,days,waterDays,sleepDays,mealDays:days.filter(d=>d.mealCount>0).length,mealCount:days.reduce((sum,d)=>sum+d.mealCount,0),
  waterMl:waterDays?days.reduce((sum,d)=>sum+(d.waterMl??0),0):null,
  sleepMinutes:sleepDays?days.reduce((sum,d)=>sum+(d.sleepMinutes??0),0):null};
}
