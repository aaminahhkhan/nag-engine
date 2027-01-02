import {describe,it,expect} from 'vitest';
import {eveningReviewCounts,eveningReviewTarget,eveningReviewDetector,eveningReviewStillRelevant,RulesEngine,DEFAULT_RULES_CONFIG,nagTargetStillRelevant,taskOverdueDetector,type TaskContext,type UserState,type EngineContext} from '../src';
const day='2026-12-23',zone='Asia/Karachi',now=new Date(day+'T21:00:00+05:00');
const task=(id:string,patch:Partial<TaskContext>={}):TaskContext=>({id,occurrence_id:'occ-'+id,title:id,occurrence_date:day,status:'pending',...patch});
const pending=task('Notes'),elapsed=task('Check tests',{scheduled_at:day+'T19:00:00+05:00',duration_min:30});
const done=task('Read',{status:'done'}),future=task('Later',{scheduled_at:day+'T22:00:00+05:00',duration_min:30});
const underway=task('Underway',{scheduled_at:day+'T20:55:00+05:00',duration_min:30});
const unresolved=task('Unresolved',{scheduled_time:'19:00',scheduled_at:null});
const unknownEnd=task('Unknown end',{scheduled_at:day+'T18:00:00+05:00',duration_min:null});
const skipped=task('Rest day',{status:'skipped'});
const tasks=[pending,elapsed,done,future,underway,unresolved,unknownEnd,skipped,task('Old',{occurrence_date:'2026-12-22'})];
const state:UserState={trust:50,level:4,nags_enabled:true,timezone:zone,evening_review_time:'21:00:00'};
const context:EngineContext={current_screen:'agenda',tasks,task_snapshot_authoritative:true};
describe('explicit B3 evening review',()=>{
 it('counts only exact local-date elapsed/unscheduled pending and settled done, excluding future/in-progress/unknown/skipped',()=>{
  expect(eveningReviewCounts([...tasks,pending],day,now)).toEqual({total:3,pending:2});
  expect(eveningReviewTarget(tasks,now,zone,'21:00:00')).toMatchObject({day,zone,clock:'21:00',at:now.getTime(),pending:2,total:3});
  expect(eveningReviewTarget([pending],now,zone,'21:00')).toBeNull();
  expect(eveningReviewTarget([pending,done,task('done2',{status:'done'})],now,zone,'21:00')).toBeNull();
  expect(eveningReviewTarget([pending,done],now,zone,'21:00')?.pending).toBe(1);
 });
 it('starts off, requires exact valid wall minute and only one fresh local-day window',()=>{
  for(const t of [undefined,null,'','24:00','21:00:15','tomorrow'])expect(eveningReviewTarget(tasks,now,zone,t)).toBeNull();
  expect(eveningReviewTarget(tasks,new Date(now.getTime()-1),zone,'21:00')).toBeNull();
  expect(eveningReviewTarget(tasks,new Date(now.getTime()+20*60000),zone,'21:00')).toBeNull();
  const late=new Date(day+'T23:55:00+05:00');
  expect(eveningReviewTarget(tasks,late,zone,'23:55')).not.toBeNull();
  expect(eveningReviewTarget(tasks,new Date(late.getTime()+10*60000),zone,'23:55')).toBeNull();
  // US repeated and nonexistent wall times must not be guessed.
  const american=(date:string)=>tasks.map(t=>({...t,occurrence_date:date,scheduled_at:undefined,scheduled_time:undefined}));
  expect(eveningReviewTarget(american('2027-11-07'),new Date('2027-11-07T05:30:00Z'),'America/New_York','01:30')).toBeNull();
  expect(eveningReviewTarget(american('2027-03-14'),new Date('2027-03-14T07:00:00Z'),'America/New_York','02:30')).toBeNull();
 });
 it('creates one factual advisory per date, no quiet/off/protected or partial history, clears changed count and selected time',()=>{
  const engine=new RulesEngine({detectors:[eveningReviewDetector],randomFn:()=>0});
  const params={events:[],state,now,context};
  const nag=engine.evaluate(params)!;
  expect(nag.rule_id).toBe('B3_evening_review');expect(nag.delivery).toBe('bubble');expect(nag.beats[0].text).toContain('2');expect(nag.reminder_key).toBe('evening-review/'+day);
  expect(nagTargetStillRelevant(nag,tasks,[],now,zone,'21:00')).toBe(true);
  expect(nagTargetStillRelevant(nag,tasks,[],now,zone,null)).toBe(false);
  expect(nagTargetStillRelevant(nag,[{...pending,status:'done'},elapsed,done],[],now,zone,'21:00')).toBe(false);
  expect(engine.evaluate({...params,state:{...state,nags_enabled:false}})).toBeNull();
  expect(engine.evaluate({...params,state:{...state,quiet_hours:{start:'20:00',end:'22:00'}}})).toBeNull();
  expect(engine.evaluate({...params,context:{...context,current_screen:'help'}})).toBeNull();
  expect(engine.evaluate({...params,context:{...context,task_snapshot_authoritative:false}})).toBeNull();
  const history=[{rule_id:nag.rule_id,reminder_key:nag.reminder_key,fired_at:now}];
  expect(engine.evaluate({...params,context:{...context,rule_history:history}})).toBeNull();
  // Changing the clock within the same date cannot create a second review.
  expect(engine.evaluate({...params,now:new Date(now.getTime()+60000),state:{...state,evening_review_time:'21:01'},context:{...context,rule_history:history}})).toBeNull();
  // B2 needs actual current known-ended canonical rows, not the unresolved
  // and underway sample used to test B3's independent factual counts.
  const uuid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const overdue={...context,overdue_protected_ready:true,tasks:[{...elapsed,id:uuid(1),occurrence_id:uuid(2),task_revision:uuid(3),occurrence_revision:uuid(4)}],rule_history:history};
  expect(taskOverdueDetector([],state,new Date(now.getTime()+5*60000),DEFAULT_RULES_CONFIG,overdue)).toEqual([]);
  expect(taskOverdueDetector([],state,new Date(now.getTime()+21*60000),DEFAULT_RULES_CONFIG,overdue)).toHaveLength(1);
 });
});
