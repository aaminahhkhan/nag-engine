import {describe,it,expect} from 'vitest';
import {planCompletionCueRead} from '../src';
const day='2026-12-25',zone='Asia/Karachi',late=Date.parse(day+'T23:15:00+05:00'),timed=Date.parse(day+'T10:15:00+05:00');
const row=(mark:number,extra={})=>({id:'a',occurrence_date:day,status:'done' as const,completed_at:new Date(mark).toISOString(),scheduled_at:new Date(mark+3600000).toISOString(),...extra});
describe('completion cue read scheduling',()=>{
 for(const [kind,mark] of [['late',late],['timed',timed]] as const){
  it(kind+' waits for a slightly ahead server timestamp without early eligibility',()=>{
   expect(planCompletionCueRead([row(mark)],new Date(mark-2500),day,zone,kind)).toEqual({occurrenceId:'a',markAt:mark,delayMs:2650});
   expect(planCompletionCueRead([row(mark)],new Date(mark),day,zone,kind)?.delayMs).toBe(0);
   expect(planCompletionCueRead([row(mark)],new Date(mark-5001),day,zone,kind)).toBeNull();
   expect(planCompletionCueRead([row(mark)],new Date(mark+120000),day,zone,kind)).toBeNull();
  });
 }
 it('refuses stale day, undo, invalid time, missing schedule and wrong daytime category',()=>{
  expect(planCompletionCueRead([row(late,{status:'pending'})],new Date(late),day,zone,'late')).toBeNull();
  expect(planCompletionCueRead([row(late,{completed_at:'invalid'})],new Date(late),day,zone,'late')).toBeNull();
  expect(planCompletionCueRead([row(late)],new Date(late),'2026-12-24',zone,'late')).toBeNull();
  expect(planCompletionCueRead([row(timed,{scheduled_at:null})],new Date(timed),day,zone,'timed')).toBeNull();
  expect(planCompletionCueRead([row(late)],new Date(late),day,zone,'timed')).toBeNull();
  expect(planCompletionCueRead([row(timed)],new Date(timed),day,zone,'late')).toBeNull();
 });
 it('chooses newest plausible mark; a later invalid mark does not delay a valid one',()=>{
  expect(planCompletionCueRead([row(timed-1000),row(timed+1500,{id:'b'})],new Date(timed),day,zone,'timed')?.occurrenceId).toBe('b');
  expect(planCompletionCueRead([row(timed-1000),row(timed+6000,{id:'b'})],new Date(timed),day,zone,'timed')?.occurrenceId).toBe('a');
 });
});
