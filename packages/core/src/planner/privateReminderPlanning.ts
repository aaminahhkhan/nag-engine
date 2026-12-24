import {profileDayKey} from '../clock/profileDay';
import {uniqueWallTimeDate} from '../notifications/studyReminders';
import {validLifeQuestTimezone} from './onboarding';
import {validProjectDate} from './projects';
import {medicationReminderStatus,medicationZone,type MedicationStore} from './medication';
import type {NamedStudyBlock} from './taskMove';

const MINUTE=60000;
const DAY=86400000;
const shift=(day:string,offset:number)=>new Date(Date.parse(day+'T00:00:00Z')+offset*DAY).toISOString().slice(0,10);
export const PRIVATE_REMINDER_TITLE='Private reminder';
export const privateReminderBlock=(block:NamedStudyBlock)=>block.domain==='medication';

/** Local, redacted coverage of user-entered reminder minutes. A minute is the
 * planner's scheduling resolution, NOT a duration for taking medication.
 * No names, dose, instructions, adherence, or reminder IDs leave this helper.
 * Simultaneous reminders occupy one calendar minute. The OS alarm queue is
 * intentionally NOT used: its 50-item cap and outcome filtering are different.
 */
export function privateReminderPlanning(store:MedicationStore,today:string,profileZone:string):{points:NamedStudyBlock[];needsReview:boolean}{
 if(!validProjectDate(today)||!validLifeQuestTimezone(profileZone))return {points:[],needsReview:true};
 const last=shift(today,6);
 const result=new Map<string,NamedStudyBlock>();
 const exact=new Map<string,Date|null>();
 const firstPossible=shift(today,-1),lastPossible=shift(last,1);
 let needsReview=false;
 for(const reminder of store.reminders){
  if(!reminder.active)continue;
  const zone=medicationZone(reminder,profileZone);
  if(!validLifeQuestTimezone(zone)){needsReview=true;continue;}
  // Two extra dates at either end allow even UTC-12 / UTC+14 combinations.
  for(let n=-2;n<=8;n++){
   const date=shift(today,n);
   if(medicationReminderStatus(reminder,date)!=='active')continue;
   for(const time of reminder.times){
    const key=JSON.stringify([date,time,zone]);
    if(!exact.has(key))exact.set(key,uniqueWallTimeDate(date,time,zone));
    const at=exact.get(key);
    if(!at){
     // Never choose between duplicated/skipped clocks, even if a notification
     // was previously recorded. Only flag dates that could fall in this horizon.
     const noon=uniqueWallTimeDate(date,'12:00',zone);
     const approximate=noon?profileDayKey(noon,profileZone):null;
     if((approximate??date)>=firstPossible&&(approximate??date)<=lastPossible)needsReview=true;
     continue;
    }
    const day=profileDayKey(at,profileZone);
    if(!day){needsReview=true;continue;}
    if(day<today||day>last)continue;
    const iso=at.toISOString();
    result.set(iso,{id:'private-reminder:'+iso,title:PRIVATE_REMINDER_TITLE,domain:'medication',
      starts_at:iso,ends_at:new Date(at.getTime()+MINUTE).toISOString()});
   }
  }
 }
 return {points:[...result.values()].sort((a,b)=>a.starts_at.localeCompare(b.starts_at)),needsReview};
}

export function upcomingPrivateReminderBlocks(points:readonly NamedStudyBlock[],now:Date):NamedStudyBlock[]{
 return points.filter(point=>Date.parse(point.ends_at)>now.getTime());
}

/** Refuse a reviewed move locally, without transmitting health timing to
 * the server. Missing/ambiguous start or duration is never guessed. */
export function overlapsPrivateReminder(points:readonly NamedStudyBlock[],day:string,time:string,zone:string,minutes:number|null|undefined):boolean{
 const at=uniqueWallTimeDate(day,time,zone);
 if(!at||!Number.isInteger(minutes)||minutes!<=0)return false; // existing move validation handles invalid inputs
 const start=at.getTime(),end=start+minutes!*MINUTE;
 return points.some(point=>Date.parse(point.starts_at)<end&&Date.parse(point.ends_at)>start);
}
