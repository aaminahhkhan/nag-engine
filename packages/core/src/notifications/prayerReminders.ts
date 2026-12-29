import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from '../planner/onboarding';
import {PRAYER_ORDER,type PrayerOccurrenceItem,type PrayerName} from '../prayers/prayerSchedule';
import {validReminderTime} from './studyReminders';

export type PrayerReminderWindow=Pick<PrayerOccurrenceItem,'id'|'prayer'|'occurrence_date'|'window_start'|'window_end'|'status'>;
export type PrayerReminderTarget={owner:string;occurrenceId:string;day:string;zone:string;prayer:PrayerName;atMs:number};
export type PrayerReminderItem={id:string;at:Date;target:PrayerReminderTarget};
export const prayerReminderIdentifier=(t:PrayerReminderTarget)=>'lq-prayer:'+JSON.stringify([t.owner,t.occurrenceId,t.day,t.zone,t.prayer,t.atMs]);
const mins=(clock:string)=>Number(clock.slice(0,2))*60+Number(clock.slice(3,5));
const clock=(ms:number,zone:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms));
const validId=(s:unknown):s is string=>typeof s==='string'&&/^[A-Za-z0-9-]{1,100}$/.test(s);
export function parsePrayerReminderTarget(raw:unknown):PrayerReminderTarget|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
 const r=raw as Record<string,unknown>;
 if(r.kind!=='prayer-reminder'||!validId(r.owner)||!validId(r.occurrenceId)||typeof r.day!=='string'||typeof r.zone!=='string'||!validLifeQuestTimezone(r.zone)||
  !PRAYER_ORDER.includes(r.prayer as PrayerName)||typeof r.atMs!=='number'||!Number.isSafeInteger(r.atMs)||!Number.isFinite(new Date(r.atMs).getTime())||
  profileDayKey(new Date(r.atMs),r.zone)!==r.day)return null;
 return {owner:r.owner,occurrenceId:r.occurrenceId,day:r.day,zone:r.zone,prayer:r.prayer as PrayerName,atMs:r.atMs};
}

/** Today only, sourced exclusively from the server-verified complete canonical
 * prayer day. No approximation, historical catch-up or future-day repeat. */
export function computePrayerReminderPlan(rows:readonly PrayerReminderWindow[],owner:string,now:Date,settings:{
 enabled:boolean;verified:boolean;day:string;zone:string;quietStart?:string|null;quietEnd?:string|null
}){
 return computePrayerPlanForDate(rows,owner,now,settings,0);
}

/** The caller must supply an independently reviewed, exact next-day plan. */
export function computePrayerPlanForDate(rows:readonly PrayerReminderWindow[],owner:string,now:Date,settings:{enabled:boolean;verified:boolean;day:string;zone:string;quietStart?:string|null;quietEnd?:string|null},offset:0|1){
 const items:PrayerReminderItem[]=[];let quietCount=0;
 const result=(state:'off'|'unverified'|'ready')=>({state,items,quietCount});
 if(!settings.enabled)return result('off');
 const {zone,day,quietStart,quietEnd}=settings;
 const profileToday=validLifeQuestTimezone(zone)?profileDayKey(now,zone):null;
 const expected=profileToday?new Date(Date.parse(profileToday+'T00:00:00Z')+offset*86400000).toISOString().slice(0,10):null;
 if(!settings.verified||!validId(owner)||!profileToday||expected!==day||
   (!!quietStart!==!!quietEnd)||(quietStart&&!validReminderTime(quietStart))||(quietEnd&&!validReminderTime(quietEnd)))return result('unverified');
 const today=rows.filter(r=>r.occurrence_date===day);
 if(today.length!==5||new Set(today.map(r=>r.id)).size!==5||PRAYER_ORDER.some(p=>today.filter(r=>r.prayer===p).length!==1))return result('unverified');
 const sorted=PRAYER_ORDER.map(p=>today.find(r=>r.prayer===p)!);
 let priorStart=-Infinity,priorEnd=-Infinity;
 for(const row of sorted){
  const start=Date.parse(row.window_start),end=Date.parse(row.window_end);
  if(!validId(row.id)||!Number.isFinite(start)||!Number.isFinite(end)||start>=end||end-start>86400000||
   profileDayKey(new Date(start),zone)!==day||start<=priorStart||start<priorEnd||!['pending','done','skipped'].includes(row.status))return result('unverified');
  priorStart=start;priorEnd=end;
 }
 for(const row of sorted){
  const at=new Date(row.window_start);
  if(row.status!=='pending'||at<=now)continue;
  if(quietStart&&quietEnd){
   const a=mins(quietStart),b=mins(quietEnd),m=mins(clock(+at,zone));
   if(a<=b?m>=a&&m<b:m>=a||m<b){quietCount++;continue;}
  }
  const target={owner,occurrenceId:row.id,day,zone,prayer:row.prayer,atMs:+at};
  items.push({id:prayerReminderIdentifier(target),at,target});
 }
 return result('ready');
}
