import {describe,it,expect} from 'vitest';
import {remainingReservedRest,makeRestFollowUp,restFollowUpState} from '../src';
const owner='a',day='2026-12-23',zone='Asia/Karachi',now=Date.parse(day+'T09:00:00+05:00'),min=60_000;
describe('user-confirmed rest follow-up',()=>{
 it('counts down a pinned rest reservation instead of resetting on every new tick',()=>{
  expect(remainingReservedRest(now+10*min,now)).toBe(10);
  expect(remainingReservedRest(now+10*min,now+6*min)).toBe(4);
  expect(remainingReservedRest(now+10*min,now+10*min)).toBe(0);
  expect(remainingReservedRest(now+10*min,now+11*min)).toBe(0);
 });
 it('only accepts a viable remaining window and expires on stale context, deadline or missed cue',()=>{
  const plan=makeRestFollowUp(owner,day,zone,now,now+25*min,now+10*min)!;
  expect(restFollowUpState(plan,owner,day,zone,now+9*min)).toBe('waiting');
  expect(restFollowUpState(plan,owner,day,zone,now+10*min)).toBe('ready');
  expect(restFollowUpState(plan,owner,day,zone,now+13*min)).toBe('expired');
  expect(restFollowUpState(plan,'b',day,zone,now+10*min)).toBe('expired');
  expect(restFollowUpState(plan,owner,'2026-12-24',zone,now+10*min)).toBe('expired');
  expect(restFollowUpState(plan,owner,day,'UTC',now+10*min)).toBe('expired');
  expect(makeRestFollowUp(owner,day,zone,now,now+10*min,now+8*min)).toBeNull();
  expect(makeRestFollowUp(owner,day,zone,now,now+30*min,now)).toBeNull();
 });
});
