import {describe,it,expect} from 'vitest';
import {decodeReviewedTaskCreation,validReviewedTaskCreation,parseReviewedTaskCreationReceipt,parseRoutineEditProjection,type ReviewedTaskCreation} from '../src/planner/reviewedTaskCreation';
import {accountKeysForDeletion} from '../src/planner/accountLocalStorage';
import {archiveDeviceKeys} from '../src/planner/accountArchive';
const owner='00000000-0000-4000-8000-000000000201',id='00000000-0000-4000-8000-000000000202';
const request:ReviewedTaskCreation={owner,id,day:'2026-12-24',zone:'Asia/Karachi',task:{title:'Read notes',kind:'one_off',effort:2,important:false,duration:30,clock:'10:15',days:null}};
describe('exact reviewed task creation',()=>{
 it('retains the exact review and rejects changed owner, malformed calendar, and invalid fields',()=>{
  expect(decodeReviewedTaskCreation(JSON.stringify(request),owner)).toEqual(request);
  expect(decodeReviewedTaskCreation(JSON.stringify(request),id)).toBeNull();
  for(const value of [{...request,day:'2026-02-30'},{...request,zone:'invalid'},...([{title:' '},{effort:2.3},{duration:0},{clock:'24:00'},{days:[1]},{kind:'routine',days:[2,1]},{kind:'routine',days:[1,1]}].map(t=>({...request,task:{...request.task,...t}})))])
   expect(validReviewedTaskCreation(value,owner)).toBe(false);
  expect(validReviewedTaskCreation({...request,task:{...request.task,kind:'routine',days:[1,5]}},owner)).toBe(true);
  expect(validReviewedTaskCreation({...request,task:{...request.task,target_day:'2026-12-25'}},owner)).toBe(true);
  for(const target_day of ['2026-12-23','2027-12-25','2026-02-30',null])expect(validReviewedTaskCreation({...request,task:{...request.task,target_day}},owner)).toBe(false);
  expect(validReviewedTaskCreation({...request,task:{...request.task,kind:'routine',days:[1],target_day:'2026-12-25'}},owner)).toBe(true);
 });
 it('only accepts a saved outcome bound to exact owner, request and kind',()=>{
  const receipt={owner_id:owner,request_id:id,outcome:'saved',task_id:id,occurrence_id:owner};
  expect(parseReviewedTaskCreationReceipt(receipt,request)).toBe('saved');
  for(const value of [{...receipt,owner_id:id},{...receipt,request_id:owner},{...receipt,task_id:'bad'},{...receipt,occurrence_id:null}])expect(parseReviewedTaskCreationReceipt(value,request)).toBeNull();
  expect(parseReviewedTaskCreationReceipt({...receipt,outcome:'calendar_changed'},request)).toBe('calendar_changed');
  expect(parseReviewedTaskCreationReceipt({...receipt,occurrence_id:null},{...request,task:{...request.task,kind:'routine',days:[1]}})).toBe('saved');
 });
 it('is included in owner-scoped deletion and selected private export',()=>{
  const key='@lifequest/task-creation-review/v1/'+owner,other='@lifequest/task-creation-review/v1/'+id;
  expect(accountKeysForDeletion(owner,[key,other])).toEqual([key]);
  expect(archiveDeviceKeys(owner,'device-plans',[key,other])).toEqual([key]);
 });
});

describe('exact series edit recovery',()=>{
 const series={id,revision:owner,start:null,title:'Old routine',effort:2,important:false,duration:30,clock:'10:15:00',days:[1,5]};
 const edit:ReviewedTaskCreation={...request,task:{...request.task,kind:'routine',days:[2],series}};
 const receipt={owner_id:owner,request_id:id,outcome:'saved',task_id:id,occurrence_id:null,review:{zone:edit.zone,today:edit.day,task:edit.task}};
 it('binds the result to original series, revision and complete change',()=>{
  expect(decodeReviewedTaskCreation(JSON.stringify(edit),owner)).toEqual(edit);
  expect(parseReviewedTaskCreationReceipt(receipt,edit)).toBe('saved');
  expect(parseReviewedTaskCreationReceipt({...receipt,task_id:owner},edit)).toBeNull();
  expect(parseReviewedTaskCreationReceipt({...receipt,review:undefined},edit)).toBeNull();
  expect(parseReviewedTaskCreationReceipt({...receipt,outcome:'series_changed'},edit)).toBe('series_changed');
  expect(parseReviewedTaskCreationReceipt({...receipt,outcome:'series_changed',review:undefined},edit)).toBeNull();
  for(const task of [{...edit.task,series:{...series,revision:'bad'}},{...edit.task,kind:'one_off'},{...edit.task,target_day:edit.day},{...edit.task,series:{...series,days:[5,1]}}])expect(validReviewedTaskCreation({...edit,task},owner)).toBe(false);
 });
});

describe('exact changed routine schedule',()=>{
 const series={id,revision:owner,start:'2027-01-01',title:'Old routine',effort:2,important:false,duration:30,clock:'10:15:00',days:[1,5]};
 const draft:ReviewedTaskCreation={...request,task:{...request.task,kind:'routine',days:[5],series}};
 const rows=[{day:'2027-01-01',clock:'10:15:00',at:'2027-01-01T05:15:00Z'}];
 const token='a'.repeat(32),result={outcome:'review',owner_id:owner,day:draft.day,zone:draft.zone,task_id:id,revision:owner,proposal:draft.task,rows,token};
 it('accepts exact changed future rows only and checks the receipt date',()=>{
   expect(parseRoutineEditProjection(result,draft)).toEqual({token,rows});
   expect(parseRoutineEditProjection({...result,revision:id},draft)).toBeNull();
   expect(parseRoutineEditProjection({...result,rows:[...rows,...rows]},draft)).toBeNull();
   expect(parseRoutineEditProjection({...result,rows:[{...rows[0],at:'2027-01-02T05:15:00Z'}]},draft)).toBeNull();
   expect(parseRoutineEditProjection({...result,rows:[{...rows[0],day:'2028-01-07',at:'2028-01-07T05:15:00Z'}]},draft)).toBeNull();
   const edit:ReviewedTaskCreation={...draft,task:{...draft.task,projection_token:token,conflict_policy:'check'}};
   expect(validReviewedTaskCreation(edit,owner)).toBe(true);
   expect(validReviewedTaskCreation({...edit,private_overlap_ack:true},owner)).toBe(false);
   expect(validReviewedTaskCreation({...edit,private_overlap_ack:true,private_ack_token:'b'.repeat(64)},owner)).toBe(true);
   const receipt={owner_id:owner,request_id:id,outcome:'conflict',review:{zone:edit.zone,today:edit.day,task:edit.task},conflict_day:'2027-01-01'};
   expect(parseReviewedTaskCreationReceipt(receipt,edit)).toBe('conflict');
   expect(parseReviewedTaskCreationReceipt({...receipt,conflict_day:null},edit)).toBeNull();
 });
});
