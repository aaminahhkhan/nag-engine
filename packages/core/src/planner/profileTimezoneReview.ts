import {studySessionClock} from './studyWeek';
import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate,validReminderTime} from '../notifications/studyReminders';
import {validLifeQuestTimezone} from './onboarding';
import {validProjectDate,type ProjectCard} from './projects';
import {normalizeRoutineDays} from './routineDays';
import {type ProtectedTime,validProtectedTime,protectedOccurrence,protectedDateCancelled,protectedClockForDate,rescheduledProtectedDates} from './protectedTime';
import type {MedicationStore} from './medication';

type ZonedOneOff={id:string;taskId:string;title:string;day:string;scheduledAt:string|null;minutes:number|null;plannedClock?:string|null;routineOverride?:boolean};
type ZonedRoutine={id:string;title:string;clock:string|null;minutes:number|null;days:unknown;createdAt:string;startDay?:string|null};
export type CloudTimezoneReview={
  owner:string;profileZone:string;targetZone:string;checkedAt:string;oldDay:string;targetDay:string;reviewRevision:string;
  complete:boolean;pendingCount:number;routineCount:number;settledCount:number;savedPrayerCount:number;
  prayersEnabled:boolean;prayerLocationConfigured:boolean;quietStart:string|null;quietEnd:string|null;
  pending:ZonedOneOff[];routines:ZonedRoutine[];
  applyAllowed?:boolean;applyBlockers?:string[];
};

const timestamp=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&/[TZ+]/.test(value);
const integer=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const positiveOrNull=(value:unknown)=>value===null||integer(value)&&value>0;
const str=(value:unknown):value is string=>typeof value==='string'&&value.length>0;
const day=(value:unknown):value is string=>typeof value==='string'&&validProjectDate(value);
const obj=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);

/** Never treat a malformed/incomplete RPC response as a valid apply review. */
export function decodeCloudTimezoneReview(value:unknown,owner:string,oldZone:string,newZone:string):CloudTimezoneReview{
  if(!obj(value)||value.owner!==owner||value.profileZone!==oldZone||value.targetZone!==newZone||
    !validLifeQuestTimezone(oldZone)||!validLifeQuestTimezone(newZone)||!timestamp(value.checkedAt)||
    !day(value.oldDay)||!day(value.targetDay)||profileDayKey(value.checkedAt,oldZone)!==value.oldDay||
    profileDayKey(value.checkedAt,newZone)!==value.targetDay||typeof value.reviewRevision!=='string'||
    !/^[a-f0-9]{32}$/i.test(value.reviewRevision)||typeof value.complete!=='boolean'||
    !integer(value.pendingCount)||!integer(value.routineCount)||!integer(value.settledCount)||!integer(value.savedPrayerCount)||
    typeof value.prayersEnabled!=='boolean'||typeof value.prayerLocationConfigured!=='boolean'||
    !(value.quietStart===null||typeof value.quietStart==='string'&&validReminderTime(value.quietStart))||
    !(value.quietEnd===null||typeof value.quietEnd==='string'&&validReminderTime(value.quietEnd))||
    (value.applyAllowed!==undefined&&(typeof value.applyAllowed!=='boolean'||!Array.isArray(value.applyBlockers)||!value.applyBlockers.every(str)||value.applyAllowed!==(value.applyBlockers.length===0)))||
    !Array.isArray(value.pending)||!Array.isArray(value.routines)||
    value.pending.length!==Math.min(value.pendingCount,500)||value.routines.length!==Math.min(value.routineCount,500)||
    value.complete!==(value.pendingCount<=500&&value.routineCount<=500))
    throw Error('Could not verify the timezone review.');
  if(!value.pending.every(row=>obj(row)&&str(row.id)&&str(row.taskId)&&str(row.title)&&day(row.day)&&
    (row.scheduledAt===null||timestamp(row.scheduledAt))&&positiveOrNull(row.minutes)&&
    (row.plannedClock===undefined||row.plannedClock===null||typeof row.plannedClock==='string')&&
    (row.routineOverride===undefined||typeof row.routineOverride==='boolean'))||
    !value.routines.every(row=>obj(row)&&str(row.id)&&str(row.title)&&
    (row.clock===null||typeof row.clock==='string')&&positiveOrNull(row.minutes)&&timestamp(row.createdAt)&&(row.startDay===undefined||row.startDay===null||day(row.startDay)))||
    new Set(value.pending.map(row=>row.id)).size!==value.pending.length||
    new Set(value.routines.map(row=>row.id)).size!==value.routines.length)
    throw Error('The saved schedule review was incomplete.');
  return value as unknown as CloudTimezoneReview;
}

export type TimezoneImpact={id:string;kind:'one-off'|'routine'|'study'|'protected';title:string;
  oldClock:string;targetClock:string;effect:'same'|'move-day'|'clock-display'|'move-instant'|'needs-review'|'date-only';
  detail?:string;pinnedKind?:'exam'|'prayer'};
export type ProfileTimezoneImpact={
  oldZone:string;targetZone:string;oldNow:string;newNow:string;oldDay:string;targetDay:string;
  rows:TimezoneImpact[];warnings:string[];medicationZones:{zone:string;count:number}[];
  settledCount:number;savedPrayerCount:number;cloudComplete:boolean;localComplete:boolean;localApplyAllowed:boolean;
};

const shiftDay=(start:string,offset:number)=>new Date(Date.parse(start+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10);
const weekday=(date:string)=>new Date(date+'T00:00:00Z').getUTCDay()||7;
function wallLabel(date:Date,zone:string){
  const key=profileDayKey(date,zone);
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);
  return key+' · '+parts;
}
const onDate=(date:string,time:string)=>date+' · '+time;
const minuteClock=(value:string|null)=>value===null?null:/^\d{2}:\d{2}(?::00(?:\.0+)?)?$/.test(value)&&validReminderTime(value.slice(0,5))?value.slice(0,5):null;

/** Preview explicitly different semantics: dated one-offs preserve their
 * actual instants, routine/study/protected wall clocks follow the proposed
 * zone; pinned exam sittings, prayer breaks and medication are never shifted. No storage or server writes. */
export function buildProfileTimezoneImpact(snapshot:CloudTimezoneReview,local:{
  projects:readonly ProjectCard[];protectedTimes:readonly ProtectedTime[];medication:MedicationStore;
  ready:boolean;
}):ProfileTimezoneImpact{
  const checked=new Date(snapshot.checkedAt),oldZone=snapshot.profileZone,newZone=snapshot.targetZone;
  const warnings:string[]=[];
  let safeLocal=local.ready;
  const rows:TimezoneImpact[]=[];
  const pinnedExams:{id:string;title:string;start:number;end:number}[]=[];
  const wallSlots:{id:string;title:string;date:string;old:number;next:number;minutes:number|null}[]=[];
  const earliest=[snapshot.oldDay,snapshot.targetDay].sort()[0];
  if(snapshot.oldDay!==snapshot.targetDay)warnings.push('The current date differs between these zones. A calendar change needs a safe day-boundary review; do not silently close or reopen a day.');
  if(!snapshot.complete)warnings.push('More than 500 pending tasks or routines exist. This review is incomplete; no safe mass change can be inferred.');
  if(!local.ready)warnings.push('Local study, protected time or medication records are not fully available on this device. No complete review is possible.');
  if(snapshot.prayersEnabled&&snapshot.prayerLocationConfigured)warnings.push('Prayer times must be reviewed for the new location and zone. Existing prayer windows and recorded marks stay unchanged.');
  if(snapshot.savedPrayerCount>0)warnings.push('There are saved current or later prayer windows. They must not be regenerated or reassigned.');
  for(const item of snapshot.pending){
    if(!item.scheduledAt){
      const intended=item.plannedClock;
      rows.push({id:item.id,kind:'one-off',title:item.title,oldClock:item.day+' · '+(intended??'no time'),
        targetClock:intended?'Time needs review':item.day+' · no time',effect:intended?'needs-review':'date-only',
        detail:intended?'A clock was saved but no unique alarm exists. Review this entry before changing zones.':undefined});
      continue;
    }
    const instant=new Date(item.scheduledAt),oldClock=wallLabel(instant,oldZone),targetClock=wallLabel(instant,newZone);
    const newDay=profileDayKey(instant,newZone),oldDay=profileDayKey(instant,oldZone);
    const past=instant<=checked;
    const malformed=oldDay!==item.day;
    rows.push({id:item.id,kind:'one-off',title:item.title,oldClock,targetClock,
      effect:past||malformed||item.routineOverride&&oldDay!==newDay?'needs-review':oldClock===targetClock?'same':oldDay!==newDay?'move-day':'clock-display',
      detail:item.routineOverride&&oldDay!==newDay?'This individual routine time would cross into another date. Review that entry before changing zones.':malformed?'Saved date and instant already disagree. Review this task instead of shifting it.':past?'Already due or past. Do not silently reassign this occurrence.':'The exact scheduled instant stays fixed; its displayed local time/date may change.'});
  }
  const daysInHorizon=Array.from({length:14},(_,i)=>shiftDay(earliest,i));
  const wallRow=(kind:'routine'|'study'|'protected',id:string,title:string,dates:string[],clock:string,detail:string,minutes:number|null)=>{
    if(!dates.length)return;
    const comparisons=dates.map(date=>({date,old:uniqueWallTimeDate(date,clock,oldZone),next:uniqueWallTimeDate(date,clock,newZone)}));
    const blocked=comparisons.find(item=>!item.old||!item.next);
    const representative=blocked??comparisons[0];
    const differing=comparisons.some(item=>item.old?.getTime()!==item.next?.getTime());
    const past=comparisons.some(item=>!!item.old&&!!item.next&&item.old>checked&&item.next<=checked);
    for(const item of comparisons)if(item.old&&item.next&&item.old.getTime()!==item.next.getTime())
      wallSlots.push({id,title,date:item.date,old:item.old.getTime(),next:item.next.getTime(),minutes:minutes!==null&&Number.isSafeInteger(minutes)&&minutes>0?minutes:null});
    rows.push({id,kind,title,oldClock:onDate(representative.date,clock),targetClock:onDate(representative.date,clock),
      effect:blocked||past?'needs-review':differing?'move-instant':'same',
      detail:blocked?'Missing or repeated local clock on '+blocked.date+'. Choose a real local time.':past?'A previously upcoming slot would already be past in the target zone. Review it first.':
      detail+' '+comparisons.length+' scheduled '+(comparisons.length===1?'slot':'slots')+' checked; the wall time stays fixed.'+(differing&&representative.old&&representative.next?' Actual instant: '+wallLabel(representative.old,'UTC')+' UTC → '+wallLabel(representative.next,'UTC')+' UTC.':'')});
  };
  for(const routine of snapshot.routines){
    const days=normalizeRoutineDays(routine.days),clock=minuteClock(routine.clock);
    if(!days||routine.clock!==null&&!clock){
      rows.push({id:routine.id,kind:'routine',title:routine.title,oldClock:routine.clock??'No time',targetClock:'Review required',effect:'needs-review',detail:'Saved routine time or repeat days could not be verified.'});continue;
    }
    const startDay=routine.startDay??profileDayKey(routine.createdAt,oldZone)??earliest;
    const dates=daysInHorizon.filter(d=>d>=startDay&&days.includes(weekday(d))&&!snapshot.pending.some(item=>item.routineOverride&&item.taskId===routine.id&&item.day===d));
    if(!clock){rows.push({id:routine.id,kind:'routine',title:routine.title,oldClock:'Repeating · no time',targetClock:'Repeating · no time',effect:'date-only'});continue;}
    wallRow('routine',routine.id,routine.title,dates,clock,'Routine keeps its local schedule and repeat days.',routine.minutes);
  }
  for(const card of local.projects){
    if(card.completed)continue;
    for(const item of card.studyPlan?.sessions??[]){
      const clock=studySessionClock(item);
      if(item.complete||!clock||item.day<earliest)continue;
      const at=uniqueWallTimeDate(item.day,clock,oldZone);
      if(at&&at<=checked&&at.getTime()+item.minutes*60000>checked.getTime()){safeLocal=false;warnings.push('A timed study session is active now. Finish or reschedule it before switching the calendar.');}
      wallRow('study',card.id+':'+item.id,card.title+' · '+item.topic,[item.day],clock,'Study session stays on its chosen date.',item.minutes);
    }
  }
  for(const entry of local.protectedTimes){
    if(entry.prayerWindow||entry.kind==='exam'){
      const exam=entry.kind==='exam';
      const exact=exam&&!validProtectedTime(entry)?null:protectedOccurrence(entry,oldZone);
      const kind=exam?'exam sitting':'prayer break',originalZone=exam?entry.examZone:entry.prayerWindow?.zone;
      if(!exact||!originalZone){rows.push({id:entry.id,kind:'protected',title:entry.title,oldClock:entry.day+' · '+entry.time,targetClock:'Review required',effect:'needs-review',pinnedKind:exam?'exam':'prayer',detail:'Original saved '+kind+' could not be verified.'});continue;}
      const instant=new Date(exact.startsAt),end=new Date(exact.endsAt);
      if(end<=checked)continue;
      if(exam)pinnedExams.push({id:entry.id,title:entry.title,start:instant.getTime(),end:end.getTime()});
      if(instant<=checked){safeLocal=false;warnings.push('A protected '+kind+' is active now. Review it before switching the calendar.');}
      // The exam was authored in its original zone, not in whichever device
      // zone happens to be current. Show both displayed endpoints without
      // moving the event or treating them as reminder instants.
      const label=(zone:string)=>wallLabel(instant,zone)+(exam?' – '+wallLabel(end,zone):'');
      const oldClock=label(oldZone),targetClock=label(newZone);
      const changedDate=profileDayKey(instant,oldZone)!==profileDayKey(instant,newZone)||exam&&profileDayKey(new Date(end.getTime()-1),oldZone)!==profileDayKey(new Date(end.getTime()-1),newZone);
      rows.push({id:entry.id,kind:'protected',title:entry.title,oldClock,targetClock,
        effect:oldClock===targetClock?'same':changedDate?'move-day':'clock-display',
        pinnedKind:exam?'exam':'prayer',detail:exam?'The exact saved exam sitting stays fixed in its original '+originalZone+' zone for '+entry.minutes+' min. Only its local display changes; no card or reminder is changed.':'The exact saved prayer break stays fixed in its original '+originalZone+' window. Review the new prayer location; no prayer is marked.'});
      continue;
    }
    const dates=entry.days?daysInHorizon.filter(d=>d>=entry.day&&entry.days!.includes(weekday(d))&&!protectedDateCancelled(entry,d)):
      entry.day>=earliest?[entry.day]:[];
    const regularDates=dates.filter(d=>protectedClockForDate(entry,d)===entry.time);
    if(regularDates.length||!dates.length)wallRow('protected',entry.id,entry.title,regularDates,entry.time,'Protected time remains protected, with the same planned duration.',entry.minutes);
    const movedDates=rescheduledProtectedDates(entry).filter(r=>r.date>=earliest&&!protectedDateCancelled(entry,r.date)).map(r=>r.date);
    for(const date of movedDates)
      wallRow('protected',entry.id+':'+date,entry.title+' · one-date time',[date],protectedClockForDate(entry,date),'The explicitly rescheduled date keeps its own local clock and duration.',entry.minutes);
    const current=entry.days?earliest>=entry.day&&entry.days.includes(weekday(earliest))?protectedOccurrence(entry,oldZone,earliest):null:
      entry.day===earliest?protectedOccurrence(entry,oldZone,earliest):null;
    if(current&&Date.parse(current.startsAt)<=checked.getTime()&&Date.parse(current.endsAt)>checked.getTime())
      {safeLocal=false;warnings.push('A protected window is active now. Review it before switching the calendar.');}
    const yesterday=shiftDay(earliest,-1);
    const previous=(entry.days?yesterday>=entry.day&&entry.days.includes(weekday(yesterday)):entry.day===yesterday)&&protectedOccurrence(entry,oldZone,yesterday);
    if(previous&&Date.parse(previous.endsAt)>checked.getTime()&&Date.parse(previous.startsAt)<=checked.getTime())
      {safeLocal=false;warnings.push('A protected window is currently continuing from the previous day. Review it before switching the calendar.');}
  }
  // Only block a *new* known collision with a fixed exam. Existing overlap
  // remains unchanged, and unknown duration is treated as its authored start
  // point rather than guessed work. No source record is moved here.
  const clashes=new Map<string,string>();
  const intersects=(start:number,minutes:number|null,exam:{start:number;end:number})=>
    minutes===null?start>=exam.start&&start<exam.end:start<exam.end&&start+minutes*60_000>exam.start;
  for(const slot of wallSlots)for(const exam of pinnedExams){
    if(!intersects(slot.next,slot.minutes,exam)||intersects(slot.old,slot.minutes,exam))continue;
    const pair=slot.id+':'+slot.date+':'+exam.id;
    if(!clashes.has(pair))clashes.set(pair,'“'+slot.title+'” on '+slot.date+' would newly overlap fixed exam “'+exam.title+'”. Review the conflicting plan before changing the time zone.');
  }
  if(clashes.size){
    safeLocal=false;
    warnings.push(...[...clashes.values()].slice(0,8));
    if(clashes.size>8)warnings.push((clashes.size-8)+' other new exam-time overlaps also need review.');
  }
  const zoneCounts=new Map<string,number>();
  for(const reminder of local.medication.reminders){
    if(!reminder.timeZone||!validLifeQuestTimezone(reminder.timeZone)){
      safeLocal=false;warnings.push('A medication schedule has not been pinned to its original timezone. Do not change the profile until it is verified.');
      continue;
    }
    zoneCounts.set(reminder.timeZone,(zoneCounts.get(reminder.timeZone)??0)+1);
  }
  if(rows.some(r=>r.effect==='needs-review'))warnings.push('At least one item needs an explicit date/time decision. Nothing should be shifted automatically.');
  return {oldZone,targetZone:newZone,oldNow:wallLabel(checked,oldZone),newNow:wallLabel(checked,newZone),
    oldDay:snapshot.oldDay,targetDay:snapshot.targetDay,rows,warnings:[...new Set(warnings)],
    medicationZones:[...zoneCounts].map(([zone,count])=>({zone,count})).sort((a,b)=>a.zone.localeCompare(b.zone)),
    settledCount:snapshot.settledCount,savedPrayerCount:snapshot.savedPrayerCount,
    cloudComplete:snapshot.complete,localComplete:local.ready,localApplyAllowed:safeLocal&&!rows.some(r=>r.effect==='needs-review')};
}
