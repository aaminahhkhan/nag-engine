import type {Detector,ReviewSlotTarget,TaskContext} from '../types';
import {profileDayKey} from '../../clock/profileDay';
import {uniqueWallTimeDate} from '../../notifications/studyReminders';
import {validLifeQuestTimezone} from '../../planner/onboarding';
import {RHYTHM_RULE,RHYTHM_WINDOW_MS} from './rhythmCheckInDetector';

export const PLAN_CHECKIN_RULE='C5_plan_checkin';
export const PLAN_CHECKIN_CLOCK='16:00';
const key=(day:string)=>'plan-checkin/'+day;
export const isCareCheckInRule=(rule:string)=>rule===RHYTHM_RULE||rule===PLAN_CHECKIN_RULE;
export function parsePlanCheckInSnapshot(raw:unknown,owner:string,day:string,zone:string):ReviewSlotTarget|null{
 if(!raw||typeof raw!=='object'||!owner||!validLifeQuestTimezone(zone))return null;
 const r=raw as Record<string,unknown>;
 if(r.owner_id!==owner||r.profile_day!==day||r.profile_timezone!==zone||!r.plan_target||typeof r.plan_target!=='object')return null;
 const t=r.plan_target as Record<string,unknown>;
 if(Object.keys(t).length!==3||t.kind!=='plan'||t.clock!==PLAN_CHECKIN_CLOCK||typeof t.at_ms!=='number'||!Number.isSafeInteger(t.at_ms))return null;
 const at=uniqueWallTimeDate(day,PLAN_CHECKIN_CLOCK,zone);
 return at&&at.getTime()===t.at_ms?{day,zone,clock:PLAN_CHECKIN_CLOCK,at:t.at_ms}:null;
}
export function planCheckInTargetRelevant(target:ReviewSlotTarget,tasks:readonly TaskContext[],now:Date,zone:string,morningTime?:string|null,eveningTime?:string|null):boolean{
 if(morningTime||(eveningTime&&eveningTime>='15:40'&&eveningTime<'17:00')||target.zone!==zone||target.day!==profileDayKey(now,zone)||
   !validLifeQuestTimezone(zone)||target.clock!==PLAN_CHECKIN_CLOCK||uniqueWallTimeDate(target.day,target.clock,zone)?.getTime()!==target.at||
   now.getTime()<target.at||now.getTime()>=target.at+RHYTHM_WINDOW_MS)return false;
 // Empty lists are allowed for actual habitual one-off planners. No
 // assumption about availability, activity outside the app, or mood.
 return !tasks.filter(t=>t.occurrence_date===target.day).some(t=>{
   if(t.status==='done')return true;
   if(t.status!=='pending')return false;
   if(t.scheduled_time&&!t.scheduled_at)return true;
   if(!t.scheduled_at)return false;
   const start=new Date(t.scheduled_at).getTime();
   if(!Number.isFinite(start))return true;
   if(start>now.getTime())return false;
   const mins=t.duration_min;
   return typeof mins!=='number'||!Number.isInteger(mins)||mins<1||start+mins*60000>now.getTime();
 });
}
export const planCheckInDetector:Detector=(events,state,now,_config,context)=>{
 const target=context?.plan_target;
 if(!target||!context?.task_snapshot_authoritative||!context.rhythm_protected_ready||!['home','agenda'].includes(context.current_screen??'')||
   (state.streak_current??0)<3||!planCheckInTargetRelevant(target,context.tasks??[],now,state.timezone??'UTC',state.morning_review_time,state.evening_review_time))return [];
 if(events.some(e=>['task_completed','task_uncompleted','task_created','task_deleted','task_edited','task_rescheduled','task_move_confirmed'].includes(e.type)&&
   profileDayKey(e.occurred_at,target.zone)===target.day&&new Date(e.occurred_at)<=now))return [];
 if((context.rule_history??[]).some(h=>(h.rule_id==='B6_morning_review'||isCareCheckInRule(h.rule_id))&&
   profileDayKey(h.fired_at,target.zone)===target.day&&h.fired_at<=now))return [];
 return [{id:key(target.day),detector:'plan_checkin',data:{plan_target:target,reminder_key:key(target.day)},occurred_at:new Date(target.at),confidence:1}];
};
