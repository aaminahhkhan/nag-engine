import {describe,it,expect} from 'vitest';
import {describeCardiganProgress,type RewardsState} from '../src';
const base:Pick<RewardsState,'outfit_owned'|'earning_model'|'focus_sessions'|'first_steps_ready'|'tasks'>={outfit_owned:['starter_coat'],earning_model:'focus',focus_sessions:2,first_steps_ready:false,tasks:999};
describe('earned wardrobe presentation',()=>{
 it('uses claimed focus receipts, never task volume, and does not grant ownership',()=>{
  const p=describeCardiganProgress(base);expect(p).toMatchObject({kind:'progress',mode:'focus',completed:2,label:'2 of 3 claimed focus sessions'});
  expect(describeCardiganProgress({...base,focus_sessions:0,tasks:100000})).toMatchObject({completed:0,label:'0 of 3 claimed focus sessions'});
  expect(base.outfit_owned).toEqual(['starter_coat']);
 });
 it('distinguishes explicit legacy task mode from missing earning rule without guessing',()=>{
  expect(describeCardiganProgress({...base,earning_model:'legacy_capped',tasks:1})).toMatchObject({kind:'progress',mode:'legacy_capped',completed:1,label:'1 of 3 completed tasks'});
  expect(describeCardiganProgress({...base,earning_model:undefined})).toMatchObject({kind:'unknown',completed:null,mode:null});
  expect(describeCardiganProgress({...base,earning_model:'legacy_capped',tasks:3})).toMatchObject({kind:'eligible',completed:null});
 });
 it('keeps durable ownership regardless of reduced count and respects grandfathered server eligibility',()=>{
  expect(describeCardiganProgress({...base,outfit_owned:['starter_coat','blue_hour_cardigan'],focus_sessions:0})).toMatchObject({kind:'owned',completed:null});
  expect(describeCardiganProgress({...base,focus_sessions:1,first_steps_ready:true})).toMatchObject({kind:'eligible',completed:null});
  expect(describeCardiganProgress({...base,focus_sessions:3,first_steps_ready:true})).toMatchObject({kind:'eligible',completed:null});
 });
 it('refuses inconsistent, missing and non-integer counts instead of offering false progress',()=>{
  for(const bad of [{...base,focus_sessions:3,first_steps_ready:false},{...base,focus_sessions:-1},{...base,focus_sessions:2.5},{...base,first_steps_ready:undefined},{...base,focus_sessions:undefined}])expect(describeCardiganProgress(bad)).toMatchObject({kind:'unknown',completed:null});
 });
});
