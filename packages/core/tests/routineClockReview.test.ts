import {describe,it,expect} from 'vitest';
import {reviewRoutineClocks,buildProfileTimezoneImpact,type CloudTimezoneReview} from '../src';
describe('reviewed routine clock',()=>{
 it('starts tomorrow, not today, and shows missing DST clock without fabricating an alarm',()=>{
  expect(reviewRoutineClocks('2027-03-13',[7],'02:30','America/New_York')).toEqual([{day:'2027-03-14',clock:'02:30',available:false}]);
  expect(reviewRoutineClocks('2027-03-14',[7],'09:00','America/New_York')).toEqual([{day:'2027-03-21',clock:'09:00',available:true}]);
  expect(reviewRoutineClocks('2027-03-13',[7],'','America/New_York')).toEqual([{day:'2027-03-14',clock:null,available:true}]);
 });
 it('keeps an individual repaired instant distinct from the series and never calls a missing planned clock untimed',()=>{
  const snapshot:CloudTimezoneReview={owner:'a',profileZone:'America/New_York',targetZone:'UTC',checkedAt:'2027-03-13T12:00:00Z',oldDay:'2027-03-13',targetDay:'2027-03-13',reviewRevision:'a'.repeat(32),complete:true,pendingCount:2,routineCount:1,settledCount:0,savedPrayerCount:0,prayersEnabled:false,prayerLocationConfigured:false,quietStart:null,quietEnd:null,
   pending:[{id:'repair',taskId:'r',title:'One repair',day:'2027-03-14',scheduledAt:'2027-03-14T13:00:00Z',minutes:20,plannedClock:'09:00:00',routineOverride:true},
    {id:'unresolved',taskId:'u',title:'Needs review',day:'2027-03-14',scheduledAt:null,minutes:20,plannedClock:'02:30:00'}],
   routines:[{id:'r',title:'Weekly reading',clock:'02:30:00',minutes:20,days:[7],createdAt:'2027-01-01T00:00:00Z'}]};
  const impact=buildProfileTimezoneImpact(snapshot,{ready:true,projects:[],protectedTimes:[],medication:{version:1,reminders:[],records:[]}});
  expect(impact.rows.find(r=>r.id==='repair')?.effect).toBe('clock-display');
  expect(impact.rows.find(r=>r.id==='unresolved')?.effect).toBe('needs-review');
  expect(impact.rows.find(r=>r.id==='r')?.detail).not.toContain('Missing or repeated');
 });
});
