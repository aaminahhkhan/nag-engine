import {normalizeRoutineDays} from '../planner/routineDays';
import {validProjectDate} from '../planner/projects';
import {PRAYER_ORDER,PRAYER_LABELS,type PrayerName} from '../prayers/prayerSchedule';
import {validatePromiseInput,type PromiseCheckType} from './promiseValidation';
export type ReviewedPromiseType=Extract<PromiseCheckType,'task_linked'|'prayer_linked'|'vow'|'proof'|'streak'>;
export type SelectedPromiseTask={task_id:string;task_title:string;task_kind:'routine'|'one_off'};
export type WeeklyPromiseRule={task_goal:'weekly';task_id:string;task_title:string;task_kind:'routine';week_days:number[];min_tasks:number;start_day:string;week_zone:string};
export type WeeklyPromiseInput={days:readonly number[];start:'today'|'next_week'};
export type TaskPromiseRule={task_goal:'all'}|{task_goal:'count';min_tasks:number}|({task_goal:'selected'} & SelectedPromiseTask)|({task_goal:'deadline';deadline_clock:string;deadline_zone:string} & SelectedPromiseTask)|WeeklyPromiseRule;
export type PrayerPromiseRule={prayer_goal:'selected';prayer:PrayerName;timing:'marked'|'in_window'};
export const STREAK_PROMISE_TARGETS=[3,7,14,30] as const;
export type StreakPromiseRule={streak_goal:'consecutive_good_days';target_days:typeof STREAK_PROMISE_TARGETS[number];start_day:string;streak_zone:string};
export type PhotoNotePromiseRule={proof_goal:'photo_note'};
export type ReviewedPromiseRequest={owner:string;zone:string;day:string;requestId:string;text:string;checkType:ReviewedPromiseType;params:TaskPromiseRule|PrayerPromiseRule|PhotoNotePromiseRule|StreakPromiseRule|Record<string,never>};
const validDeadlineClock=(clock:string)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function prepareReviewedPromise(owner:string,zone:string,day:string,requestId:string,text:string,checkType:ReviewedPromiseType,goal:'all'|'count'|'selected'|'deadline'|'weekly',count:string,selected?:SelectedPromiseTask,prayerRule?:PrayerPromiseRule,deadlineClock?:string,weekly?:WeeklyPromiseInput,streakTarget?:number):{request:ReviewedPromiseRequest}|{error:string}{
 const result=validatePromiseInput(text);
 if(!result.valid)return {error:result.error??'Write a promise to review.'};
 if(!uuid.test(owner)||!uuid.test(requestId)||!validProjectDate(day)||!zone||zone.length>100)return {error:'The saved profile calendar is not ready.'};
 if(!['task_linked','prayer_linked','vow','proof','streak'].includes(checkType))return {error:'Choose a supported check.'};
 let params:ReviewedPromiseRequest['params']={};
 if(checkType==='task_linked'){
  if(goal==='count'){
   if(!/^[1-9]\d?$/.test(count)||Number(count)>25)return {error:'Choose a whole task count from 1 to 25.'};
   params={task_goal:'count',min_tasks:Number(count)};
  }else if(goal==='selected'||goal==='deadline'||goal==='weekly'){
   if(!selected||!uuid.test(selected.task_id)||!selected.task_title.trim()||selected.task_title.length>200||!['routine','one_off'].includes(selected.task_kind))return {error:'Choose a saved task to check.'};
   if(goal==='weekly'){
    if(selected.task_kind!=='routine'||!weekly)return {error:'Choose an active routine with saved repeat days.'};
    const days=normalizeRoutineDays(weekly.days),start=weeklyStartDay(day,weekly.start);
    if(!days||!start)return {error:'Choose an active routine with saved repeat days.'};
    const available=weeklyEligibleDays(days,start);
    if(!/^[1-7]$/.test(count)||Number(count)>available)return {error:available?'Choose 1 to '+available+' occurrences for the first week.':'No saved repeat days remain this week. Choose next Monday.'};
    params={task_goal:'weekly',task_id:selected.task_id,task_title:selected.task_title,task_kind:'routine',week_days:days,min_tasks:Number(count),start_day:start,week_zone:zone};
   }else if(goal==='deadline'){if(!deadlineClock||!validDeadlineClock(deadlineClock))return {error:'Enter a 24-hour deadline, for example 18:30.'};
    params={task_goal:'deadline',task_id:selected.task_id,task_title:selected.task_title,task_kind:selected.task_kind,deadline_clock:deadlineClock,deadline_zone:zone};
   }else params={task_goal:'selected',task_id:selected.task_id,task_title:selected.task_title,task_kind:selected.task_kind};
  }else params={task_goal:'all'};
 }else if(checkType==='prayer_linked'&&prayerRule){
  const parsed=selectedPrayerPromiseRule(prayerRule);if(!parsed)return {error:'Choose a prayer and its check.'};params=parsed;
 }else if(checkType==='proof')params={proof_goal:'photo_note'};
 else if(checkType==='streak'){
  if(!STREAK_PROMISE_TARGETS.includes(streakTarget as StreakPromiseRule['target_days']))return {error:'Choose a streak goal of 3, 7, 14 or 30 good days.'};
  const start=new Date(day+'T00:00:00Z');start.setUTCDate(start.getUTCDate()+1);
  params={streak_goal:'consecutive_good_days',target_days:streakTarget as StreakPromiseRule['target_days'],start_day:start.toISOString().slice(0,10),streak_zone:zone};
 }
 return {request:{owner,zone,day,requestId,text:text.trim(),checkType,params}};
}
export function weeklyStartDay(day:string,start:'today'|'next_week'):string|null{
 if(!validProjectDate(day)||!['today','next_week'].includes(start))return null;
 if(start==='today')return day;
 const date=new Date(day+'T00:00:00Z');date.setUTCDate(date.getUTCDate()+8-(date.getUTCDay()||7));return date.toISOString().slice(0,10);
}
export function weeklyEligibleDays(days:readonly number[],startDay:string):number{
 if(!validProjectDate(startDay))return 0;
 const weekday=new Date(startDay+'T00:00:00Z').getUTCDay()||7;
 return days.filter(d=>d>=weekday).length;
}
export function taskPromiseRule(params:unknown):TaskPromiseRule{
 if(params&&typeof params==='object'){
  const p=params as Record<string,unknown>;
  const weekDays=normalizeRoutineDays(p.week_days);
  if(p.task_goal==='weekly'&&typeof p.task_id==='string'&&uuid.test(p.task_id)&&typeof p.task_title==='string'&&p.task_title.trim()&&p.task_title.length<=200&&p.task_kind==='routine'&&weekDays&&JSON.stringify(weekDays)===JSON.stringify(p.week_days)&&typeof p.min_tasks==='number'&&Number.isInteger(p.min_tasks)&&p.min_tasks>=1&&typeof p.start_day==='string'&&validProjectDate(p.start_day)&&p.min_tasks<=weeklyEligibleDays(weekDays,p.start_day)&&typeof p.week_zone==='string'&&!!p.week_zone&&p.week_zone.length<=100)
   return {task_goal:'weekly',task_id:p.task_id,task_title:p.task_title,task_kind:'routine',week_days:weekDays,min_tasks:p.min_tasks,start_day:p.start_day,week_zone:p.week_zone};
  if(p.task_goal==='deadline'&&typeof p.task_id==='string'&&uuid.test(p.task_id)&&typeof p.task_title==='string'&&p.task_title.trim()&&p.task_title.length<=200&&(p.task_kind==='routine'||p.task_kind==='one_off')&&typeof p.deadline_clock==='string'&&validDeadlineClock(p.deadline_clock)&&typeof p.deadline_zone==='string'&&!!p.deadline_zone&&p.deadline_zone.length<=100)
   return {task_goal:'deadline',task_id:p.task_id,task_title:p.task_title,task_kind:p.task_kind,deadline_clock:p.deadline_clock,deadline_zone:p.deadline_zone};
  if(p.task_goal==='selected'&&typeof p.task_id==='string'&&uuid.test(p.task_id)&&typeof p.task_title==='string'&&p.task_title.trim()&&p.task_title.length<=200&&(p.task_kind==='routine'||p.task_kind==='one_off'))
   return {task_goal:'selected',task_id:p.task_id,task_title:p.task_title,task_kind:p.task_kind};
  if(p.task_goal==='count'&&typeof p.min_tasks==='number'&&Number.isSafeInteger(p.min_tasks)&&p.min_tasks>=1&&p.min_tasks<=25)
   return {task_goal:'count',min_tasks:p.min_tasks};
 }
 return {task_goal:'all'};
}
export function selectedPrayerPromiseRule(params:unknown):PrayerPromiseRule|null{
 if(!params||typeof params!=='object')return null;
 const p=params as Record<string,unknown>;
 if(p.prayer_goal!=='selected'||!PRAYER_ORDER.includes(p.prayer as PrayerName)||(p.timing!=='marked'&&p.timing!=='in_window')||Object.keys(p).length!==3)return null;
 return {prayer_goal:'selected',prayer:p.prayer as PrayerName,timing:p.timing};
}
export function streakPromiseRule(params:unknown):StreakPromiseRule|null{
 if(!params||typeof params!=='object')return null;
 const p=params as Record<string,unknown>;
 if(p.streak_goal!=='consecutive_good_days'||!STREAK_PROMISE_TARGETS.includes(p.target_days as StreakPromiseRule['target_days'])||typeof p.start_day!=='string'||!validProjectDate(p.start_day)||typeof p.streak_zone!=='string'||!p.streak_zone||p.streak_zone.length>100||Object.keys(p).length!==4)return null;
 return {streak_goal:'consecutive_good_days',target_days:p.target_days as StreakPromiseRule['target_days'],start_day:p.start_day,streak_zone:p.streak_zone};
}
export function promiseRuleLabel(type:PromiseCheckType,params:unknown){
 if(type==='task_linked'){const p=taskPromiseRule(params);return p.task_goal==='weekly'?p.task_title+' · '+p.min_tasks+' times per Mon–Sun week':p.task_goal==='deadline'?'Finish '+p.task_title+' by '+p.deadline_clock+' ('+p.deadline_zone+')':p.task_goal==='selected'?'Selected '+(p.task_kind==='routine'?'routine':'task')+': '+p.task_title:p.task_goal==='count'?'At least '+p.min_tasks+' tasks marked done each day':'All saved tasks marked done each day';}
 if(type==='prayer_linked'){const p=selectedPrayerPromiseRule(params);return p?PRAYER_LABELS[p.prayer]+(p.timing==='in_window'?' · Mark within saved prayer window':' · Saved prayer mark'):'All five saved prayer marks after their windows end';}
 if(type==='streak'){const p=streakPromiseRule(params);return p?p.target_days+' consecutive good days · starts '+p.start_day:'Legacy streak check';}
 if(type==='vow')return 'Your own daily check-in';
 if(type==='proof')return 'One reviewed photo and note';
 return null;
}
export function decodeReviewedPromise(raw:string|null,owner:string):ReviewedPromiseRequest|null{
 if(raw===null)return null;
 try{
  const v=JSON.parse(raw) as ReviewedPromiseRequest;
  if(!v||v.owner!==owner||typeof v.text!=='string'||typeof v.zone!=='string'||typeof v.day!=='string'||typeof v.requestId!=='string'||typeof v.params!=='object'||!v.params)throw Error();
  const goal=taskPromiseRule(v.params);const p=prepareReviewedPromise(owner,v.zone,v.day,v.requestId,v.text,v.checkType,goal.task_goal,goal.task_goal==='count'||goal.task_goal==='weekly'?String(goal.min_tasks):'',goal.task_goal==='selected'||goal.task_goal==='deadline'||goal.task_goal==='weekly'?goal:undefined,selectedPrayerPromiseRule(v.params)??undefined,goal.task_goal==='deadline'?goal.deadline_clock:undefined,goal.task_goal==='weekly'?{days:goal.week_days,start:goal.start_day===v.day?'today':'next_week'}:undefined,streakPromiseRule(v.params)?.target_days);
  if(!('request'in p)||JSON.stringify(p.request)!==JSON.stringify(v))throw Error();
  return p.request;
 }catch{throw Error('The saved promise review could not be read safely. It was not erased.');}
}
export type ReviewedPromiseReceipt={kind:'saved';id:string;replayed:boolean;recentCreatedCount:number;afterTrustDrop:boolean}|{kind:'rejected';reason:'calendar_changed'|'too_many_active'|'duplicate_check'|'target_changed'|'deadline_unavailable';maxActive?:number};
export function parseReviewedPromiseReceipt(input:unknown,request:ReviewedPromiseRequest):ReviewedPromiseReceipt|null{
 if(!input||typeof input!=='object')return null;const r=input as Record<string,unknown>;
 if(r.owner_id!==request.owner||r.request_id!==request.requestId)return null;
 if(r.ok===false&&['calendar_changed','too_many_active','duplicate_check','target_changed','deadline_unavailable'].includes(String(r.reason))){
  if(r.reason==='too_many_active'&&(typeof r.max_active!=='number'||!Number.isSafeInteger(r.max_active)||r.max_active<1))return null;
  return {kind:'rejected',reason:r.reason as 'calendar_changed'|'too_many_active'|'duplicate_check'|'target_changed'|'deadline_unavailable',maxActive:typeof r.max_active==='number'?r.max_active:undefined};
 }
 if(r.ok!==true||typeof r.promise_id!=='string'||!uuid.test(r.promise_id)||r.text!==request.text||r.check_type!==request.checkType||typeof r.replayed!=='boolean'||!r.params||typeof r.params!=='object')return null;
 const p=r.params as Record<string,unknown>;
 if(request.checkType==='task_linked'){
  const expected=taskPromiseRule(request.params),actual=taskPromiseRule(p);
  if(p.task_goal!==expected.task_goal||JSON.stringify(actual)!==JSON.stringify(expected)||Object.keys(p).length!==Object.keys(expected).length)return null;
 }else if(request.checkType==='prayer_linked'){
  const expected=selectedPrayerPromiseRule(request.params),actual=selectedPrayerPromiseRule(p);
  if(JSON.stringify(expected)!==JSON.stringify(actual)||(!expected&&Object.keys(p).length!==0))return null;
 }else if(request.checkType==='streak'){const actual=streakPromiseRule(p),expected=streakPromiseRule(request.params);if(!actual||!expected||JSON.stringify(actual)!==JSON.stringify(expected))return null;
 }else if(request.checkType==='proof'){if(p.proof_goal!=='photo_note'||Object.keys(p).length!==1)return null;}else if(Object.keys(p).length!==0)return null;
 return {kind:'saved',id:r.promise_id,replayed:r.replayed,recentCreatedCount:typeof r.recent_created_count==='number'?r.recent_created_count:1,afterTrustDrop:r.after_trust_drop===true};
}
export function parsePromiseCapacity(value:unknown,owner:string){
 if(!value||typeof value!=='object')return null;const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||typeof r.max_active!=='number'||!Number.isSafeInteger(r.max_active)||r.max_active<1||typeof r.active_count!=='number'||!Number.isSafeInteger(r.active_count)||r.active_count<0||!(r.next_level===null||r.next_level===5||r.next_level===10||r.next_level===20))return null;
 return {maxActive:r.max_active,activeCount:r.active_count,nextLevel:r.next_level as 5|10|20|null};
}

export type WeeklyPromiseProgress={status:'paused'|'scheduled';target:number;start?:string}|{status:'active';target:number;from:string;end:string;expected:number;recorded:number;completed:number};
export function parseWeeklyPromiseProgress(value:unknown,owner:string,id:string,day:string,rule:WeeklyPromiseRule):WeeklyPromiseProgress|null{
 if(!value||typeof value!=='object')return null;const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||r.promise_id!==id||r.profile_day!==day||r.target!==rule.min_tasks)return null;
 if(r.status==='paused')return {status:'paused',target:rule.min_tasks};
 if(r.status==='scheduled'&&r.start_day===rule.start_day&&rule.start_day>day)return {status:'scheduled',target:rule.min_tasks,start:rule.start_day};
 if(r.status!=='active'||typeof r.week_from!=='string'||typeof r.week_end!=='string'||!validProjectDate(r.week_from)||!validProjectDate(r.week_end)||r.week_from>day||r.week_end<day||r.week_from<rule.start_day)return null;
 const current=new Date(day+'T00:00:00Z'),weekday=current.getUTCDay()||7;
 const first=new Date(current);first.setUTCDate(first.getUTCDate()-weekday+1);
 const last=new Date(current);last.setUTCDate(last.getUTCDate()+7-weekday);
 const from=[first.toISOString().slice(0,10),rule.start_day].sort().at(-1);
 if(r.week_from!==from||r.week_end!==last.toISOString().slice(0,10)||r.expected_days!==weeklyEligibleDays(rule.week_days,r.week_from))return null;
 const startWeekday=new Date(r.week_from+'T00:00:00Z').getUTCDay()||7;
 const elapsed=rule.week_days.filter(d=>d>=startWeekday&&d<=weekday).length;
 if(typeof r.recorded_days!=='number'||!Number.isInteger(r.recorded_days)||r.recorded_days<0||r.recorded_days>elapsed
  ||typeof r.completed_days!=='number'||!Number.isInteger(r.completed_days)||r.completed_days<0||r.completed_days>r.recorded_days)return null;
 return {status:'active',target:rule.min_tasks,from:r.week_from,end:r.week_end,expected:Number(r.expected_days),recorded:r.recorded_days,completed:r.completed_days};
}

export type ProofPromiseLink={id:string;owner:string;promiseId:string;resultId:string;source:'device'|'backup';cardId:string;cardCreatedAt:string;reviewDay:string;reviewZone:string;backupToken:string|null};
const proofCardId=/^[a-zA-Z0-9-]{1,80}$/;
export function parseProofPromiseLink(raw:unknown,owner:string,promiseId:string):ProofPromiseLink|null{
 if(!raw||typeof raw!=='object')return null;const r=raw as Record<string,unknown>;
 if(r.user_id!==owner||r.promise_id!==promiseId||typeof r.id!=='string'||!uuid.test(r.id)||typeof r.result_id!=='string'||!uuid.test(r.result_id)||
  (r.source!=='device'&&r.source!=='backup')||typeof r.card_id!=='string'||!proofCardId.test(r.card_id)||
  typeof r.card_created_at!=='string'||!Number.isFinite(Date.parse(r.card_created_at))||typeof r.review_day!=='string'||!validProjectDate(r.review_day)||
  typeof r.review_zone!=='string'||!r.review_zone||(r.source==='device'&&r.backup_token!==null)||(r.source==='backup'&&(typeof r.backup_token!=='string'||!uuid.test(r.backup_token))))return null;
 return {id:r.id,owner,promiseId,resultId:r.result_id,source:r.source,cardId:r.card_id,cardCreatedAt:new Date(r.card_created_at).toISOString(),reviewDay:r.review_day,reviewZone:r.review_zone,backupToken:r.backup_token as string|null};
}

export type StreakPromiseProgress={status:'scheduled'|'active'|'paused';current:number;best:number;target:number;start:string};
export function parseStreakPromiseProgress(value:unknown,owner:string,promiseId:string,day:string,rule:StreakPromiseRule):StreakPromiseProgress|null{
 if(!value||typeof value!=='object')return null;const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||r.promise_id!==promiseId||r.profile_day!==day||r.start_day!==rule.start_day||r.target!==rule.target_days||!['scheduled','active','paused'].includes(String(r.status)))return null;
 if(typeof r.current_run!=='number'||!Number.isSafeInteger(r.current_run)||r.current_run<0||typeof r.best_run!=='number'||!Number.isSafeInteger(r.best_run)||r.best_run<r.current_run)return null;
 if(r.status==='scheduled'&&(day>=rule.start_day||r.current_run!==0||r.best_run!==0))return null;
 if(r.status==='active'&&(day<rule.start_day||r.best_run>(Date.parse(day+'T00:00:00Z')-Date.parse(rule.start_day+'T00:00:00Z'))/86_400_000))return null;
 if(r.status==='paused'&&(r.current_run!==0||r.best_run!==0))return null;
 return {status:r.status as StreakPromiseProgress['status'],current:r.current_run,best:r.best_run,target:rule.target_days,start:rule.start_day};
}
