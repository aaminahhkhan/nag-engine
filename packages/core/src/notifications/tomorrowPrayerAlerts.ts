import {profileDayKey} from '../clock/profileDay';
import {validLifeQuestTimezone} from '../planner/onboarding';
import {laterPrayerChoice,laterCalculatedPrayerWindows,prayerLocationSignature,type LaterPrayerLocation} from '../planner/laterPrayerPlan';
import {PRAYER_ORDER,type PrayerName} from '../prayers/prayerSchedule';
import {computePrayerPlanForDate,type PrayerReminderWindow} from './prayerReminders';
import {validProjectDate} from '../planner/projects';

export type TomorrowPrayerContext={owner:string;today:string;zone:string;location:LaterPrayerLocation;quietStart?:string|null;quietEnd?:string|null};
export type TomorrowPrayerReceipt={version:1;owner:string;reviewedOn:string;day:string;zone:string;locationSignature:string;source:'saved'|'calculated';rows:PrayerReminderWindow[]};
export const tomorrowPrayerDay=(day:string)=>validProjectDate(day)?new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10):null;
const iso=(s:unknown):s is string=>typeof s==='string'&&/T/.test(s)&&/(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s));

/** Exact canonical tomorrow data, not a fallback for a partial day. */
export function reviewedTomorrowSaved(raw:unknown,ctx:TomorrowPrayerContext,now:Date):{state:'absent'|'incomplete'|'saved';rows:PrayerReminderWindow[]}{
 const day=tomorrowPrayerDay(ctx.today);
 if(!day||!Array.isArray(raw)||!validLifeQuestTimezone(ctx.zone)||profileDayKey(now,ctx.zone)!==ctx.today)return {state:'incomplete',rows:[]};
 if(raw.length===0)return {state:'absent',rows:[]};
 const rows:PrayerReminderWindow[]=[];
 for(const value of raw){
  if(!value||typeof value!=='object')return {state:'incomplete',rows:[]};
  const r=value as Record<string,unknown>;
  if(r.user_id!==ctx.owner||r.occurrence_date!==day||typeof r.id!=='string'||!iso(r.window_start)||!iso(r.window_end)||!PRAYER_ORDER.includes(r.prayer as PrayerName)||!['pending','done','skipped'].includes(String(r.status)))return {state:'incomplete',rows:[]};
  rows.push({id:r.id,prayer:r.prayer as PrayerName,occurrence_date:day,window_start:r.window_start,window_end:r.window_end,status:r.status as PrayerReminderWindow['status']});
 }
 const sorted=PRAYER_ORDER.map(p=>rows.find(r=>r.prayer===p)!);
 if(computePrayerPlanForDate(rows,ctx.owner,now,{enabled:true,verified:true,day,zone:ctx.zone},1).state!=='ready')return {state:'incomplete',rows:[]};
 return {state:'saved',rows:sorted};
}
export function makeTomorrowPrayerReceipt(ctx:TomorrowPrayerContext,source:'saved'|'calculated',rows:PrayerReminderWindow[],now:Date):TomorrowPrayerReceipt|null{
 const day=tomorrowPrayerDay(ctx.today);
 if(!day||!laterPrayerChoice(ctx.location,day)||!validLifeQuestTimezone(ctx.zone)||profileDayKey(now,ctx.zone)!==ctx.today||
   rows.some(r=>!iso(r.window_start)||!iso(r.window_end)||r.occurrence_date!==day||source==='calculated'&&(r.id!=='reviewed-'+r.prayer||r.status!=='pending')))return null;
 if(computePrayerPlanForDate(rows,ctx.owner,now,{enabled:true,verified:true,day,zone:ctx.zone},1).state!=='ready')return null;
 return {version:1,owner:ctx.owner,reviewedOn:ctx.today,day,zone:ctx.zone,locationSignature:prayerLocationSignature(ctx.location),source,rows:PRAYER_ORDER.map(p=>{
  const r=rows.find(x=>x.prayer===p)!;return {id:r.id,prayer:r.prayer,occurrence_date:r.occurrence_date,window_start:r.window_start,window_end:r.window_end,status:r.status};
 })};
}
export function calculatedTomorrowPrayerReceipt(raw:unknown,ctx:TomorrowPrayerContext,now:Date){
 const day=tomorrowPrayerDay(ctx.today),choice=day?laterPrayerChoice(ctx.location,day):null;
 if(!day||!choice)return null;
 const rows=laterCalculatedPrayerWindows(raw,choice,day,ctx.zone);
 if(!rows)return null;
 return makeTomorrowPrayerReceipt(ctx,'calculated',rows.map(r=>({id:'reviewed-'+r.prayer,prayer:r.prayer,occurrence_date:r.date,window_start:r.startsAt,window_end:r.endsAt,status:'pending'})),now);
}
/** Stored review is only valid for the exact date, owner, clock and location
 * reviewed while it was still the preceding day. No recurring alarm. */
export function readTomorrowPrayerReceipt(value:unknown,ctx:TomorrowPrayerContext,now:Date):TomorrowPrayerReceipt|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const r=value as Record<string,unknown>;
 if(r.version!==1||r.owner!==ctx.owner||r.reviewedOn!==ctx.today||r.day!==tomorrowPrayerDay(ctx.today)||r.zone!==ctx.zone||r.locationSignature!==prayerLocationSignature(ctx.location)||
   (r.source!=='saved'&&r.source!=='calculated')||!Array.isArray(r.rows)||r.rows.some(x=>!x||typeof x!=='object'))return null;
 return makeTomorrowPrayerReceipt(ctx,r.source,r.rows as PrayerReminderWindow[],now);
}
export function reviewedTomorrowPrayerPlan(receipt:TomorrowPrayerReceipt|null,ctx:TomorrowPrayerContext,now:Date){
 const valid=readTomorrowPrayerReceipt(receipt,ctx,now),day=tomorrowPrayerDay(ctx.today)??'';
 return computePrayerPlanForDate(valid?.rows??[],ctx.owner,now,{enabled:!!valid,verified:!!valid,day,zone:ctx.zone,quietStart:ctx.quietStart,quietEnd:ctx.quietEnd},1);
}
