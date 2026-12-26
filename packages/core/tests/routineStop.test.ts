import {describe,it,expect} from 'vitest';
import {makeReviewedRoutineStop,routineStopStillMatches,parseRoutineStopReceipt,type EditableTask} from '../src';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const task:EditableTask={task_id:id(1),kind:'routine',title:'Read',routineRevision:id(2),routineStartDate:null,routineDays:[4],routineScheduleTime:'19:00:00',effort:2,important:false,duration_min:20,schedule_time:'19:00:00'};
const owner=id(3),day='2026-12-26',zone='UTC',request=id(4);
describe('reviewed routine stop',()=>{
 it('pins exact definition and rejects changed revision, metadata, day, zone, owner or invalid source',()=>{
  const review=makeReviewedRoutineStop(task,owner,day,zone,request)!;expect(review.source.clock).toBe('19:00:00');
  expect(routineStopStillMatches(review,task,owner,day,zone)).toBe(true);
  for(const t of [{...task,routineRevision:id(9)},{...task,title:'Different'},undefined])expect(routineStopStillMatches(review,t,owner,day,zone)).toBe(false);
  expect(routineStopStillMatches(review,task,owner,'2026-12-27',zone)).toBe(false);
  expect(routineStopStillMatches(review,task,id(8),day,zone)).toBe(false);
  expect(routineStopStillMatches(review,task,owner,day,'Asia/Karachi')).toBe(false);
  expect(makeReviewedRoutineStop({...task,kind:'one_off'},owner,day,zone,request)).toBeNull();
 });
 it('accepts only the same owner, request, routine, revision and calendar receipt',()=>{
  const review=makeReviewedRoutineStop(task,owner,day,zone,request)!;
  const result={owner_id:owner,request_id:request,task_id:id(1),revision:id(2),day,zone,outcome:'stopped',pending_removed:2};
  expect(parseRoutineStopReceipt(result,review)).toBe('stopped');
  for(const patch of [{owner_id:id(8)},{request_id:id(8)},{task_id:id(8)},{revision:id(8)},{day:'2026-12-27'},{zone:'Asia/Karachi'},{pending_removed:-1},{pending_removed:null}])expect(parseRoutineStopReceipt({...result,...patch},review)).toBe('uncertain');
  expect(parseRoutineStopReceipt({...result,outcome:'series_changed'},review)).toBe('changed');
  expect(parseRoutineStopReceipt(null,review)).toBe('uncertain');
 });
});
