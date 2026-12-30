import {describe,expect,it} from 'vitest';
import {parseRoutineSchedule,routineScheduleDates,routineScheduleSource,summarizeRoutineSchedule,type EditableTask} from '../src';
const owner='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002',revision='00000000-0000-4000-8000-000000000003',oid='00000000-0000-4000-8000-000000000004';
const today='2026-12-23',zone='UTC';
const task:EditableTask={task_id:id,title:'Reading habit',kind:'routine',effort:2,important:false,routineRevision:revision,routineStartDate:'2026-12-24',routineDays:[3,5,7],routineScheduleTime:'08:00:00',duration_min:25};
const source=routineScheduleSource(task)!;
function response(t=today,z=zone,s=source,window:7|14|30=7){return {owner_id:owner,today:t,zone:z,task_id:id,revision,title:s.title,window_days:window,start_day:s.startDay,repeat_days:s.days,base_clock:s.clock,minutes:s.minutes,
 days:routineScheduleDates(t,window).map(day=>({day,closed:false,occurrence_id:null as string|null,status:null as string|null,planned_clock:null as string|null,scheduled_at:null as string|null,clock_override:null as boolean|null}))};}
describe('read-only routine calendar',()=>{
 it('distinguishes before-start, off days, closed dates, plan projection and actual original exceptions',()=>{
  const r=response();
  r.days[2]={...r.days[2],occurrence_id:oid,status:'pending',planned_clock:'10:30:00',scheduled_at:'2026-12-25T10:30:00Z',clock_override:true};
  r.days[4].closed=true;
  const data=parseRoutineSchedule(r,owner,today,zone,source,7)!;
  expect(data.days.map(d=>d.kind)).toEqual(['before','off','saved','off','closed','off','off']);
  expect(data.days[2]).toMatchObject({clock:'10:30',clockNeedsReview:false,override:true,status:'pending'});
  expect(summarizeRoutineSchedule(data.days)).toEqual({saved:1,planned:0,notScheduled:5,closed:1,needsReview:0});
  const month=parseRoutineSchedule(response(today,zone,source,30),owner,today,zone,source,30)!;
  expect(month.days[2]).toMatchObject({kind:'planned',status:null,occurrenceId:null,clock:'08:00'});
  expect(month.days).toHaveLength(30);
 });
 it('does not infer an alarm at a repeated or missing clock or from a saved inconsistent timestamp',()=>{
  const spring='2027-03-13',z='America/New_York',s={...source,startDay:spring,days:[7],clock:'02:30'};
  const item=parseRoutineSchedule(response(spring,z,s),owner,spring,z,s,7)!.days[1];
  expect(item).toMatchObject({kind:'planned',clockNeedsReview:true,clock:'02:30',status:null});
  const fall='2027-11-06',f={...s,startDay:fall,clock:'01:30'};
  const repeated=parseRoutineSchedule(response(fall,z,f),owner,fall,z,f,7)!.days[1];expect(repeated.clockNeedsReview).toBe(true);
  const r=response();r.days[2]={...r.days[2],occurrence_id:oid,status:'pending',planned_clock:'08:00',scheduled_at:'2026-12-25T09:00:00Z',clock_override:false};
  expect(parseRoutineSchedule(r,owner,today,zone,source,7)!.days[2].clockNeedsReview).toBe(true);
  r.days[2].status='skipped';const settled=parseRoutineSchedule(r,owner,today,zone,source,7)!;expect(settled.days[2]).toMatchObject({clockUnverified:true,clockNeedsReview:false,status:'skipped'});expect(summarizeRoutineSchedule(settled.days).needsReview).toBe(0);
  const unknown={...source,startDay:null,days:null};expect(parseRoutineSchedule(response(today,zone,unknown),owner,today,zone,unknown,7)!.days.every(d=>d.kind==='review')).toBe(true);
 });
 it('refuses incomplete, foreign, stale recurrence, duplicated identities and fabricated status on unsaved dates',()=>{
  const r=response();expect(parseRoutineSchedule({...r,owner_id:oid},owner,today,zone,source,7)).toBeNull();
  expect(parseRoutineSchedule({...r,repeat_days:[1,2]},owner,today,zone,source,7)).toBeNull();
  expect(parseRoutineSchedule({...r,base_clock:'10:00'},owner,today,zone,source,7)).toBeNull();
  expect(parseRoutineSchedule({...r,days:r.days.slice(1)},owner,today,zone,source,7)).toBeNull();
  r.days[0].status='done';expect(parseRoutineSchedule(r,owner,today,zone,source,7)).toBeNull();
  r.days[0]={...r.days[0],occurrence_id:oid,planned_clock:null,status:'done',clock_override:false};
  r.days[1]={...r.days[1],occurrence_id:oid,planned_clock:null,status:'pending',clock_override:false};
  expect(parseRoutineSchedule(r,owner,today,zone,source,7)).toBeNull();
 });
});
