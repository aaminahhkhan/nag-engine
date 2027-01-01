import {validProjectDate} from './projects';
import {uniqueWallTimeDate,validReminderTime,type UniqueWallTimeResolver} from '../notifications/studyReminders';
import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from './onboarding';
import {normalizeRoutineDays} from './routineDays';
import {validPrayerBreakWindow,type PrayerBreakWindow} from './prayerPlanning';
import {PRAYER_LABELS} from '../prayers/prayerSchedule';
import type {NamedStudyBlock} from './taskMove';

export const protectedKinds=['meal','rest','sleep','appointment','hydration','class','work','travel','prayer','exam'] as const;
export type ProtectedKind=typeof protectedKinds[number];
export const protectedLabels:Record<ProtectedKind,string>={meal:'Meal break',rest:'Rest',sleep:'Sleep',appointment:'Appointment',hydration:'Water break',class:'Class / university',work:'Work / tuition',travel:'Travel',prayer:'Prayer break',exam:'Exam sitting'};
/** `day` is the start date; repeatUntil is the optional inclusive last start date. */
export type ProtectedEarlyEnd={date:string;kind:'class'|'work';clock:string;plannedMinutes:number;elapsedMs:number;zone:string};
export type DateAdjustableProtectedKind=Exclude<ProtectedKind,'prayer'|'exam'>;
export const isDateAdjustableProtectedKind=(kind:unknown):kind is DateAdjustableProtectedKind=>typeof kind==='string'&&kind!=='prayer'&&kind!=='exam'&&protectedKinds.includes(kind as ProtectedKind);
export type ProtectedDateCancellation={date:string;kind:DateAdjustableProtectedKind;fromDay:string;clock:string;minutes:number;days:number[]};
export type ProtectedDateReschedule=ProtectedDateCancellation&{newClock:string};
export type ProtectedTime={id:string;kind:ProtectedKind;title:string;day:string;time:string;minutes:number;days?:number[];repeatUntil?:string;reminderEnabled?:boolean;examZone?:string;prayerWindow?:PrayerBreakWindow;earlyEnds?:ProtectedEarlyEnd[];cancelledDates?:ProtectedDateCancellation[];rescheduledDates?:ProtectedDateReschedule[]};
export type ProtectedOccurrence={entry:ProtectedTime;date:string;startsAt:string;endsAt:string;earlyEnd?:ProtectedEarlyEnd};
const DAY=86400000;
const dayShift=(day:string,n:number)=>new Date(Date.parse(day+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
const weekDay=(day:string)=>new Date(day+'T00:00:00Z').getUTCDay()||7;
/** A regular start must be inside the explicitly saved series, before
 * evaluating date exceptions. An overnight final window may continue. */
export function protectedScheduleIncludesDate(row:Pick<ProtectedTime,'day'|'days'|'repeatUntil'>,date:string):boolean{
 return validProjectDate(date)&&(row.days===undefined?date===row.day:
   date>=row.day&&(!row.repeatUntil||date<=row.repeatUntil)&&row.days.includes(weekDay(date)));
}
export function validProtectedRepeatEnd(day:string,days:number[]|undefined,repeatUntil:string):boolean{
 return validProjectDate(day)&&validProjectDate(repeatUntil)&&repeatUntil>=day&&!!days?.length&&
  Array.from({length:7},(_,i)=>dayShift(day,i)).some(date=>date<=repeatUntil&&days.includes(weekDay(date)));
}
/** End only future regular starts, keeping today's window (including an
 * overnight continuation) and all previously saved date-specific evidence.
 * A series that has never reached a scheduled weekday is not an ended history. */
export function endProtectedRepeatsAfter(row:ProtectedTime,day:string):ProtectedTime|null{
 if(!validProtectedTime(row)||!isDateAdjustableProtectedKind(row.kind)||!validProtectedRepeatEnd(row.day,row.days,day))return null;
 const future=Array.from({length:7},(_,i)=>dayShift(day,i+1)).some(date=>protectedScheduleIncludesDate(row,date));
 if(!future)return null;
 const next={...row,repeatUntil:day};return validProtectedTime(next)?next:null;
}
const isClassOrWork=(kind:ProtectedKind):kind is 'class'|'work'=>kind==='class'||kind==='work';
function validEarlyEnd(value:unknown):value is ProtectedEarlyEnd{
 if(!value||typeof value!=='object')return false;
 const e=value as ProtectedEarlyEnd;
 return typeof e.date==='string'&&validProjectDate(e.date)&&(e.kind==='class'||e.kind==='work')&&typeof e.clock==='string'&&validReminderTime(e.clock)&&
  Number.isInteger(e.plannedMinutes)&&e.plannedMinutes>=1&&e.plannedMinutes<=1440&&Number.isSafeInteger(e.elapsedMs)&&e.elapsedMs>0&&e.elapsedMs<e.plannedMinutes*60000&&
  typeof e.zone==='string'&&validLifeQuestTimezone(e.zone)&&!!uniqueWallTimeDate(e.date,e.clock,e.zone);
}
function validDateCancellation(value:unknown):value is ProtectedDateCancellation{
 if(!value||typeof value!=='object')return false;
 const c=value as ProtectedDateCancellation;
 const days=Array.isArray(c.days)?normalizeRoutineDays(c.days):null;
 return typeof c.date==='string'&&validProjectDate(c.date)&&typeof c.fromDay==='string'&&validProjectDate(c.fromDay)&&
  c.date>=c.fromDay&&isDateAdjustableProtectedKind(c.kind)&&typeof c.clock==='string'&&validReminderTime(c.clock)&&
  Number.isInteger(c.minutes)&&c.minutes>=1&&c.minutes<=1440&&!!days&&days.length===c.days.length&&days.includes(weekDay(c.date));
}
/** A cancellation belongs to one date of the original recurring schedule.
 * A changed clock/duration/start/day pattern cannot inherit that exception. */
function matchingCancellation(row:ProtectedTime,c:ProtectedDateCancellation):boolean{
 const days=row.days;
 return isDateAdjustableProtectedKind(row.kind)&&!!days?.length&&c.kind===row.kind&&c.fromDay===row.day&&c.clock===row.time&&c.minutes===row.minutes&&
   c.days.length===days.length&&c.days.every(d=>days.includes(d))&&protectedScheduleIncludesDate(row,c.date);
}
export function cancelledProtectedDates(row:ProtectedTime):ProtectedDateCancellation[]{
 return (row.cancelledDates??[]).filter(c=>matchingCancellation(row,c)).sort((a,b)=>a.date.localeCompare(b.date));
}
export function protectedDateCancelled(row:ProtectedTime,date:string):boolean{
 return (row.cancelledDates??[]).some(c=>c.date===date&&matchingCancellation(row,c));
}
/** A moved occurrence retains the recurring row's identity, original
 * signature and duration. No second synthetic task/window is created. */
export function rescheduledProtectedDates(row:ProtectedTime):ProtectedDateReschedule[]{
 return (row.rescheduledDates??[]).filter(r=>matchingCancellation(row,r)).sort((a,b)=>a.date.localeCompare(b.date));
}
export function protectedClockForDate(row:ProtectedTime,date:string):string{
 return (row.rescheduledDates??[]).find(r=>r.date===date&&matchingCancellation(row,r))?.newClock??row.time;
}
function validDateReschedule(value:unknown):value is ProtectedDateReschedule{
 return validDateCancellation(value)&&typeof (value as ProtectedDateReschedule).newClock==='string'&&validReminderTime((value as ProtectedDateReschedule).newClock)&&(value as ProtectedDateReschedule).newClock!==value.clock;
}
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
 // An exam sitting is one explicitly authored fixed occurrence. It cannot
 // inherit recurrence, early-release/cancellation history, or care alarms.
 if(row.kind==='exam'){
  if(typeof row.examZone!=='string'||!validLifeQuestTimezone(row.examZone)||row.days!==undefined||row.earlyEnds!==undefined||row.cancelledDates!==undefined||row.rescheduledDates!==undefined||row.reminderEnabled!==undefined)return false;
 }else if(row.examZone!==undefined)return false;
 return typeof row.id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(row.id)&&protectedKinds.includes(row.kind)
  &&(row.cancelledDates===undefined||row.kind!=='prayer'&&Array.isArray(row.cancelledDates)&&row.cancelledDates.length<=366&&row.cancelledDates.every(validDateCancellation)&&new Set(row.cancelledDates.map(c=>c.date)).size===row.cancelledDates.length)
  &&(row.rescheduledDates===undefined||row.kind!=='prayer'&&Array.isArray(row.rescheduledDates)&&row.rescheduledDates.length<=366&&row.rescheduledDates.every(validDateReschedule)&&new Set(row.rescheduledDates.map(r=>r.date)).size===row.rescheduledDates.length)
  &&(row.earlyEnds===undefined||row.kind!=='prayer'&&Array.isArray(row.earlyEnds)&&row.earlyEnds.length<=366&&row.earlyEnds.every(validEarlyEnd)&&new Set(row.earlyEnds.map(e=>e.date)).size===row.earlyEnds.length)
  &&typeof row.title==='string'&&row.title===row.title.trim()&&row.title.length>=1&&row.title.length<=80&&typeof row.day==='string'&&validProjectDate(row.day)&&
  typeof row.time==='string'&&validReminderTime(row.time)&&Number.isInteger(row.minutes)&&row.minutes>=1&&row.minutes<=1440&&
  (row.days===undefined||!!normalized&&normalized.length===row.days.length)&&
  (row.repeatUntil===undefined||typeof row.repeatUntil==='string'&&validProtectedRepeatEnd(row.day,row.days,row.repeatUntil))&&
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
 const dates=Array.from({length:11},(_,index)=>dayShift(today,index-2));
 return dates.filter(date=>protectedScheduleIncludesDate(entry,date)&&!protectedDateCancelled(entry,date));
}
export function protectedOccurrence(entry:ProtectedTime,timeZone:string,date?:string,resolve:UniqueWallTimeResolver=uniqueWallTimeDate):ProtectedOccurrence|null{
 const occurrenceDay=date??(entry.days?Array.from({length:7},(_,i)=>dayShift(entry.day,i)).find(day=>protectedScheduleIncludesDate(entry,day)):entry.day);
 if(!occurrenceDay||!protectedScheduleIncludesDate(entry,occurrenceDay)||date!==undefined&&protectedDateCancelled(entry,occurrenceDay))return null;
 const clock=date===undefined?entry.time:protectedClockForDate(entry,occurrenceDay);
 const start=resolve(occurrenceDay,clock,entry.prayerWindow?.zone??entry.examZone??timeZone);
 if(!start)return null;
 const earlyEnd=isClassOrWork(entry.kind)?entry.earlyEnds?.find(e=>e.date===occurrenceDay&&e.kind===entry.kind&&e.clock===clock&&e.plannedMinutes===entry.minutes):undefined;
 return {entry,date:occurrenceDay,startsAt:start.toISOString(),endsAt:new Date(start.getTime()+(earlyEnd?.elapsedMs??entry.minutes*60000)).toISOString(),...(earlyEnd?{earlyEnd}:{})};
}
/** A time from the previous local day can still be active across midnight.
 * Never turn a protected window into a reward-bearing task. */
export function protectedTimeBlocks(entries:readonly ProtectedTime[],now:Date,timeZone:string,resolve:UniqueWallTimeResolver=uniqueWallTimeDate):NamedStudyBlock[]{
 const today=profileDayKey(now,timeZone);if(!today)return [];
 return entries.flatMap(entry=>occurrenceDates(entry,today).flatMap(date=>{
  const occurrence=protectedOccurrence(entry,timeZone,date,resolve);
  if(!occurrence||Date.parse(occurrence.endsAt)<=now.getTime()||Date.parse(occurrence.startsAt)>now.getTime()+8*DAY)return [];
  return [{id:'protected:'+entry.id+':'+date,title:entry.title,starts_at:occurrence.startsAt,ends_at:occurrence.endsAt,
   domain:entry.kind==='meal'?'food':entry.kind==='sleep'||entry.kind==='rest'?'rest':entry.kind==='hydration'?'hydration':entry.kind==='prayer'?'prayer':'personal'} as NamedStudyBlock];
 }));
}
/** If a profile-zone change makes a saved wall time impossible/ambiguous,
 * hold suggestions until the user explicitly fixes the affected window. */
export function unresolvedProtectedTimes(entries:readonly ProtectedTime[],today:string,timeZone:string,resolve:UniqueWallTimeResolver=uniqueWallTimeDate){
 if(!validProjectDate(today))return entries;
 const yesterday=dayShift(today,-1),horizon=dayShift(today,8);
 return entries.filter(entry=>occurrenceDates(entry,today).some(date=>date>=yesterday&&date<=horizon&&!protectedOccurrence(entry,timeZone,date,resolve)));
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

/** Distinct zone labels can describe the same actual sitting after travel.
 * Compare the authored name and absolute interval, never the wall-time label. */
export function sameExamSitting(a:ProtectedTime,b:ProtectedTime):boolean{
 if(a.kind!=='exam'||b.kind!=='exam'||!validProtectedTime(a)||!validProtectedTime(b)||a.title.toLowerCase().replace(/\s+/g,' ')!==b.title.toLowerCase().replace(/\s+/g,' '))return false;
 const first=protectedOccurrence(a,a.examZone!),second=protectedOccurrence(b,b.examZone!);
 return !!first&&!!second&&first.startsAt===second.startsAt&&first.endsAt===second.endsAt;
}

/** Exact reviewed edits/removals. A new snapshot must never silently replace a
 * window modified since its editor or removal review opened. */
export function applyReviewedProtectedTime(rows:ProtectedTime[],reviewed:ProtectedTime|null,replacement:ProtectedTime|null):ProtectedTime[]|null{
 if(replacement&&!validProtectedTime(replacement))return null;
 if(replacement?.prayerWindow&&rows.some(row=>row.id!==replacement.id&&row.prayerWindow?.id===replacement.prayerWindow?.id))return null;
 // Keep exam sittings factual and prevent exact duplicate blocks from the
 // ordinary editor as well as the existing batch reviewer.
 if(replacement?.kind==='exam'&&rows.some(row=>row.id!==replacement.id&&sameExamSitting(row,replacement)))return null;
 if(reviewed?.kind==='exam'&&replacement?.kind==='exam'&&reviewed.examZone!==replacement.examZone)return null;
 if(reviewed&&replacement&&reviewed.kind!==replacement.kind&&(reviewed.kind==='exam'||replacement.kind==='exam'))return null;
 if(reviewed===null){
  if(!replacement||rows.some(row=>row.id===replacement.id)||rows.length>=500)return null;
  return [...rows,replacement];
 }
 if(!rows.some(row=>row.id===reviewed.id&&JSON.stringify(row)===JSON.stringify(reviewed))||replacement&&replacement.id!==reviewed.id)return null;
 return replacement?rows.map(row=>row.id===reviewed.id?replacement:row):rows.filter(row=>row.id!==reviewed.id);
}


/** A departure is a reviewed end to one actual occurrence, not a schedule edit.
 * Store elapsed time against the date and original schedule signature; future
 * days are unchanged. A changed signature never inherits an old departure. */
export type EarlyDepartureCandidate={source:ProtectedTime;date:string;startsAt:string;plannedEndsAt:string;endedAt:string};
export type EarlyDepartureSeed={owner:string;day:string;zone:string;checkedInAt:number;rows:ProtectedTime[];candidate:EarlyDepartureCandidate};
export function earlyDepartureCandidates(rows:readonly ProtectedTime[],day:string,zone:string,checkedInAt:number):EarlyDepartureCandidate[]{
 if(!Number.isFinite(checkedInAt)||!validLifeQuestTimezone(zone)||profileDayKey(new Date(checkedInAt),zone)!==day)return [];
 const candidates:EarlyDepartureCandidate[]=[];
 for(const source of rows){
  if(!isClassOrWork(source.kind)||!validProtectedTime(source)||(source.earlyEnds?.length??0)>=366)continue;
  for(const date of occurrenceDates(source,day)){
   if(date>day||source.earlyEnds?.some(e=>e.date===date))continue;
   const occurrence=protectedOccurrence(source,zone,date);if(!occurrence)continue;
   const start=Date.parse(occurrence.startsAt),end=Date.parse(occurrence.endsAt);
   if(start<checkedInAt&&checkedInAt<end)candidates.push({source,date,startsAt:occurrence.startsAt,plannedEndsAt:occurrence.endsAt,endedAt:new Date(checkedInAt).toISOString()});
  }
 }
 return candidates.sort((a,b)=>a.plannedEndsAt.localeCompare(b.plannedEndsAt)||a.source.id.localeCompare(b.source.id));
}
export type ReportedDeparturePlace='class'|'lecture'|'uni'|'university'|'school'|'work'|'tuition'|'academy';
/** A reported place narrows the choices; it is not evidence that any
 * particular saved occurrence ended. Never shorten an unrelated window. */
export function departureChoices(candidates:readonly EarlyDepartureCandidate[],place?:ReportedDeparturePlace):EarlyDepartureCandidate[]{
 if(!place)return [...candidates];
 if(place==='tuition'||place==='academy')return candidates.filter(c=>new RegExp('(?:^|[^a-z])'+place+'(?:$|[^a-z])','i').test(c.source.title));
 if(place==='work')return candidates.filter(c=>c.source.kind==='work');
 return candidates.filter(c=>c.source.kind==='class');
}
export function applyReviewedEarlyDeparture(rows:ProtectedTime[],seed:EarlyDepartureSeed,owner:string,day:string,zone:string,now:number):ProtectedTime[]|null{
 if(seed.owner!==owner||seed.day!==day||seed.zone!==zone||profileDayKey(new Date(now),zone)!==day||!Number.isFinite(now)||now<seed.checkedInAt||now-seed.checkedInAt>30*60000||rows!==seed.rows)return null;
 const exact=earlyDepartureCandidates(rows,day,zone,seed.checkedInAt).find(c=>JSON.stringify(c)===JSON.stringify(seed.candidate));
 if(!exact||!isClassOrWork(exact.source.kind)||now>=Date.parse(exact.plannedEndsAt))return null;
 const early:ProtectedEarlyEnd={date:exact.date,kind:exact.source.kind,clock:protectedClockForDate(exact.source,exact.date),plannedMinutes:exact.source.minutes,elapsedMs:seed.checkedInAt-Date.parse(exact.startsAt),zone};
 return applyReviewedProtectedTime(rows,exact.source,{...exact.source,earlyEnds:[...(exact.source.earlyEnds??[]),early]});
}

/** Corrections are exact and date-specific. Only today's or yesterday's saved
 * matching occurrence is surfaced for immediate correction in Protected time. */
export function recentEarlyEnds(row:ProtectedTime,today:string):ProtectedEarlyEnd[]{
 if(!validProjectDate(today)||!isClassOrWork(row.kind))return [];
 const yesterday=dayShift(today,-1);
 return (row.earlyEnds??[]).filter(e=>(e.date===today||e.date===yesterday)&&e.kind===row.kind&&e.clock===protectedClockForDate(row,e.date)&&e.plannedMinutes===row.minutes&&
  protectedScheduleIncludesDate(row,e.date)).sort((a,b)=>b.date.localeCompare(a.date));
}
export function restoreReviewedEarlyEnd(rows:ProtectedTime[],source:ProtectedTime,record:ProtectedEarlyEnd,today:string):ProtectedTime[]|null{
 if(!recentEarlyEnds(source,today).some(e=>JSON.stringify(e)===JSON.stringify(record)))return null;
 const {earlyEnds,...regular}=source;
 const remaining=(earlyEnds??[]).filter(e=>e.date!==record.date);
 return applyReviewedProtectedTime(rows,source,remaining.length?{...regular,earlyEnds:remaining}:regular);
}

/** Read-only longer-horizon view of explicitly saved personal windows.
 * It projects the selected day plus possible continuing windows (up to two
 * prior date labels because a 24-hour duration can cross a DST transition);
 * it never creates occurrences, alarms, prayer windows, or rewards. */
export type LaterProtectedDayRow={id:string;title:string;kind:ProtectedKind;date:string;recurring:boolean;startsAt:string|null;endsAt:string|null;continues:boolean;endsLater:boolean;originalZone?:string};
export function laterProtectedDay(entries:readonly ProtectedTime[],day:string,zone:string,resolve:UniqueWallTimeResolver=uniqueWallTimeDate):LaterProtectedDayRow[]{
 if(!validProjectDate(day)||!validLifeQuestTimezone(zone))return [];
 const prior=dayShift(day,-1),earlier=dayShift(day,-2);
 return entries.flatMap<LaterProtectedDayRow>(entry=>{
  if(entry.kind==='prayer'||!validProtectedTime(entry))return [];
  if(entry.kind==='exam'){
   const date=entry.day,occ=protectedOccurrence(entry,zone,date,resolve);
   if(!occ)return date>=earlier&&date<=dayShift(day,2)?[{id:entry.id+':'+date,title:entry.title,kind:entry.kind,date,recurring:false,startsAt:null,endsAt:null,continues:false,endsLater:false,originalZone:entry.examZone}]:[];
   const first=profileDayKey(occ.startsAt,zone),last=profileDayKey(new Date(Date.parse(occ.endsAt)-1),zone);
   if(!first||!last||first>day||last<day)return [];
   return [{id:entry.id+':'+date,title:entry.title,kind:entry.kind,date:first,recurring:false,startsAt:occ.startsAt,endsAt:occ.endsAt,continues:first<day,endsLater:(profileDayKey(occ.endsAt,zone)??last)>day,originalZone:entry.examZone}];
  }
  return [earlier,prior,day].flatMap<LaterProtectedDayRow>(date=>{
   if(!protectedScheduleIncludesDate(entry,date)||protectedDateCancelled(entry,date))return [];
   const occ=protectedOccurrence(entry,zone,date,resolve);
   if(!occ){
    // An unresolved previous-day clock may affect this date. Do not imply
    // an actual overnight window or claim the selected day is clear.
    return [{id:entry.id+':'+date,title:entry.title,kind:entry.kind,date,recurring:!!entry.days,startsAt:null,endsAt:null,continues:false,endsLater:false}];
   }
   const last=profileDayKey(new Date(Date.parse(occ.endsAt)-1),zone);
   if(!last||last<day)return [];
   return [{id:entry.id+':'+date,title:entry.title,kind:entry.kind,date,recurring:!!entry.days,startsAt:occ.startsAt,endsAt:occ.endsAt,continues:date!==day,endsLater:(profileDayKey(occ.endsAt,zone)??last)>day}];
  });
 }).sort((a,b)=>(a.startsAt??'9999').localeCompare(b.startsAt??'9999')||a.id.localeCompare(b.id));
}
