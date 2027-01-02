import {OVERDUE_RULE,OVERDUE_COOLDOWN_MS,overdueKey} from '../rules/detectors/taskOverdueDetector';
import {CALM_RETURN_RULE,parseCalmReturnSnapshot,CALM_RETURN_WINDOW_MS} from '../rules/detectors/calmReturnDetector';
import {profileDayKey} from '../clock/profileDay';
import type {Nag} from '../rules/types';
import {isTimedCompletionRule,completionRuleForMode,parseTimedCompletionSnapshot,TIMED_COMPLETION_WINDOW_MS,daytimeMark} from '../rules/detectors/timedCompletionDetector';
import {isLateCompletionRule,LATE_PATTERN_RULE,parseLateCompletionSnapshot,LATE_COMPLETION_WINDOW_MS,lateCompletionClock} from '../rules/detectors/lateCompletionDetector';
import {PLAN_CHECKIN_RULE,parsePlanCheckInSnapshot} from '../rules/detectors/planCheckInDetector';
import {RHYTHM_WINDOW_MS,parseRhythmCheckInSnapshot} from '../rules/detectors/rhythmCheckInDetector';

export const CLAIMED_PASSIVE_RULES=['B1_task_due_at_time','B1_task_due_unmarked','B3_evening_review','B6_morning_review','B5_repeated_move','H1_rhythm_checkin','C5_plan_checkin','D6_late_completion','D6_late_pattern','B4_task_marked_early','B6_task_marked_on_time','D5_quick_checkmarks','F4_back_and_calm','B2_tasks_piling_up'] as const;
export type ClaimedPassiveRule=typeof CLAIMED_PASSIVE_RULES[number];
export function requiresPassiveNagClaim(rule:string):rule is ClaimedPassiveRule {
 return (CLAIMED_PASSIVE_RULES as readonly string[]).includes(rule);
}
type ClaimTarget=
 |{kind:'calm_return';shutdown_id:string;ended_ms:number;task_id:string;occurrence_id:string;event_id:string;at_ms:number;prior_task_id:string;prior_occurrence_id:string;prior_event_id:string;prior_at_ms:number}
 |{kind:'overdue';task_id:string;occurrence_id:string;task_revision:string;occurrence_revision:string;start_ms:number;duration:number;important:boolean;count:number;bucket:number}
 |{kind:'task';task_id:string;occurrence_id:string;start_ms:number;deferred:boolean}
 |{kind:'move';task_id:string;occurrence_id:string;event_id:string;target_day:string;target_ms:number;event_ms:number}
 |{kind:'rhythm';clock:string;at_ms:number}
 |{kind:'plan';clock:string;at_ms:number}
 |{kind:'timed_completion';task_id:string;occurrence_id:string;event_id:string;at_ms:number;start_ms:number;duration:number;mode:'early'|'on_time'}
 |{kind:'instant_completion';task_id:string;occurrence_id:string;event_id:string;at_ms:number;created_ms:number;mode:'instant';prior_task_id:string;prior_occurrence_id:string;prior_event_id:string;prior_at_ms:number;prior_created_ms:number}
 |{kind:'late_completion';task_id:string;occurrence_id:string;event_id:string;at_ms:number;clock:string;pattern:boolean}
 |{kind:'morning';clock:string;at_ms:number}
 |{kind:'evening';clock:string;at_ms:number;total:number;pending:number};
export type PassiveNagClaim={owner_id:string;claim_id:string;day:string;zone:string;rule_id:ClaimedPassiveRule;reminder_key:string;target:ClaimTarget};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clock=/^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const validMillis=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0&&n<=8640000000000000;
const isUuid=(v:unknown):v is string=>typeof v==='string'&&uuid.test(v);

/** Build only the minimum canonical target identity. A claim cannot disclose X's
 * dialogue, local study/health information, task title or private-memory data. */
export function makePassiveNagClaim(nag:Nag,owner:string,id:string,now:Date,zone:string):PassiveNagClaim|null {
 if(!requiresPassiveNagClaim(nag.rule_id)||!isUuid(owner)||!isUuid(id)||typeof zone!=='string'||!zone||zone.length>128)return null;
 try{new Intl.DateTimeFormat('en',{timeZone:zone});}catch{return null;}
 const day=profileDayKey(now,zone),key=nag.reminder_key;
 if(!day||typeof key!=='string'||key.length>256)return null;
 let target:ClaimTarget;
 if(nag.rule_id==='B1_task_due_at_time'||nag.rule_id==='B1_task_due_unmarked'){
   let parts:unknown;
   try{parts=JSON.parse(key);}catch{return null;}
   if(!Array.isArray(parts)||parts.length!==3||!isUuid(parts[0])||!isUuid(parts[1])||!validMillis(parts[2])
      ||parts[0]!==nag.task_id||JSON.stringify(parts)!==key||profileDayKey(new Date(parts[2]),zone)!==day)return null;
   const held=nag.deferred_task_reminder;
   if(held&&(held.key!==key||held.day!==day||held.zone!==zone||
      held.phase!==(nag.rule_id==='B1_task_due_at_time'?'at_time':'unmarked_grace_passed')))return null;
   target={kind:'task',task_id:parts[0],occurrence_id:parts[1],start_ms:parts[2],deferred:!!held};
 }else if(nag.rule_id===OVERDUE_RULE){
   const r=nag.overdue_target;
   if(!r||r.day!==day||r.zone!==zone||r.bucket!==Math.floor(now.getTime()/OVERDUE_COOLDOWN_MS)||key!==overdueKey(r)||
      !isUuid(r.taskId)||!isUuid(r.occurrenceId)||!isUuid(r.taskRevision)||!isUuid(r.occurrenceRevision)||r.taskId!==nag.task_id||!validMillis(r.start)||profileDayKey(new Date(r.start),zone)!==day||
      !Number.isSafeInteger(r.duration)||r.duration<1||r.duration>1440||typeof r.important!=='boolean'||!Number.isSafeInteger(r.count)||r.count<1) return null;
   const late=now.getTime()-r.start-r.duration*60000;
   if(late<(r.count>1?30:r.important?60:90)*60000)return null;
   target={kind:'overdue',task_id:r.taskId,occurrence_id:r.occurrenceId,task_revision:r.taskRevision,occurrence_revision:r.occurrenceRevision,start_ms:r.start,duration:r.duration,important:r.important,count:r.count,bucket:r.bucket};
 }else if(nag.rule_id==='B5_repeated_move'){
   const move=nag.move_target,event=key.startsWith('move/')?key.slice(5):null;
   if(!move||!isUuid(move.taskId)||!isUuid(move.occurrenceId)||!isUuid(event)||move.taskId!==nag.task_id||
      !validMillis(move.scheduledAt)||!validMillis(move.at)||profileDayKey(new Date(move.scheduledAt),zone)!==move.day||
      now.getTime()<move.at||now.getTime()>=move.at+90_000)return null;
   target={kind:'move',task_id:move.taskId,occurrence_id:move.occurrenceId,event_id:event,target_day:move.day,target_ms:move.scheduledAt,event_ms:move.at};
 }else if(nag.rule_id===CALM_RETURN_RULE){
   const r=nag.calm_return_target;
   if(!r||r.day!==day||r.zone!==zone||key!=='calm-return/'+r.shutdownId||!daytimeMark(now,zone)||now.getTime()<r.at||now.getTime()>=r.at+CALM_RETURN_WINDOW_MS)return null;
   target={kind:'calm_return',shutdown_id:r.shutdownId,ended_ms:r.endedAt,task_id:r.taskId,occurrence_id:r.occurrenceId,event_id:r.eventId,at_ms:r.at,prior_task_id:r.priorTaskId,prior_occurrence_id:r.priorOccurrenceId,prior_event_id:r.priorEventId,prior_at_ms:r.priorAt};
   if(!parseCalmReturnSnapshot({owner_id:owner,profile_day:day,profile_timezone:zone,return_target:target},owner,day,zone))return null;
 }else if(isTimedCompletionRule(nag.rule_id)){
   const r=nag.timed_completion_target;
   if(!r||r.day!==day||r.zone!==zone||key!=='timed-completion/'+day||completionRuleForMode(r.mode)!==nag.rule_id||
      !daytimeMark(now,zone)||now.getTime()<r.at||now.getTime()>=r.at+TIMED_COMPLETION_WINDOW_MS)return null;
   target=r.mode==='instant'?{kind:'instant_completion',task_id:r.taskId,occurrence_id:r.occurrenceId,event_id:r.eventId,at_ms:r.at,created_ms:r.createdAt,mode:r.mode,prior_task_id:r.priorTaskId,prior_occurrence_id:r.priorOccurrenceId,prior_event_id:r.priorEventId,prior_at_ms:r.priorAt,prior_created_ms:r.priorCreatedAt}:{kind:'timed_completion',task_id:r.taskId,occurrence_id:r.occurrenceId,event_id:r.eventId,at_ms:r.at,start_ms:r.startsAt,duration:r.duration,mode:r.mode};
   if(!parseTimedCompletionSnapshot({owner_id:owner,profile_day:day,profile_timezone:zone,target},owner,day,zone))return null;
 }else if(isLateCompletionRule(nag.rule_id)){
   const r=nag.late_completion_target;
   if(!r||r.day!==day||r.zone!==zone||key!=='late-completion/'+day||r.pattern!==(nag.rule_id===LATE_PATTERN_RULE)||
      !lateCompletionClock(now,zone)||now.getTime()<r.at||now.getTime()>=r.at+LATE_COMPLETION_WINDOW_MS)return null;
   target={kind:'late_completion',task_id:r.taskId,occurrence_id:r.occurrenceId,event_id:r.eventId,at_ms:r.at,clock:r.clock,pattern:r.pattern};
   if(!parseLateCompletionSnapshot({owner_id:owner,profile_day:day,profile_timezone:zone,target},owner,day,zone))return null;
 }else if(nag.rule_id===PLAN_CHECKIN_RULE){
   const r=nag.plan_target;
   if(!r||r.day!==day||r.zone!==zone||key!=='plan-checkin/'+day||now.getTime()<r.at||now.getTime()>=r.at+RHYTHM_WINDOW_MS)return null;
   target={kind:'plan',clock:r.clock,at_ms:r.at};
   if(!parsePlanCheckInSnapshot({owner_id:owner,profile_day:day,profile_timezone:zone,plan_target:target},owner,day,zone))return null;
 }else if(nag.rule_id==='H1_rhythm_checkin'){
   const r=nag.rhythm_target;
   if(!r||r.day!==day||r.zone!==zone||key!=='rhythm-checkin/'+day||now.getTime()<r.at||now.getTime()>=r.at+RHYTHM_WINDOW_MS)return null;
   target={kind:'rhythm',clock:r.clock,at_ms:r.at};
   if(!parseRhythmCheckInSnapshot({owner_id:owner,profile_day:day,profile_timezone:zone,target},owner,day,zone))return null;
 }else{
   const evening=nag.rule_id==='B3_evening_review';
   const review=evening?nag.evening_target:nag.morning_target;
   if(!review||review.day!==day||review.zone!==zone||typeof review.clock!=='string'||!clock.test(review.clock)||!validMillis(review.at)||
      profileDayKey(new Date(review.at),zone)!==day||key!==(evening?'evening-review/':'morning-review/')+day)return null;
   if(evening){
     const counts=nag.evening_target!;
     if(!Number.isSafeInteger(counts.total)||!Number.isSafeInteger(counts.pending)||counts.total<2||counts.pending<1||
        counts.pending>counts.total||counts.pending*2<counts.total)return null;
     target={kind:'evening',clock:review.clock,at_ms:review.at,total:counts.total,pending:counts.pending};
   }else target={kind:'morning',clock:review.clock,at_ms:review.at};
 }
 return {owner_id:owner,claim_id:id,day,zone,rule_id:nag.rule_id,reminder_key:key,target};
}
export type PassiveClaimOutcome='claimed'|'already_claimed'|'daily_cap'|'ineligible';
/** Only an exact affirmative receipt permits presentation. A duplicate, lost,
 * wrong-account or mismatched response must never be treated as permission. */
export function parsePassiveNagClaimReceipt(value:unknown,request:PassiveNagClaim):PassiveClaimOutcome|null {
 if(!value||typeof value!=='object')return null;
 const r=value as Record<string,unknown>;
 if(r.owner_id!==request.owner_id||r.claim_id!==request.claim_id||r.day!==request.day||r.zone!==request.zone||
    r.rule_id!==request.rule_id||r.reminder_key!==request.reminder_key||!r.target||typeof r.target!=='object')return null;
 const target=r.target as Record<string,unknown>,expected=Object.entries(request.target);
 if(Object.keys(target).length!==expected.length||!expected.every(([k,v])=>target[k]===v))return null;
 return r.outcome==='claimed'||r.outcome==='already_claimed'||r.outcome==='daily_cap'||r.outcome==='ineligible'?r.outcome:null;
}
