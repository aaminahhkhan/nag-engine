import {PRAYER_ORDER,PRAYER_LABELS,type PrayerName} from '../prayers/prayerSchedule';
import {validatePromiseInput,type PromiseCheckType} from './promiseValidation';
export type ReviewedPromiseType=Extract<PromiseCheckType,'task_linked'|'prayer_linked'|'vow'>;
export type SelectedPromiseTask={task_id:string;task_title:string;task_kind:'routine'|'one_off'};
export type TaskPromiseRule={task_goal:'all'}|{task_goal:'count';min_tasks:number}|({task_goal:'selected'} & SelectedPromiseTask)|({task_goal:'deadline';deadline_clock:string;deadline_zone:string} & SelectedPromiseTask);
export type PrayerPromiseRule={prayer_goal:'selected';prayer:PrayerName;timing:'marked'|'in_window'};
export type ReviewedPromiseRequest={owner:string;zone:string;day:string;requestId:string;text:string;checkType:ReviewedPromiseType;params:TaskPromiseRule|PrayerPromiseRule|Record<string,never>};
const validDeadlineClock=(clock:string)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function prepareReviewedPromise(owner:string,zone:string,day:string,requestId:string,text:string,checkType:ReviewedPromiseType,goal:'all'|'count'|'selected'|'deadline',count:string,selected?:SelectedPromiseTask,prayerRule?:PrayerPromiseRule,deadlineClock?:string):{request:ReviewedPromiseRequest}|{error:string}{
 const result=validatePromiseInput(text);
 if(!result.valid)return {error:result.error??'Write a promise to review.'};
 if(!uuid.test(owner)||!uuid.test(requestId)||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!zone||zone.length>100)return {error:'The saved profile calendar is not ready.'};
 if(!['task_linked','prayer_linked','vow'].includes(checkType))return {error:'Choose a supported check.'};
 let params:ReviewedPromiseRequest['params']={};
 if(checkType==='task_linked'){
  if(goal==='count'){
   if(!/^[1-9]\d?$/.test(count)||Number(count)>25)return {error:'Choose a whole task count from 1 to 25.'};
   params={task_goal:'count',min_tasks:Number(count)};
  }else if(goal==='selected'||goal==='deadline'){
   if(!selected||!uuid.test(selected.task_id)||!selected.task_title.trim()||selected.task_title.length>200||!['routine','one_off'].includes(selected.task_kind))return {error:'Choose a saved task to check.'};
   if(goal==='deadline'){if(!deadlineClock||!validDeadlineClock(deadlineClock))return {error:'Enter a 24-hour deadline, for example 18:30.'};
    params={task_goal:'deadline',task_id:selected.task_id,task_title:selected.task_title,task_kind:selected.task_kind,deadline_clock:deadlineClock,deadline_zone:zone};
   }else params={task_goal:'selected',task_id:selected.task_id,task_title:selected.task_title,task_kind:selected.task_kind};
  }else params={task_goal:'all'};
 }else if(checkType==='prayer_linked'&&prayerRule){
  const parsed=selectedPrayerPromiseRule(prayerRule);if(!parsed)return {error:'Choose a prayer and its check.'};params=parsed;
 }
 return {request:{owner,zone,day,requestId,text:text.trim(),checkType,params}};
}
export function taskPromiseRule(params:unknown):TaskPromiseRule{
 if(params&&typeof params==='object'){
  const p=params as Record<string,unknown>;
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
export function promiseRuleLabel(type:PromiseCheckType,params:unknown){
 if(type==='task_linked'){const p=taskPromiseRule(params);return p.task_goal==='deadline'?'Finish '+p.task_title+' by '+p.deadline_clock+' ('+p.deadline_zone+')':p.task_goal==='selected'?'Selected '+(p.task_kind==='routine'?'routine':'task')+': '+p.task_title:p.task_goal==='count'?'At least '+p.min_tasks+' tasks marked done each day':'All saved tasks marked done each day';}
 if(type==='prayer_linked'){const p=selectedPrayerPromiseRule(params);return p?PRAYER_LABELS[p.prayer]+(p.timing==='in_window'?' · Mark within saved prayer window':' · Saved prayer mark'):'All five saved prayer marks after their windows end';}
 if(type==='vow')return 'Your own daily check-in';
 return null;
}
export function decodeReviewedPromise(raw:string|null,owner:string):ReviewedPromiseRequest|null{
 if(raw===null)return null;
 try{
  const v=JSON.parse(raw) as ReviewedPromiseRequest;
  if(!v||v.owner!==owner||typeof v.text!=='string'||typeof v.zone!=='string'||typeof v.day!=='string'||typeof v.requestId!=='string'||typeof v.params!=='object'||!v.params)throw Error();
  const goal=taskPromiseRule(v.params);const p=prepareReviewedPromise(owner,v.zone,v.day,v.requestId,v.text,v.checkType,goal.task_goal,goal.task_goal==='count'?String(goal.min_tasks):'',goal.task_goal==='selected'||goal.task_goal==='deadline'?goal:undefined,selectedPrayerPromiseRule(v.params)??undefined,goal.task_goal==='deadline'?goal.deadline_clock:undefined);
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
 }else if(Object.keys(p).length!==0)return null;
 return {kind:'saved',id:r.promise_id,replayed:r.replayed,recentCreatedCount:typeof r.recent_created_count==='number'?r.recent_created_count:1,afterTrustDrop:r.after_trust_drop===true};
}
export function parsePromiseCapacity(value:unknown,owner:string){
 if(!value||typeof value!=='object')return null;const r=value as Record<string,unknown>;
 if(r.owner_id!==owner||typeof r.max_active!=='number'||!Number.isSafeInteger(r.max_active)||r.max_active<1||typeof r.active_count!=='number'||!Number.isSafeInteger(r.active_count)||r.active_count<0||!(r.next_level===null||r.next_level===5||r.next_level===10||r.next_level===20))return null;
 return {maxActive:r.max_active,activeCount:r.active_count,nextLevel:r.next_level as 5|10|20|null};
}
