import {describe,expect,it} from 'vitest';
import {ISO_WEEKDAYS,normalizeRoutineDays,readRoutineDays,routineDaysLabel} from '../src/planner/routineDays';
describe('routine days',()=>{
 it('normalizes ISO weekdays without treating Sunday as zero',()=>{
   expect(normalizeRoutineDays([7,3,1,3])).toEqual([1,3,7]);
   expect(readRoutineDays({days:[1,2,3,4,5,6,7]})).toEqual([...ISO_WEEKDAYS]);
 });
 it('rejects invalid or empty selections instead of silently scheduling daily',()=>{
   for(const bad of [[],null,[0],[8],['1'],[1.5],[null],{},[1,2,3,4,5,6,7,7]])expect(normalizeRoutineDays(bad)).toBeNull();
   expect(readRoutineDays({days:['1']})).toBeNull();
 });
 it('uses readable daily, weekday, weekend and custom summaries',()=>{
  expect(routineDaysLabel(ISO_WEEKDAYS)).toBe('Every day');
  expect(routineDaysLabel([1,2,3,4,5])).toBe('Weekdays');
  expect(routineDaysLabel([6,7])).toBe('Weekends');
  expect(routineDaysLabel([1,3,5])).toBe('Mon · Wed · Fri');
 });
});
