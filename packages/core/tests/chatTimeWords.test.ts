import {describe,it,expect} from 'vitest';
import {normalizeChatClock,resolveChatTaskDay,normalizeChatDuration} from '../src/planner/chatTimeWords';
describe('explicit human time language',()=>{
 it('normalizes exact 12h, 24h, noon and midnight without guessing',()=>{
  for(const [text,result] of Object.entries({'3 pm':'15:00','3:30PM':'15:30','12 AM':'00:00','12 p.m.':'12:00','01:05 a.m.':'01:05','noon':'12:00','midnight':'00:00','23:49':'23:49'}))expect(normalizeChatClock(text),text).toBe(result);
  for(const text of ['3','13 pm','00 am','12:60pm','15:00 pm','24:00','half past three','around 3','3ish','3:7pm'])expect(normalizeChatClock(text),text).toBeNull();
 });
 it('resolves a named upcoming weekday from the actual profile day, refusing same-day and relative ambiguity',()=>{
  expect(resolveChatTaskDay('on Friday','2026-12-24')).toBe('2026-12-25');
  expect(resolveChatTaskDay('on Monday','2026-12-31')).toBe('2027-01-04');
  expect(resolveChatTaskDay('on Thursday','2026-12-24')).toBeNull();
  expect(resolveChatTaskDay('next Friday','2026-12-24')).toBeNull();
  expect(resolveChatTaskDay('this Friday','2026-12-24')).toBeNull();
  expect(resolveChatTaskDay('Friday','2026-12-24')).toBeNull();
  expect(resolveChatTaskDay('on 2026-02-30','2026-12-24')).toBeNull();
  expect(resolveChatTaskDay('tomorrow','2026-12-31')).toBe('2027-01-01');
 });
 it('supports exact natural whole-minute durations and bounded combined hours',()=>{
  for(const [text,result] of Object.entries({'25 min':25,'an hour':60,'half an hour':30,'1 hour 30 minutes':90,'2 hours and 15 mins':135,'24 hours':1440}))expect(normalizeChatDuration(text),text).toBe(result);
  for(const text of ['about an hour','1.5 hours','0 minutes','25 hours','1 hour 70 minutes','1441 minutes','until later'])expect(normalizeChatDuration(text),text).toBeNull();
 });
});
