import type {Detector,ReviewSlotTarget,TaskContext} from '../types';
import {profileDayKey} from '../../clock/profileDay';
import {uniqueWallTimeDate} from '../../notifications/studyReminders';
import {validLifeQuestTimezone} from '../../planner/onboarding';
import {protectedTimeBlocks,unresolvedProtectedTimes,type ProtectedTime} from '../../planner/protectedTime';

export const RHYTHM_RULE='H1_rhythm_checkin';
export const RHYTHM_WINDOW_MS=60*60_000;
const key=(day:string)=>'rhythm-checkin/'+day;

/** The server owns the five settled dates and first completion time calculation.
 * Only the exact account/calendar aggregate (not raw history) enters the UI. */
export function parseRhythmCheckInSnapshot(raw:unknown,owner:string,day:string,zone:string):ReviewSlotTarget|null{
 if(!raw||typeof raw!=='object'||!owner||!validLifeQuestTimezone(zone))return null;
 const r=raw as Record<string,unknown>;
 if(r.owner_id!==owner||r.profile_day!==day||r.profile_timezone!==zone||!r.target||typeof r.target!=='object')return null;
 const t=r.target as Record<string,unknown>;
 if(Object.keys(t).length!==3||t.kind!=='rhythm'||typeof t.clock!=='string'||!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t.clock)||t.clock<'07:00'||t.clock>'20:00'||
    typeof t.at_ms!=='number'||!Number.isSafeInteger(t.at_ms)||t.at_ms<=0)return null;
 const at=uniqueWallTimeDate(day,t.clock,zone);
 if(!at||at.getTime()!==t.at_ms)return null;
 return {day,zone,clock:t.clock,at:t.at_ms};
}
/** Don't turn the inferred check-in rhythm into a claim of availability.
 * If the calendar or a protected window is uncertain, X stays quiet. */
export function rhythmProtectionAllows(rows:readonly ProtectedTime[],ready:boolean,now:Date,zone:string):boolean{
 if(!ready||!validLifeQuestTimezone(zone))return false;
 const day=profileDayKey(now,zone);
 if(!day||unresolvedProtectedTimes(rows,day,zone).length)return false;
 return !protectedTimeBlocks(rows,now,zone).some(b=>Date.parse(b.starts_at)<=now.getTime()&&Date.parse(b.ends_at)>now.getTime());
}
export function rhythmTargetStillRelevant(target:ReviewSlotTarget,tasks:readonly TaskContext[],now:Date,zone:string,morningTime?:string|null):boolean{
 if(morningTime||target.zone!==zone||target.day!==profileDayKey(now,zone)||!validLifeQuestTimezone(zone)||
     uniqueWallTimeDate(target.day,target.clock,zone)?.getTime()!==target.at||
     now.getTime()<target.at||now.getTime()>=target.at+RHYTHM_WINDOW_MS)return false;
 const today=tasks.filter(t=>t.occurrence_date===target.day);
 if(today.some(t=>t.status==='done')||!today.some(t=>t.status==='pending'))return false;
 return !today.some(t=>{
   if(t.status!=='pending')return false;
   if(t.scheduled_time&&!t.scheduled_at)return true;
   if(!t.scheduled_at)return false;
   const start=new Date(t.scheduled_at).getTime();
   if(!Number.isFinite(start))return true;
   if(start>now.getTime())return false;
   const duration=t.duration_min;
   return typeof duration!=='number'||!Number.isInteger(duration)||duration<1||start+duration*60_000>now.getTime();
 });
}
/** H1: a gentle optional check-in, never an accusation or penalty.
 * Five-day pattern is confirmed server-side; no inferred sleep/activity. */
export const rhythmCheckInDetector:Detector=(events,state,now,_config,context)=>{
 const target=context?.rhythm_target;
 if(!target||!context?.task_snapshot_authoritative||!context.rhythm_protected_ready||!['home','agenda'].includes(context.current_screen??'')||
    (state.streak_current??0)<5||!rhythmTargetStillRelevant(target,context.tasks??[],now,state.timezone??'UTC',state.morning_review_time))return [];
 if(events.some(e=>['task_completed','task_uncompleted','task_created'].includes(e.type)&&profileDayKey(e.occurred_at,target.zone)===target.day&&new Date(e.occurred_at)<=now))return [];
 if((context.rule_history??[]).some(h=>(h.rule_id==='B6_morning_review'||h.rule_id==='C5_plan_checkin')&&profileDayKey(h.fired_at,target.zone)===target.day&&h.fired_at<=now))return [];
 return [{id:key(target.day),detector:'rhythm_checkin',data:{rhythm_target:target,reminder_key:key(target.day)},occurred_at:new Date(target.at),confidence:1}];
};
