import {describe,it,expect} from 'vitest';
import {morningReviewSlot,morningReviewDetector,morningReviewStillRelevant,RulesEngine,nagTargetStillRelevant,type UserState,type EngineContext} from '../src';
const day='2026-12-23',zone='Asia/Karachi',now=new Date(day+'T08:00:00+05:00');
const state:UserState={trust:50,level:4,nags_enabled:true,timezone:zone,morning_review_time:'08:00:00'};
const context:EngineContext={current_screen:'home',tasks:[],task_snapshot_authoritative:true};
describe('optional morning check-in cue',()=>{
 it('requires a valid unique profile wall time; never infers wake or free time',()=>{
  expect(morningReviewSlot(now,zone,'08:00')).toEqual({day,zone,clock:'08:00',at:now.getTime()});
  for(const value of [null,undefined,'','24:00','08:00:02'])expect(morningReviewSlot(now,zone,value)).toBeNull();
  expect(morningReviewSlot(new Date(now.getTime()-1),zone,'08:00')).toBeNull();
  expect(morningReviewSlot(new Date(now.getTime()+20*60000),zone,'08:00')).toBeNull();
  expect(morningReviewSlot(new Date('2027-11-07T05:30:00Z'),'America/New_York','01:30')).toBeNull();
  expect(morningReviewSlot(new Date('2027-03-14T07:00:00Z'),'America/New_York','02:30')).toBeNull();
 });
 it('works even on an empty Agenda, no chat interruption, no repeated chosen time and clears stale clock',()=>{
  const engine=new RulesEngine({detectors:[morningReviewDetector],randomFn:()=>0});
  const p={events:[],state,now,context};
  const nag=engine.evaluate(p)!;
  expect(nag.rule_id).toBe('B6_morning_review');expect(nag.delivery).toBe('bubble');
  expect(nag.reminder_key).toBe('morning-review/'+day);expect(nag.morning_target?.clock).toBe('08:00');
  expect(morningReviewStillRelevant(nag.morning_target!,now,zone,'08:00')).toBe(true);
  expect(nagTargetStillRelevant(nag,[],[],now,zone,null,'08:00')).toBe(true);
  expect(nagTargetStillRelevant(nag,[],[],now,zone,null,'08:05')).toBe(false);
  for(const screen of ['chat','room','help','promises'])expect(engine.evaluate({...p,context:{...context,current_screen:screen}})).toBeNull();
  expect(engine.evaluate({...p,context:{...context,task_snapshot_authoritative:false}})).toBeNull();
  expect(engine.evaluate({...p,state:{...state,nags_enabled:false}})).toBeNull();
  expect(engine.evaluate({...p,state:{...state,quiet_hours:{start:'07:00',end:'09:00'}}})).toBeNull();
  const rule_history=[{rule_id:nag.rule_id,reminder_key:nag.reminder_key,fired_at:now}];
  expect(engine.evaluate({...p,now:new Date(now.getTime()+60000),state:{...state,morning_review_time:'08:01'},context:{...context,rule_history}})).toBeNull();
 });
});
