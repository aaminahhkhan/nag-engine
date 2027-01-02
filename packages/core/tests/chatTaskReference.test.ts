import {describe,it,expect} from 'vitest';
import {taskReferenceFollowup,makeTaskReference,taskReferenceCurrent,sameTaskReferenceRow,distinguishableTaskReference,referencedTodayTask,matchesReferencedMove,referenceStatusCheckRequest,TASK_REFERENCE_MS} from '../src/planner/chatTaskReference';
import type {SavedTaskRow} from '../src/planner/chatSavedTaskLookup';
import type {HomeTaskItem} from '../src/home/taskOrdering';
const day='2026-12-23',now=Date.parse(day+'T10:00:00Z'),scope={owner:'owner',day,zone:'UTC',serial:2};
const row:SavedTaskRow={id:'occurrence',task_id:'task',day,title:'Read notes',kind:'one_off',status:'pending',archived:false,important:true,minutes:20,clock:'12:00',at:day+'T12:00:00Z',corrected_status:null,carried_on:null};
const task:HomeTaskItem={id:row.id,task_id:row.task_id,title:row.title,kind:row.kind,status:row.status,occurrence_date:day,effort:2,important:true,duration_min:20,schedule_time:'12:00:00',scheduled_at:day+'T12:00:00.000Z',xp_awarded:0,coins_awarded:0,taskRevision:'task-rev',occurrenceRevision:'occ-rev'};
describe('explicit selected-task conversational continuation',()=>{
 it('recognizes explicit reviewed status/move only; does not guess generic assent or named tasks',()=>{
  for(const message of ['mark it done','I completed that task','Please check off the selected task','mark this task as complete'])expect(taskReferenceFollowup(message,day)).toEqual({kind:'status',desired:'done'});
  for(const message of ['undo that completion','mark it pending','Undo completion of this one'])expect(taskReferenceFollowup(message,day)).toEqual({kind:'status',desired:'pending'});
  expect(taskReferenceFollowup('Move it to tomorrow at 4 pm',day)).toEqual({kind:'move',destination:{day:'2026-12-24',time:'16:00'}});
  expect(taskReferenceFollowup('Reschedule that one to 2027-01-08',day)).toEqual({kind:'move',destination:{day:'2027-01-08'}});
  expect(taskReferenceFollowup('Move it',day)).toEqual({kind:'move',destination:{}});
  for(const v of ['yes','done','I did it','mark task "it" done','I finished Read notes','move Read notes to tomorrow','I am tired'])expect(taskReferenceFollowup(v,day),v).toBeNull();
  for(const v of ['mark it','Move that task to next week','move it to tomorrow and delete it','check off it pending'])expect(taskReferenceFollowup(v,day),v).toEqual({kind:'clarify'});
 });
 it('scope, selected identity, age, time rollover and archived/history fail closed',()=>{
  const ref=makeTaskReference(scope,row,now)!;expect(ref).not.toBeNull();expect(taskReferenceCurrent(ref,scope,now+TASK_REFERENCE_MS)).toBe(true);
  for(const changed of [{...scope,owner:'other'},{...scope,zone:'Asia/Karachi'},{...scope,serial:3},{...scope,day:'2026-12-24'}])expect(taskReferenceCurrent(ref,changed,now)).toBe(false);
  expect(taskReferenceCurrent(ref,scope,now-1)).toBe(false);expect(taskReferenceCurrent(ref,scope,now+TASK_REFERENCE_MS+1)).toBe(false);
  for(const r of [{...row,day:'2026-12-22'},{...row,archived:true},{...row,status:'skipped' as const},{...row,corrected_status:'done' as const},{...row,carried_on:'2026-12-24'}])expect(makeTaskReference(scope,r,now)).toBeNull();
 });
 it('status resolves exact occurrence despite same-title peers; changed visible evidence refuses',()=>{
  expect(referencedTodayTask(row,[{...task,id:'another',task_id:'different'},task],day)).toEqual(task);
  expect(referencedTodayTask(row,[task,task],day)).toBeNull();
  for(const changed of [{...task,status:'done' as const},{...task,title:'New title'},{...task,task_id:'another'},{...task,duration_min:30},{...task,important:false},{...task,schedule_time:'13:00'},{...task,scheduled_at:day+'T13:00:00Z'}])expect(referencedTodayTask(row,[changed],day)).toBeNull();
  expect(sameTaskReferenceRow(row,{...row,at:day+'T12:00:00.000Z'})).toBe(true);
  expect(sameTaskReferenceRow(row,{...row,status:'done'})).toBe(false);
  expect(distinguishableTaskReference(row,[row,{...row,id:'identical'}])).toBe(false);
  expect(distinguishableTaskReference(row,[row,{...row,id:'other',minutes:30}])).toBe(true);
 });
 it('constructs only a revision-bound read-only status-check request',()=>{
  const uuid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const exact={...task,id:uuid(1),task_id:uuid(2),taskRevision:uuid(3),occurrenceRevision:uuid(4)},owned={...scope,owner:uuid(5)};
  const r=referenceStatusCheckRequest(exact,owned,'done',uuid(6))!;
  expect(r.source).toEqual({id:uuid(1),task_id:uuid(2),title:task.title,day,status:'pending',clock:'12:00:00',at:day+'T12:00:00.000Z',minutes:20,task_revision:uuid(3),occurrence_revision:uuid(4)});
  expect(referenceStatusCheckRequest({...exact,taskRevision:undefined},owned,'done',uuid(6))).toBeNull();
  expect(referenceStatusCheckRequest(exact,owned,'pending',uuid(6))).toBeNull();
 });
 it('move binds the exact visible saved one-off and compares normalized clocks/instant',()=>{
  const source={id:row.id,task_id:row.task_id,day,title:row.title,status:'pending' as const,clock:'12:00:00',task_clock:'12:00:00',at:day+'T12:00:00+00:00',minutes:20,important:true,effort:3,override:false};
  expect(matchesReferencedMove(row,source)).toBe(true);
  for(const changed of [{...source,id:'other'},{...source,title:'Edited'},{...source,day:'2026-12-24'},{...source,clock:'13:00:00'},{...source,minutes:30},{...source,important:false}])expect(matchesReferencedMove(row,changed)).toBe(false);
  expect(matchesReferencedMove({...row,kind:'routine'},source)).toBe(false);
  expect(matchesReferencedMove({...row,status:'done'},source)).toBe(false);
 });
});
