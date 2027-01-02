import {describe,expect,it} from 'vitest';
import {taskPlannedPhase,verifiedTaskPlannedStart,homePriorityState,type HomeTaskItem} from '../src/index';
const task={status:'pending',occurrence_date:'2026-12-24',schedule_time:'15:30:00',scheduled_at:'2026-12-24T10:30:00Z',duration_min:30} as const;
const phase=(now:string,overrides:Partial<HomeTaskItem>={},zone='Asia/Karachi')=>taskPlannedPhase({...task,...overrides},new Date(now),zone);
describe('planned-time display, not evidence of actual work',()=>{
 it('uses the exact start and end at millisecond boundaries',()=>{
  expect(phase('2026-12-24T10:29:59.999Z')).toBe('later');
  expect(phase('2026-12-24T10:30:00.000Z')).toBe('window');
  expect(phase('2026-12-24T10:59:59.999Z')).toBe('window');
  expect(phase('2026-12-24T11:00:00.000Z')).toBe('passed');
 });
 it('does not invent an end for an unknown/invalid duration',()=>{
  for(const duration_min of [null,undefined,0,-1,2.5,1441,NaN])expect(phase('2026-12-24T11:00:00Z',{duration_min})).toBe('start_reached');
  expect(phase('2026-12-24T10:29:59Z',{duration_min:null})).toBe('later');
 });
 it('never presents settled, wrong-day, unscheduled, or invalid-now records as due',()=>{
  for(const status of ['done','skipped'] as const)expect(phase('2026-12-24T12:00:00Z',{status})).toBeNull();
  expect(phase('2026-12-24T19:00:00Z')).toBeNull(); // new profile day
  expect(phase('2026-12-24T11:00:00Z',{schedule_time:null,scheduled_at:null})).toBeNull();
  expect(phase('invalid')).toBeNull();
 });
 it('does not suggest a mismatched clock as the next Home priority',()=>{
  const row={...task,id:'row',task_id:'task',title:'Review timing',effort:2,important:false,xp_awarded:0,coins_awarded:0,scheduled_at:'2026-12-24T10:40:00Z'};
  const now=new Date('2026-12-24T11:00:00Z');
  expect(verifiedTaskPlannedStart(row,'Asia/Karachi')).toBeNull();
  expect(homePriorityState([row],now,{planning:'ready',lockedTaskIds:[],clockNeedsReview:t=>taskPlannedPhase(t,now,'Asia/Karachi')==='review'})).toEqual({kind:'clock',id:'row'});
 });
 it('requires canonical instant and saved wall clock to agree uniquely in profile zone',()=>{
  for(const overrides of [{scheduled_at:null},{scheduled_at:'2026-12-24T15:30:00'},{scheduled_at:'2026-12-24T10:31:00Z'},{schedule_time:'15:30:15'},{schedule_time:null}])expect(phase('2026-12-24T11:00:00Z',overrides)).toBe('review');
  expect(phase('2026-12-24T11:00:00Z',{},'not/a-zone')).toBe('review');
  expect(phase('2026-11-01T06:30:00Z',{occurrence_date:'2026-11-01',schedule_time:'01:30',scheduled_at:'2026-11-01T05:30:00Z'},'America/New_York')).toBe('review');
  expect(phase('2026-03-08T08:00:00Z',{occurrence_date:'2026-03-08',schedule_time:'02:30',scheduled_at:'2026-03-08T07:30:00Z'},'America/New_York')).toBe('review');
 });
});
