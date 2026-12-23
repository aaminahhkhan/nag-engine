import {describe,expect,it} from 'vitest';
import {prepareReviewedPromise,parseReviewedPromiseReceipt,decodeReviewedPromise,taskPromiseRule,promiseRuleLabel,selectedPrayerPromiseRule,parseWeeklyPromiseProgress,parseProofPromiseLink,parsePromiseCapacity,accountKeysForDeletion,archiveDeviceKeys} from '../src';
const owner='00000000-0000-4000-8000-000000000081',id='00000000-0000-4000-8000-000000000082';
const prepare=(count='2')=>prepareReviewedPromise(owner,'UTC','2026-12-23',id,' Finish study today ','task_linked','count',count);
describe('reviewed promises',()=>{
 it('requires explicit integer task target, exact payload and owner',()=>{
  for(const value of ['0','26','1.5','2x',''])expect(prepare(value)).toHaveProperty('error');
  const p=prepare();if(!('request'in p))throw Error();
  expect(p.request.params).toEqual({task_goal:'count',min_tasks:2});
  expect(p.request.text).toBe('Finish study today');
  expect(decodeReviewedPromise(JSON.stringify(p.request),owner)).toEqual(p.request);
  expect(()=>decodeReviewedPromise(JSON.stringify(p.request),id)).toThrow();
  expect(()=>decodeReviewedPromise(JSON.stringify({...p.request,params:{task_goal:'count',min_tasks:0}}),owner)).toThrow();
  expect(taskPromiseRule({min_tasks:'bogus'})).toEqual({task_goal:'all'});
 });
 it('refuses inconsistent, guessed or wrong-account save receipts',()=>{
  const p=prepare();if(!('request'in p))throw Error();
  const r={owner_id:owner,request_id:id,ok:true,promise_id:id,text:p.request.text,check_type:'task_linked',params:p.request.params,replayed:false};
  expect(parseReviewedPromiseReceipt(r,p.request)?.kind).toBe('saved');
  expect(parseReviewedPromiseReceipt({...r,params:{}},p.request)).toBeNull();
  expect(parseReviewedPromiseReceipt({...r,owner_id:id},p.request)).toBeNull();
  expect(parseReviewedPromiseReceipt({...r,request_id:owner},p.request)).toBeNull();
  expect(parseReviewedPromiseReceipt({owner_id:owner,request_id:id,ok:false,reason:'duplicate_check'},p.request)?.kind).toBe('rejected');
  expect(parseReviewedPromiseReceipt({owner_id:owner,request_id:id,ok:false,reason:'too_many_active'},p.request)).toBeNull();
 });
 it('preserves the selected task ID, title and kind across reviews and receipts',()=>{
  const selected={task_id:id,task_title:'Read one chapter',task_kind:'routine' as const};
  const result=prepareReviewedPromise(owner,'UTC','2026-12-23',id,'Keep studying','task_linked','selected','',selected);
  if(!('request'in result))throw Error();
  const request=result.request;
  expect(request.params).toEqual({task_goal:'selected',...selected});
  expect(promiseRuleLabel('task_linked',request.params)).toBe('Selected routine: Read one chapter');
  expect(decodeReviewedPromise(JSON.stringify(request),owner)).toEqual(request);
  expect(prepareReviewedPromise(owner,'UTC','2026-12-23',id,'Keep studying','task_linked','selected','')).toHaveProperty('error');
  const receipt={ok:true,owner_id:owner,request_id:id,promise_id:id,text:request.text,check_type:'task_linked',params:request.params,replayed:false};
  expect(parseReviewedPromiseReceipt(receipt,request)?.kind).toBe('saved');
  expect(parseReviewedPromiseReceipt({...receipt,params:{...request.params,task_id:owner}},request)).toBeNull();
  expect(parseReviewedPromiseReceipt({...receipt,params:{...request.params,task_kind:'one_off'}},request)).toBeNull();
  expect(parseReviewedPromiseReceipt({ok:false,owner_id:owner,request_id:id,reason:'target_changed'},request)).toEqual({kind:'rejected',reason:'target_changed',maxActive:undefined});
 });
 it('distinguishes a chosen saved prayer mark from the in-window check',()=>{
  const params={prayer_goal:'selected' as const,prayer:'isha' as const,timing:'in_window' as const};
  const made=prepareReviewedPromise(owner,'Asia/Karachi','2026-12-23',id,'Keep my prayer record','prayer_linked','all','',undefined,params);
  if(!('request'in made))throw Error(); const request=made.request;
  expect(request.params).toEqual(params);
  expect(promiseRuleLabel('prayer_linked',params)).toBe('Isha · Mark within saved prayer window');
  expect(decodeReviewedPromise(JSON.stringify(request),owner)).toEqual(request);
  expect(selectedPrayerPromiseRule({...params,prayer:'unknown'})).toBeNull();
  const receipt={owner_id:owner,request_id:id,ok:true,promise_id:id,text:request.text,check_type:'prayer_linked',params,replayed:false};
  expect(parseReviewedPromiseReceipt(receipt,request)?.kind).toBe('saved');
  expect(parseReviewedPromiseReceipt({...receipt,params:{...params,timing:'marked'}},request)).toBeNull();
  expect(parseReviewedPromiseReceipt({...receipt,params:{}},request)).toBeNull();
 });
 it('binds the time goal to an exact task and the reviewed profile clock',()=>{
  const selected={task_id:id,task_title:'Read notes',task_kind:'routine' as const};
  const prepare=(clock:string)=>prepareReviewedPromise(owner,'Asia/Karachi','2026-12-23',id,'Read by six','task_linked','deadline','',selected,undefined,clock);
  for(const clock of ['24:00','6:00','18:70',''])expect(prepare(clock)).toHaveProperty('error');
  const made=prepare('18:00');if(!('request'in made))throw Error();const request=made.request;
  expect(promiseRuleLabel('task_linked',request.params)).toBe('Finish Read notes by 18:00 (Asia/Karachi)');
  expect(decodeReviewedPromise(JSON.stringify(request),owner)).toEqual(request);
  const receipt={owner_id:owner,request_id:id,ok:true,promise_id:id,text:request.text,check_type:'task_linked',params:request.params,replayed:false};
  expect(parseReviewedPromiseReceipt(receipt,request)?.kind).toBe('saved');
  expect(parseReviewedPromiseReceipt({...receipt,params:{...request.params,deadline_zone:'UTC'}},request)).toBeNull();
  expect(parseReviewedPromiseReceipt({...receipt,params:{...request.params,deadline_clock:'18:01'}},request)).toBeNull();
 });
 it('reviews exact weekly routine days, first-week feasibility, and actual owner progress',()=>{
  const selected={task_id:id,task_title:'Gym',task_kind:'routine' as const};
  const make=(start:'today'|'next_week',count:string)=>prepareReviewedPromise(owner,'UTC','2027-01-06',id,'Gym every week','task_linked','weekly',count,selected,undefined,undefined,{days:[1,3,5,7],start});
  expect(make('today','4')).toHaveProperty('error');
  const r=make('next_week','4');if(!('request'in r))throw Error();
  expect(r.request.params).toEqual({task_goal:'weekly',task_id:id,task_title:'Gym',task_kind:'routine',week_days:[1,3,5,7],min_tasks:4,start_day:'2027-01-11',week_zone:'UTC'});
  expect(decodeReviewedPromise(JSON.stringify(r.request),owner)).toEqual(r.request);
  const rule=taskPromiseRule(r.request.params);if(rule.task_goal!=='weekly')throw Error();
  expect(parseWeeklyPromiseProgress({owner_id:owner,promise_id:id,profile_day:'2027-01-06',status:'scheduled',target:4,start_day:'2027-01-11'},owner,id,'2027-01-06',rule)?.status).toBe('scheduled');
  const progress={owner_id:owner,promise_id:id,profile_day:'2027-01-13',status:'active',target:4,week_from:'2027-01-11',week_end:'2027-01-17',expected_days:4,recorded_days:2,completed_days:1};
  expect(parseWeeklyPromiseProgress(progress,owner,id,'2027-01-13',rule)).toMatchObject({status:'active',completed:1,target:4});
  expect(parseWeeklyPromiseProgress({...progress,owner_id:id},owner,id,'2027-01-13',rule)).toBeNull();
  expect(parseWeeklyPromiseProgress({...progress,completed_days:3},owner,id,'2027-01-13',rule)).toBeNull();
 });
 it('reviews a photo-and-note proof without photo bytes and validates exact saved reference',()=>{
  const made=prepareReviewedPromise(owner,'UTC','2026-12-23',id,'Document my work','proof','all','');if(!('request'in made))throw Error();
  const request=made.request;expect(request.params).toEqual({proof_goal:'photo_note'});
  expect(decodeReviewedPromise(JSON.stringify(request),owner)).toEqual(request);
  expect(parseReviewedPromiseReceipt({owner_id:owner,request_id:id,ok:true,promise_id:id,text:request.text,check_type:'proof',params:request.params,replayed:false},request)?.kind).toBe('saved');
  const raw={id,user_id:owner,promise_id:id,result_id:id,source:'device',card_id:'memory-1',card_created_at:'2026-12-23T12:00:00Z',review_day:'2026-12-23',review_zone:'UTC',backup_token:null};
  expect(parseProofPromiseLink(raw,owner,id)?.cardId).toBe('memory-1');
  expect(parseProofPromiseLink({...raw,user_id:id},owner,id)).toBeNull();
  expect(parseProofPromiseLink({...raw,source:'backup'},owner,id)).toBeNull();
 });
 it('reads only exact server capacity and recognizes account-local review ownership',()=>{
  expect(parsePromiseCapacity({owner_id:owner,max_active:6,active_count:2,next_level:10},owner)).toEqual({maxActive:6,activeCount:2,nextLevel:10});
  expect(parsePromiseCapacity({owner_id:id,max_active:8,active_count:0,next_level:null},owner)).toBeNull();
  const key='@lifequest/promise-creation-review/v1/'+owner;
  expect(accountKeysForDeletion(owner,[key,'@lifequest/promise-creation-review/v1/'+id])).toEqual([key]);
  expect(archiveDeviceKeys(owner,'device-plans',[key])).toEqual([key]);
 });
});
