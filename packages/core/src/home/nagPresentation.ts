import {quietPauseAllowsRule} from '../planner/inAppQuietPause';
import {DEFAULT_RULES_CONFIG} from '../rules/config';
import {isQuietHours} from '../rules/engine';
import type {Nag,PrayerContext,TaskContext,UserState} from '../rules/types';
import {OVERDUE_RULE,overdueTargetRelevant} from '../rules/detectors/taskOverdueDetector';
import {taskReminderKey,deferredReminderRelevant} from '../rules/detectors/taskDueDetector';
import {eveningReviewStillRelevant} from '../rules/detectors/eveningReviewDetector';
import {morningReviewStillRelevant} from '../rules/detectors/morningReviewDetector';
import {CALM_RETURN_RULE,calmReturnRelevant} from '../rules/detectors/calmReturnDetector';
import {isTimedCompletionRule,timedCompletionRelevant} from '../rules/detectors/timedCompletionDetector';
import {isLateCompletionRule,lateCompletionTargetRelevant} from '../rules/detectors/lateCompletionDetector';
import {planCheckInTargetRelevant,PLAN_CHECKIN_RULE} from '../rules/detectors/planCheckInDetector';
import {rhythmTargetStillRelevant,RHYTHM_RULE} from '../rules/detectors/rhythmCheckInDetector';
import {moveNagTargetRelevant} from '../rules/detectors/taskMoveDetector';
import {getTaskReminderTimes} from '../notifications/taskTiming';
import {profileDayKey} from '../clock/profileDay';
import {prayerVisibleOnDay} from '../prayers/prayerSchedule';

/** Shared start/continuation gate: no firing into a hidden modal, a background
 * app, a disabled/off-hours profile, or a protected screen. Direct pokes may
 * still get a quiet-hours response; an unsolicited timed nag cannot. */
export function canShowInAppNag(input:{state:UserState;screen:string;now:Date;foreground:boolean;suspended:boolean;cooldown:boolean;inAppPaused?:boolean;nag?:Nag}):boolean{
 const {state,screen,now,foreground,suspended,cooldown,inAppPaused,nag}=input;
 if(!foreground||suspended||cooldown||state.nags_enabled===false||DEFAULT_RULES_CONFIG.silenced_screens.includes(screen.toLowerCase()))return false;
 if(inAppPaused&&!quietPauseAllowsRule(nag?.rule_id))return false;
 return !isQuietHours(now,state.quiet_hours,state.timezone)||!!nag?.rule_id.startsWith('A1_poke_');
}

/** Check the exact canonical occurrence/schedule before displaying an
 * additional beat or keeping a reminder on-screen after a data refresh. */
export function nagTargetStillRelevant(nag:Nag,tasks:TaskContext[],prayers:PrayerContext[],now:Date,timezone='UTC',eveningTime?:string|null,morningTime?:string|null):boolean{
 if(nag.rule_id===OVERDUE_RULE)return !!nag.overdue_target&&overdueTargetRelevant(nag.overdue_target,tasks,now,timezone);
 if(nag.rule_id===CALM_RETURN_RULE)return !!nag.calm_return_target&&calmReturnRelevant(nag.calm_return_target,tasks,now,timezone);
 if(isTimedCompletionRule(nag.rule_id))return !!nag.timed_completion_target&&timedCompletionRelevant(nag.timed_completion_target,tasks,now,timezone);
 if(isLateCompletionRule(nag.rule_id))return !!nag.late_completion_target&&lateCompletionTargetRelevant(nag.late_completion_target,tasks,now,timezone);
 if(nag.rule_id===PLAN_CHECKIN_RULE)return !!nag.plan_target&&planCheckInTargetRelevant(nag.plan_target,tasks,now,timezone,morningTime,eveningTime);
 if(nag.rule_id===RHYTHM_RULE)return !!nag.rhythm_target&&rhythmTargetStillRelevant(nag.rhythm_target,tasks,now,timezone,morningTime);
 if(nag.rule_id==='B6_morning_review')return !!nag.morning_target&&morningReviewStillRelevant(nag.morning_target,now,timezone,morningTime);
 if(nag.rule_id==='B3_evening_review')return !!nag.evening_target&&eveningReviewStillRelevant(nag.evening_target,tasks,now,timezone,eveningTime);
 if(nag.rule_id==='B5_repeated_move')return !!nag.move_target&&tasks.some(t=>moveNagTargetRelevant(nag.move_target!,t,now));
 if(nag.rule_id==='B1_task_due_at_time'||nag.rule_id==='B1_task_due_unmarked'){
   if(!nag.reminder_key)return false;
   if(nag.deferred_task_reminder)return tasks.some(task=>deferredReminderRelevant(nag.deferred_task_reminder!,task,now,timezone));
   return tasks.some(task=>{
     if(task.status!=='pending'||!task.scheduled_at)return false;
     if(task.occurrence_date&&task.occurrence_date!==profileDayKey(now,timezone))return false;
     const timing=getTaskReminderTimes(task.scheduled_at,task.duration_min);
     if(!timing||taskReminderKey(task,timing.startsAt)!==nag.reminder_key)return false;
     const start=nag.rule_id==='B1_task_due_at_time'?timing.startsAt:timing.checkInAt;
     return start!==null&&now.getTime()>=start&&now.getTime()<start+timing.windowMs;
   });
 }
 if(nag.rule_id==='E3_prayer_window_passed'){
   return !!nag.prayer&&prayers.some(p=>p.prayer===nag.prayer&&p.occurrence_date===nag.prayer_date&&
     prayerVisibleOnDay(p,profileDayKey(now,timezone)??'',timezone)&&p.status==='pending'&&now.getTime()-new Date(p.window_end).getTime()>=15*60000);
 }
 return true;
}
