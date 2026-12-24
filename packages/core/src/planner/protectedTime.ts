import {validProjectDate} from './projects';
import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';
import {profileDayKey} from '../clock/profileDay';
import {normalizeRoutineDays} from './routineDays';
import {validPrayerBreakWindow,type PrayerBreakWindow} from './prayerPlanning';
import {PRAYER_LABELS} from '../prayers/prayerSchedule';
import type {NamedStudyBlock} from './taskMove';

export const protectedKinds=['meal','rest','sleep','appointment','hydration','class','work','travel','prayer'] as const;
export type ProtectedKind=typeof protectedKinds[number];
export const protectedLabels:Record<ProtectedKind,string>={meal:'Meal break',rest:'Rest',sleep:'Sleep',appointment:'Appointment',hydration:'Water break',class:'Class / university',work:'Work / tuition',travel:'Travel',prayer:'Prayer break'};
/** `day` is the start date, and optional ISO weekdays repeat from that date. */
export type ProtectedTime={id:string;kind:ProtectedKind;title:string;day:string;time:string;minutes:number;days?:number[];reminderEnabled?:boolean;prayerWindow?:PrayerBreakWindow};
export type ProtectedOccurrence={entry:ProtectedTime;date:string;startsAt:string;endsAt:string};
const DAY=86400000;
const dayShift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const weekDay=(day:string)=>new Date(day+'T00:00:00Z').getUTCDay()||7;
export function validProtectedTime(value:unknown):value is ProtectedTime{
 if(!value||typeof value!=='object')return false;
 const row=value as ProtectedTime;
 const normalized=row.days===undefined?undefined:normalizeRoutineDays(row.days);
 const prayer=row.prayerWindow;
 if(row.kind==='prayer'){
  if(!validPrayerBreakWindow(prayer)||typeof row.day!=='string'||typeof row.time!=='string'||row.days!==undefined||row.reminderEnabled===true||row.title!==PRAYER_LABELS[prayer.prayer]+' prayer break')return false;
  const at=uniqueWallTimeDate(row.day,row.time,prayer.zone);
  if(!at||!Number.isInteger(row.minutes)||at.getTime()<Date.parse(prayer.startsAt)||at.getTime()+row.minutes*60000>Date.parse(prayer.endsAt))return false;
 }else if(prayer!==undefined)return false;
 return typeof row.id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(row.id)&&protectedKinds.includes(row.kind)
  &&typeof row.title==='string'&&row.title===row.title.trim()&&row.title.length>=1&&row.title.length<=80&&typeof row.day==='string'&&validProjectDate(row.day)&&
  typeof row.time==='string'&&validReminderTime(row.time)&&Number.isInteger(row.minutes)&&row.minutes>=1&&row.minutes<=1440&&
  (row.days===undefined||!!normalized&&normalized.length===row.days.length)&&
  (row.reminderEnabled===undefined||typeof row.reminderEnabled==='boolean'&&(!row.reminderEnabled||row.kind==='meal'||row.kind==='hydration'));
}
export function decodeProtectedTimes(raw:string|null):ProtectedTime[]{
 if(raw===null)return [];
 const parsed:unknown=JSON.parse(raw);
 if(!parsed||typeof parsed!=='object'||(parsed as {version:unknown}).version!==1||
    !Array.isArray((parsed as {entries?:unknown}).entries))throw Error('Unreadable protected time records');
 const rows=(parsed as {entries:unknown[]}).entries;
 if(rows.length>500||!rows.every(validProtectedTime)||new Set(rows.map(row=>row.id)).size!==rows.length||new Set(rows.flatMap(row=>row.prayerWindow?[row.prayerWindow.id]:[])).size!==rows.filter(row=>row.prayerWindow).length)
   throw Error('Unreadable protected time records');
 return rows;
}
function occurrenceDates(entry:ProtectedTime,today:string){
 if(!entry.days)return [entry.day];
 const dates=Array.from({length:10},(_,index)=>dayShift(today,index-1));
 return dates.filter(date=>date>=entry.day&&entry.days!.includes(weekDay(date)));
}
export function protectedOccurrence(entry:ProtectedTime,timeZone:string,date?:string):ProtectedOccurrence|null{
 const occurrenceDay=date??(entry.days?Array.from({length:7},(_,i)=>dayShift(entry.day,i)).find(day=>entry.days!.includes(weekDay(day))):entry.day);
 if(!occurrenceDay)return null;
 const start=uniqueWallTimeDate(occurrenceDay,entry.time,entry.prayerWindow?.zone??timeZone);
 if(!start)return null;
 return {entry,date:occurrenceDay,startsAt:start.toISOString(),endsAt:new Date(start.getTime()+entry.minutes*60000).toISOString()};
}
/** A time from the previous local day can still be active across midnight.
 * Never turn a protected window into a reward-bearing task. */
export function protectedTimeBlocks(entries:readonly ProtectedTime[],now:Date,timeZone:string):NamedStudyBlock[]{
 const today=profileDayKey(now,timeZone);if(!today)return [];
 return entries.flatMap(entry=>occurrenceDates(entry,today).flatMap(date=>{
  const occurrence=protectedOccurrence(entry,timeZone,date);
  if(!occurrence||Date.parse(occurrence.endsAt)<=now.getTime()||Date.parse(occurrence.startsAt)>now.getTime()+8*DAY)return [];
  return [{id:'protected:'+entry.id+':'+date,title:entry.title,starts_at:occurrence.startsAt,ends_at:occurrence.endsAt,
   domain:entry.kind==='meal'?'food':entry.kind==='sleep'||entry.kind==='rest'?'rest':entry.kind==='hydration'?'hydration':entry.kind==='prayer'?'prayer':'personal'} as NamedStudyBlock];
 }));
}
/** If a profile-zone change makes a saved wall time impossible/ambiguous,
 * hold suggestions until the user explicitly fixes the affected window. */
export function unresolvedProtectedTimes(entries:readonly ProtectedTime[],today:string,timeZone:string){
 if(!validProjectDate(today))return entries;
 const yesterday=dayShift(today,-1),horizon=dayShift(today,8);
 return entries.filter(entry=>occurrenceDates(entry,today).some(date=>date>=yesterday&&date<=horizon&&!protectedOccurrence(entry,timeZone,date)));
}
export function protectedTimelineOccurrences(entries:readonly ProtectedTime[],today:string,timeZone:string){
 return entries.flatMap(entry=>occurrenceDates(entry,today).flatMap(date=>{
  if(entry.days&&date>dayShift(today,6))return [];
  const occurrence=protectedOccurrence(entry,timeZone,date);
  const lastDay=occurrence?profileDayKey(new Date(Date.parse(occurrence.endsAt)-1),timeZone):null;
  if(!occurrence||!lastDay||lastDay<today)return [];
  return [occurrence];
 }));
}

/** Exact reviewed edits/removals. A new snapshot must never silently replace a
 * window modified since its editor or removal review opened. */
export function applyReviewedProtectedTime(rows:ProtectedTime[],reviewed:ProtectedTime|null,replacement:ProtectedTime|null):ProtectedTime[]|null{
 if(replacement&&!validProtectedTime(replacement))return null;
 if(replacement?.prayerWindow&&rows.some(row=>row.id!==replacement.id&&row.prayerWindow?.id===replacement.prayerWindow?.id))return null;
 if(reviewed===null){
  if(!replacement||rows.some(row=>row.id===replacement.id)||rows.length>=500)return null;
  return [...rows,replacement];
 }
 if(!rows.some(row=>row.id===reviewed.id&&JSON.stringify(row)===JSON.stringify(reviewed))||replacement&&replacement.id!==reviewed.id)return null;
 return replacement?rows.map(row=>row.id===reviewed.id?replacement:row):rows.filter(row=>row.id!==reviewed.id);
}
