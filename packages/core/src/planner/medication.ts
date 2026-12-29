import {uniqueWallTimeDate} from '../notifications/studyReminders';
import {validLifeQuestTimezone} from './onboarding';
export type MedicationOutcome = 'taken'|'skipped'|'snoozed'|'not_sure';

export type MedicationInput = {
  name:string;
  dose:string;
  unit:string;
  instructions:string;
  times:string[];
  /** Explicit weekday selection in the pinned calendar (0 Sunday). Absent means daily. */
  days?:number[];
  startDate:string;
  endDate:string|null;
  source:string;
};

export type MedicationReminder = MedicationInput & {
  id:string;
  active:boolean;
  createdAt:string;
  /** Pinned wall timezone, independent of later profile timezone changes. Legacy v1 rows may omit it. */
  timeZone?:string;
  /** Retired by explicit reviewed replacement. Original instructions and records are immutable. */
  replacedBy?:string;
  retiredAt?:string;
};

export type MedicationRecord = {
  id:string;
  reminderId:string;
  scheduledDate:string;
  /** null only for records migrated from the first review build. */
  scheduledTime:string|null;
  outcome:MedicationOutcome;
  recordedAt:string;
  correctionOf:string|null;
};

export type MedicationStore = {
  version:1|2;
  reminders:MedicationReminder[];
  records:MedicationRecord[];
};

export const emptyMedicationStore=():MedicationStore=>({version:1,reminders:[],records:[]});

const datePattern=/^\d{4}-\d{2}-\d{2}$/;
const timePattern=/^([01]\d|2[0-3]):[0-5]\d$/;
const isDate=(value:string)=>{
  if(!datePattern.test(value))return false;
  const [y,m,d]=value.split('-').map(Number);
  const parsed=new Date(Date.UTC(y,m-1,d));
  return parsed.getUTCFullYear()===y&&parsed.getUTCMonth()===m-1&&parsed.getUTCDate()===d;
};
const clean=(value:string,max:number)=>value.trim().slice(0,max);
const validMedicationDays=(days:unknown):days is number[]=>Array.isArray(days)&&days.length>=1&&days.length<=7&&days.every(day=>Number.isInteger(day)&&day>=0&&day<=6)&&new Set(days).size===days.length;
const weekday=(date:string)=>new Date(date+'T00:00:00Z').getUTCDay();
export function medicationOccursOn(reminder:Pick<MedicationInput,'startDate'|'endDate'|'days'>,date:string):boolean{
  return isDate(date)&&date>=reminder.startDate&&(!reminder.endDate||date<=reminder.endDate)&&
    (reminder.days===undefined||validMedicationDays(reminder.days)&&reminder.days.includes(weekday(date)));
}
export function firstMedicationDate(reminder:Pick<MedicationInput,'startDate'|'endDate'|'days'>):string|null{
  if(!isDate(reminder.startDate)||reminder.endDate!==null&&!isDate(reminder.endDate)||reminder.endDate&&reminder.endDate<reminder.startDate)return null;
  for(let offset=0;offset<7;offset++){
    const date=addMedicationDays(reminder.startDate,offset);
    if(medicationOccursOn(reminder,date))return date;
  }
  return null;
}
export function medicationRepeatLabel(reminder:Pick<MedicationInput,'days'>):string{
  if(reminder.days===undefined)return 'Every day';
  const labels=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  return validMedicationDays(reminder.days)?[1,2,3,4,5,6,0].filter(day=>reminder.days!.includes(day)).map(day=>labels[day]).join(', '):'Choose days';
}


export function validateMedicationInput(input:MedicationInput):
  {value:MedicationInput}|{error:string}{
  const name=clean(input.name,100),dose=clean(input.dose,40),unit=clean(input.unit,30);
  const instructions=clean(input.instructions,400),source=clean(input.source,160);
  const startDate=input.startDate.trim(),endDate=input.endDate?.trim()||null;
  const times=[...new Set(input.times.map(value=>value.trim()))].sort();
  if(!name)return {error:'Enter the medication or supplement name.'};
  if(!dose||!unit)return {error:'Enter the dose exactly as written and its unit.'};
  if(!source)return {error:'Enter where these instructions came from.'};
  if(!isDate(startDate)||!!endDate&&!isDate(endDate))return {error:'Use valid start and end dates in YYYY-MM-DD format.'};
  if(endDate&&endDate<startDate)return {error:'End date cannot be before the start date.'};
  if(!times.length||times.some(value=>!timePattern.test(value)))return {error:'Enter at least one valid reminder time in HH:MM format.'};
  if(input.days!==undefined&&!validMedicationDays(input.days))return {error:'Choose at least one distinct weekday from your written schedule.'};
  const value={name,dose,unit,instructions,times,startDate,endDate,source,...(input.days!==undefined?{days:[...input.days].sort((a,b)=>a-b)}:{})};
  if(!firstMedicationDate(value))return {error:'The date range contains none of your selected weekdays. Review the written schedule.'};
  return {value};

}

export function createMedicationReminder(input:MedicationInput,id:string,createdAt:string,timeZone?:string):MedicationReminder{
  const checked=validateMedicationInput(input);
  if('error' in checked)throw new Error(checked.error);
  if(!id.trim()||!Number.isFinite(Date.parse(createdAt)))throw new Error('Invalid medication reminder identity.');
  if(timeZone!==undefined&&!validLifeQuestTimezone(timeZone))throw new Error('Enter a valid medication reminder timezone.');
  return {...checked.value,id:id.trim(),active:true,createdAt,...(timeZone?{timeZone}:{})};
}

// Version 2 prevents older daily-only builds interpreting a weekly schedule
// as a dose reminder on every day. Existing daily-only bytes stay v1.
export function appendMedicationReminder(store:MedicationStore,reminder:MedicationReminder):MedicationStore{
  if(store.reminders.some(r=>r.id===reminder.id))throw Error('This reminder already exists.');
  return {...store,version:reminder.days!==undefined?2:store.version,reminders:[...store.reminders,reminder]};
}
export type MedicationSlotTarget={reminderId:string;scheduledDate:string;scheduledTime:string};
/** Never reinterpret a delivered or historical alert as today's dose. */
export function resolveMedicationTarget(store:MedicationStore,target:MedicationSlotTarget,today:string){
  const reminder=store.reminders.find(item=>item.id===target.reminderId);
  const date=target.scheduledDate,time=target.scheduledTime;
  if(!reminder||!isDate(date)||!isDate(today)||date>today||
    (reminder.replacedBy&&!latestMedicationOutcome(store,reminder.id,date,time))||
    !medicationOccursOn(reminder,date)||
    !timePattern.test(time)||!reminder.times.includes(time))return null;
  return {reminder,date,time,canSnooze:reminder.active&&!reminder.replacedBy&&date===today};
}
export function medicationDateInZone(now:Date,timeZone:string){return dateInZone(now,timeZone);}
export function medicationZone(reminder:MedicationReminder,profileZone:string){return reminder.timeZone??profileZone;}
export function medicationDateForReminder(reminder:MedicationReminder,now:Date,profileZone:string){
  return dateInZone(now,medicationZone(reminder,profileZone));
}
/** Legacy reminders had the current saved profile zone implicitly. Pin it
 * before any timezone editing is enabled, then preserve it on every reload. */
export function pinLegacyMedicationZones(store:MedicationStore,verifiedProfileZone:string):MedicationStore{
  if(!validLifeQuestTimezone(verifiedProfileZone))throw Error('Medication timezone unavailable.');
  if(store.reminders.every(reminder=>reminder.timeZone!==undefined))return store;
  return {...store,reminders:store.reminders.map(reminder=>reminder.timeZone===undefined?{...reminder,timeZone:verifiedProfileZone}:reminder)};
}
/** Use the reminder's own day, and never snooze a future or ambiguous slot. */
export function resolveMedicationTargetAt(store:MedicationStore,target:MedicationSlotTarget,now:Date,profileZone:string){
  const reminder=store.reminders.find(r=>r.id===target.reminderId);if(!reminder)return null;
  const zone=medicationZone(reminder,profileZone),today=medicationDateForReminder(reminder,now,profileZone);
  if(!today)return null;
  const slot=resolveMedicationTarget(store,target,today);if(!slot)return null;
  const due=uniqueWallTimeDate(slot.date,slot.time,zone);
  return {...slot,zone,today,canSnooze:slot.canSnooze&&!!due&&due<=now};
}
const outcomes:MedicationOutcome[]=['taken','skipped','snoozed','not_sure'];
export function recordMedicationOutcome(store:MedicationStore,input:{
  id:string;reminderId:string;scheduledDate:string;scheduledTime:string;outcome:MedicationOutcome;recordedAt:string;correctionOf?:string|null;
}):MedicationStore{
  const reminder=store.reminders.find(item=>item.id===input.reminderId);
  if(!reminder)throw new Error('Medication reminder not found.');
  if(!isDate(input.scheduledDate)||!timePattern.test(input.scheduledTime)||
    !medicationOccursOn(reminder,input.scheduledDate)||
    !reminder.times.includes(input.scheduledTime)||!outcomes.includes(input.outcome)||!input.id.trim()||
    !Number.isFinite(Date.parse(input.recordedAt)))throw new Error('Invalid medication record.');
  const correction=input.correctionOf
    ? store.records.find(item=>item.id===input.correctionOf):undefined;
  if(input.correctionOf&&(!correction||correction.reminderId!==input.reminderId||
    correction.scheduledDate!==input.scheduledDate||correction.scheduledTime!==input.scheduledTime))
    throw new Error('Invalid medication correction.');
  if(reminder.replacedBy&&(input.outcome==='snoozed'||!correction||latestMedicationOutcome(store,reminder.id,input.scheduledDate,input.scheduledTime)?.id!==correction.id))
    throw new Error('Replaced reminders allow corrections to recorded entries only.');
  if(store.records.some(item=>item.id===input.id))throw new Error('Medication record already exists.');
  return {...store,records:[...store.records,{
    id:input.id.trim(),reminderId:input.reminderId,scheduledDate:input.scheduledDate,
    scheduledTime:input.scheduledTime,outcome:input.outcome,recordedAt:input.recordedAt,correctionOf:correction?.id??null,
  }]};
}

export function latestMedicationOutcome(store:MedicationStore,reminderId:string,date:string,time?:string){
  return [...store.records].reverse().find(item=>item.reminderId===reminderId&&item.scheduledDate===date&&
    (time===undefined||item.scheduledTime===time))??null;
}

export function medicationReminderStatus(reminder:MedicationReminder,today:string):'ended'|'paused'|'scheduled'|'active'|'replaced'{
  if(reminder.replacedBy)return 'replaced';
  if(reminder.endDate&&reminder.endDate<today)return 'ended';
  if(!reminder.active)return 'paused';
  return reminder.startDate>today?'scheduled':'active';
}
export function activeMedicationReminders(store:MedicationStore,date:string){
  return store.reminders.filter(item=>medicationReminderStatus(item,date)==='active'&&medicationOccursOn(item,date));
}
/** Pause or resume the existing schedule only. No dose, date or history edits. */
export function setMedicationReminderActive(store:MedicationStore,id:string,active:boolean,today:string):MedicationStore{
  const reminder=store.reminders.find(item=>item.id===id);
  if(!reminder||!isDate(today)||['ended','replaced'].includes(medicationReminderStatus(reminder,today)))
    throw new Error('This reminder is no longer available.');
  if(reminder.active===active)return store;
  return {...store,reminders:store.reminders.map(item=>item.id===id?{...item,active}:item)};
}


/** Review and atomically retire one exact local schedule, creating a fresh
 * identity for the explicitly entered replacement. Does not alter treatment,
 * prior instructions, recorded outcomes or ask for notification permission.
 * Same-day replacement is possible only when every first-day clock is uniquely
 * resolved and still in the future; never invent a historical slot. */
export function replaceMedicationReminder(store:MedicationStore,expected:MedicationReminder,input:MedicationInput,
  newId:string,newZone:string,now:Date,profileZone:string):MedicationStore{
  const original=store.reminders.find(r=>r.id===expected.id);
  if(!original||JSON.stringify(original)!==JSON.stringify(expected)||store.reminders.some(r=>r.id===newId)||
     !Number.isFinite(now.getTime())||now.getTime()<Date.parse(original.createdAt))throw Error('The saved reminder changed. Open a fresh review.');
  const oldDay=medicationDateForReminder(original,now,profileZone),newDay=medicationDateInZone(now,newZone);
  if(!oldDay||!newDay||['ended','replaced'].includes(medicationReminderStatus(original,oldDay)))
    throw Error('This saved reminder is no longer available for replacement.');
  const replacement=createMedicationReminder(input,newId,now.toISOString(),newZone);
  if(store.reminders.some(r=>r.id===replacement.id))throw Error('This replacement already exists.');
  if(replacement.startDate<newDay)throw Error('Choose today or a future date from your written instructions.');
  const firstDate=firstMedicationDate(replacement);
  if(!firstDate)throw Error('No scheduled date in the written range.');
  const firstTimes=replacement.times.map(time=>uniqueWallTimeDate(firstDate,time,newZone));
  if(firstTimes.some(time=>!time||time<=now))throw Error('Every first-day reminder time must be unique and still upcoming. Review your written date and times.');
  const originalZone=medicationZone(original,profileZone);
  if(store.records.some(record=>record.reminderId===original.id&&record.scheduledTime!==null&&
     firstTimes.some(time=>time?.getTime()===uniqueWallTimeDate(record.scheduledDate,record.scheduledTime!,originalZone)?.getTime())))
    throw Error('One replacement time matches an already recorded original slot. Review the saved record and written schedule.');
  return appendMedicationReminder({...store,reminders:store.reminders.map(r=>r.id===original.id?{...r,active:false,replacedBy:replacement.id,retiredAt:now.toISOString()}:r)},replacement);
}


export type MedicationNotificationItem = {
  id:string;
  reminderId:string;
  scheduledDate:string;
  scheduledTime:string;
  triggerTime:Date;
};

export type ExistingMedicationNotification = {id:string;triggerMs:number|null};

const zoneFormatters=new Map<string,Intl.DateTimeFormat>();
const zoneParts=(date:Date,timeZone:string)=>{
  try{
    let formatter=zoneFormatters.get(timeZone);
    if(!formatter){if(zoneFormatters.size>=32)zoneFormatters.delete(zoneFormatters.keys().next().value!);
      formatter=new Intl.DateTimeFormat('en-US-u-ca-iso8601',{timeZone,year:'numeric',month:'2-digit',
      day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});zoneFormatters.set(timeZone,formatter);}
    const parts=formatter.formatToParts(date);
    const read=(type:Intl.DateTimeFormatPartTypes)=>Number(parts.find(part=>part.type===type)?.value);
    const value={year:read('year'),month:read('month'),day:read('day'),hour:read('hour'),minute:read('minute'),second:read('second')};
    return Object.values(value).every(Number.isFinite)?value:null;
  }catch{return null;}
};

const addMedicationDays=(date:string,days:number)=>{
  const [year,month,day]=date.split('-').map(Number);
  const next=new Date(Date.UTC(year,month-1,day+days));
  return next.toISOString().slice(0,10);
};

const dateInZone=(date:Date,timeZone:string)=>{
  const parts=zoneParts(date,timeZone);
  return parts?`${parts.year.toString().padStart(4,'0')}-${parts.month.toString().padStart(2,'0')}-${parts.day.toString().padStart(2,'0')}`:null;
};

export type MedicationClockGap={reminderId:string;scheduledDate:string;scheduledTime:string;timeZone:string};
export type MedicationScheduleReview={items:MedicationNotificationItem[];clockGaps:MedicationClockGap[];omittedCount:number};
/** Each reminder's own calendar and timezone stays pinned. Missing or
 * repeated DST hours are not guessed. Review reports gaps and queue limits. */
export function reviewMedicationSchedule(store:MedicationStore,profileZone:string,now:Date=new Date(),
  horizonDays=14,maxItems=50):MedicationScheduleReview{
  const empty={items:[],clockGaps:[],omittedCount:0};
  if(!Number.isFinite(now.getTime())||horizonDays<1||maxItems<1)return empty;
  const result:MedicationNotificationItem[]=[],clockGaps:MedicationClockGap[]=[];
  const recorded=new Set(store.records.filter(item=>item.scheduledTime!==null).map(item=>JSON.stringify([item.reminderId,item.scheduledDate,item.scheduledTime])));
  for(const reminder of store.reminders){
    if(!reminder.active)continue;
    const zone=medicationZone(reminder,profileZone),first=dateInZone(now,zone);
    if(!first)continue;
    for(let offset=0;offset<horizonDays;offset++){
      const date=addMedicationDays(first,offset);
      if(medicationReminderStatus(reminder,date)!=='active'||!medicationOccursOn(reminder,date))continue;
      for(const time of reminder.times){
        if(recorded.has(JSON.stringify([reminder.id,date,time])))continue;
        const triggerTime=uniqueWallTimeDate(date,time,zone);
        if(!triggerTime){clockGaps.push({reminderId:reminder.id,scheduledDate:date,scheduledTime:time,timeZone:zone});continue;}
        if(triggerTime<=now)continue;
        result.push({id:`lq-med:${encodeURIComponent(reminder.id)}:${date}:${time.replace(':','')}`,
          reminderId:reminder.id,scheduledDate:date,scheduledTime:time,triggerTime});
      }
    }
  }
  result.sort((left,right)=>left.triggerTime.getTime()-right.triggerTime.getTime()||left.id.localeCompare(right.id));
  return {items:result.slice(0,maxItems),clockGaps,omittedCount:Math.max(0,result.length-maxItems)};
}
export function computeMedicationNotificationSchedules(store:MedicationStore,timeZone:string,now:Date=new Date(),
  horizonDays=14,maxItems=50):MedicationNotificationItem[]{
  return reviewMedicationSchedule(store,timeZone,now,horizonDays,maxItems).items;
}

export function diffMedicationNotificationSchedules(existing:ExistingMedicationNotification[],
  desiredItems:MedicationNotificationItem[]){
  const desired=new Map(desiredItems.map(item=>[item.id,item]));
  const current=new Map(existing.map(item=>[item.id,item]));
  const toCancel:string[]=[],toSchedule:MedicationNotificationItem[]=[];
  for(const [id,item] of current){
    const next=desired.get(id);
    if(!next||item.triggerMs!==next.triggerTime.getTime())toCancel.push(id);
    else desired.delete(id);
  }
  toSchedule.push(...desired.values());
  return {toCancel,toSchedule};
}

export function decodeMedicationStore(raw:string|null):MedicationStore{
  if(raw===null)return emptyMedicationStore();
  const parsed:unknown=JSON.parse(raw);
  if(!parsed||typeof parsed!=='object')throw new Error('Invalid medication store.');
  const value=parsed as Partial<MedicationStore>;
  if((value.version!==1&&value.version!==2)||!Array.isArray(value.reminders)||!Array.isArray(value.records))throw new Error('Invalid medication store.');
  const reminderIds=new Set<string>();
  for(const item of value.reminders){
    if(!item||typeof item!=='object')throw new Error('Invalid medication reminder.');
    const reminder=item as MedicationReminder;
    const checked=validateMedicationInput(reminder);
    if('error' in checked||(reminder.days!==undefined&&(value.version!==2||JSON.stringify(reminder.days)!==JSON.stringify(checked.value.days)))||typeof reminder.id!=='string'||!reminder.id||reminderIds.has(reminder.id)||
      typeof reminder.active!=='boolean'||typeof reminder.createdAt!=='string'||
      !Number.isFinite(Date.parse(reminder.createdAt))||
      (reminder.timeZone!==undefined&&(typeof reminder.timeZone!=='string'||!validLifeQuestTimezone(reminder.timeZone))))throw new Error('Invalid medication reminder.');
    reminderIds.add(reminder.id);
  }
  const replacedTargets=new Set<string>();
  for(const [index,reminder] of value.reminders.entries()){
    const replaced=reminder.replacedBy!==undefined||reminder.retiredAt!==undefined;
    if(!replaced)continue;
    const successor=value.reminders.slice(index+1).find(r=>r.id===reminder.replacedBy);
    if(typeof reminder.replacedBy!=='string'||!successor||replacedTargets.has(reminder.replacedBy)||
       reminder.active||typeof reminder.retiredAt!=='string'||!Number.isFinite(Date.parse(reminder.retiredAt))||
       successor.createdAt!==reminder.retiredAt||Date.parse(reminder.retiredAt)<Date.parse(reminder.createdAt))
      throw Error('Invalid medication replacement history.');
    replacedTargets.add(reminder.replacedBy);
  }
  const recordIds=new Set<string>();
  for(const item of value.records){
    if(!item||typeof item!=='object')throw new Error('Invalid medication record.');
    const record=item as MedicationRecord;
    const scheduledReminder=value.reminders.find(r=>r.id===record.reminderId);
    if(typeof record.id!=='string'||!record.id||recordIds.has(record.id)||!reminderIds.has(record.reminderId)||
      !isDate(record.scheduledDate)||(scheduledReminder?.days!==undefined&&!medicationOccursOn(scheduledReminder,record.scheduledDate))||
      !(record.scheduledTime===null||record.scheduledTime===undefined||
        typeof record.scheduledTime==='string'&&timePattern.test(record.scheduledTime))||
      typeof record.scheduledTime==='string'&&!value.reminders.find(reminder=>reminder.id===record.reminderId)?.times.includes(record.scheduledTime)||
      !outcomes.includes(record.outcome)||
      typeof record.recordedAt!=='string'||!Number.isFinite(Date.parse(record.recordedAt))||
      !(record.correctionOf===null||typeof record.correctionOf==='string'))throw new Error('Invalid medication record.');
    recordIds.add(record.id);
  }
  const migratedRecords=value.records.map(record=>({...record,scheduledTime:record.scheduledTime??null}));
  for(const [index,record] of migratedRecords.entries()){
    if(record.correctionOf&&!migratedRecords.slice(0,index).some(previous=>previous.id===record.correctionOf&&
      previous.reminderId===record.reminderId&&previous.scheduledDate===record.scheduledDate&&
      previous.scheduledTime===record.scheduledTime))
      throw new Error('Invalid medication correction.');
  }
  return {...value,records:migratedRecords} as MedicationStore;
}
