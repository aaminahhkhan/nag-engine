import {describe,expect,it} from 'vitest';
import {prepareReviewedPromise,parseReviewedPromiseReceipt,decodeReviewedPromise,taskPromiseRule,parsePromiseCapacity,accountKeysForDeletion,archiveDeviceKeys} from '../src';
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
 it('reads only exact server capacity and recognizes account-local review ownership',()=>{
  expect(parsePromiseCapacity({owner_id:owner,max_active:6,active_count:2,next_level:10},owner)).toEqual({maxActive:6,activeCount:2,nextLevel:10});
  expect(parsePromiseCapacity({owner_id:id,max_active:8,active_count:0,next_level:null},owner)).toBeNull();
  const key='@lifequest/promise-creation-review/v1/'+owner;
  expect(accountKeysForDeletion(owner,[key,'@lifequest/promise-creation-review/v1/'+id])).toEqual([key]);
  expect(archiveDeviceKeys(owner,'device-plans',[key])).toEqual([key]);
 });
});
