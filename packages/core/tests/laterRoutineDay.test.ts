import {describe,it,expect} from 'vitest';
import {parseLaterRoutineDay,parseLaterRoutineContinuations,parseLaterOneOffContinuations,laterRoutineEnd,laterRoutineClock,type LaterRoutineRow} from '../src/planner/laterRoutineDay';
const today='2026-12-24',day='2027-01-01',zone='Asia/Karachi',owner='00000000-0000-4000-8000-000000000071';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(n:number):LaterRoutineRow=>({task_id:id(n),day,title:'Routine '+n,effort:3,important:false,minutes:25,kind:'plan',occurrence_id:null,status:null,clock:'09:00',at:day+'T04:00:00Z'});
const fingerprint='a'.repeat(32);
const base={owner_id:owner,today,zone,day,after_id:null,rows:[row(1)],has_more:false,unresolved:0,fingerprint};
const parse=(r:unknown,after:null|{id:string;fingerprint:string}=null)=>parseLaterRoutineDay(r,owner,today,zone,day,after);
describe('exact future routine readback',()=>{
 it('preserves only explicit planned vs actual saved status',()=>{
  expect(parse(base)?.rows).toEqual([row(1)]);
  const saved={...row(2),kind:'exception',status:'pending',occurrence_id:id(300)};
  expect(parse({...base,rows:[row(1),saved]})?.rows[1]).toEqual(saved);
  for(const bad of [{...row(1),status:'pending'},{...row(1),occurrence_id:id(4)},{...row(1),kind:'saved'},{...row(1),kind:'unknown'},{...row(1),clock:null}])
   expect(parse({...base,rows:[bad]})).toBeNull();
 });
 it('refuses wrong owner, day, zone and malformed cursor pages',()=>{
  for(const patch of [{owner_id:id(3)},{today:day},{zone:'UTC'},{day:'2027-01-02'},{fingerprint:'bad'},{unresolved:-1},{has_more:true},{rows:[row(1),row(1)]},{rows:[row(2),row(1)]}])
   expect(parse({...base,...patch})).toBeNull();
  expect(parse({...base,after_id:id(1),rows:[row(2)]},{id:id(1),fingerprint})?.rows.length).toBe(1);
  expect(parse({...base,after_id:id(1),rows:[row(2)],fingerprint:'b'.repeat(32)},{id:id(1),fingerprint})).toBeNull();
 });
 it('shows exact local time only, never guesses a missing or conflicting clock',()=>{
  expect(laterRoutineClock(row(1),zone)).toBe('09:00');
  expect(laterRoutineClock({...row(1),at:null},zone)).toBe('Time needs review · no alarm');
  expect(laterRoutineClock({...row(1),clock:'24:00',at:null},zone)).toBe('Time needs review · no alarm');
  expect(laterRoutineClock({...row(1),clock:null,at:null},zone)).toBe('Any time');
  expect(laterRoutineClock({...row(1),at:day+'T09:00:00Z'},zone)).toBe('Time needs review · no alarm');
 });
});

describe('earlier routine windows',()=>{
 const prev='2026-12-31',cross={...row(1),day:prev,clock:'23:30',at:prev+'T18:30:00Z',minutes:90,end_at:prev+'T20:00:00Z'};
 const payload={...base,after_day:null,rows:[cross]};
 const read=(r:unknown,after:null|{day:string;id:string;fingerprint:string}=null)=>parseLaterRoutineContinuations(r,owner,today,zone,day,after);
 it('uses the actual earlier date and duration, not a guessed new task',()=>{
  expect(read(payload)?.rows).toEqual([cross]);
  expect(laterRoutineEnd(cross,zone)).toEqual({day,clock:'01:00'});
  for(const bad of [{...cross,end_at:prev+'T19:30:00Z'},{...cross,minutes:30,end_at:prev+'T19:00:00Z'},{...cross,day},{...cross,clock:'22:00'},{...cross,at:null},{...cross,minutes:null},{...cross,kind:'saved',occurrence_id:id(87),status:'skipped'}])
   expect(read({...payload,rows:[bad]})).toBeNull();
 });
 it('only accepts an actual saved one-off occurrence, not a routine projection',()=>{
  const actual={...cross,kind:'saved',status:'pending',occurrence_id:id(88)};
  const readOne=(r:unknown)=>parseLaterOneOffContinuations(r,owner,today,zone,day,null);
  expect(readOne({...payload,rows:[actual]})?.rows).toEqual([actual]);
  expect(readOne(payload)).toBeNull();
  expect(readOne({...payload,rows:[{...actual,status:'skipped'}]})).toBeNull();
 });
 it('uses a date and ID cursor and rejects cross-account or stale pages',()=>{
  const next={...cross,task_id:id(2)};
  expect(read({...payload,rows:[cross,next]})?.rows).toHaveLength(2);
  expect(read({...payload,rows:[cross,cross]})).toBeNull();
  expect(read({...payload,owner_id:id(4)})).toBeNull();
  const cursor={day:prev,id:cross.task_id,fingerprint};
  expect(read({...payload,after_day:prev,after_id:cross.task_id,rows:[next]},cursor)?.rows).toEqual([next]);
  expect(read({...payload,after_day:prev,after_id:cross.task_id,rows:[next],fingerprint:'b'.repeat(32)},cursor)).toBeNull();
 });
 it('includes a two-date carry over a short DST day and rejects a non-crossing end',()=>{
  const d='2027-03-15',z='America/New_York',old='2027-03-13';
  // 23:45 EST + 24 elapsed hours = 00:45 EDT on the 15th.
  const two={...row(1),day:old,clock:'23:45',at:'2027-03-14T04:45:00Z',end_at:'2027-03-15T04:45:00Z',minutes:1440};
  const readDST=(r:unknown)=>parseLaterRoutineContinuations(r,owner,today,z,d,null);
  expect(readDST({...payload,day:d,zone:z,rows:[two]})?.rows).toEqual([two]);
  expect(laterRoutineEnd(two,z)).toEqual({day:d,clock:'00:45'});
  expect(readDST({...payload,day:d,zone:z,rows:[{...two,end_at:'2027-03-15T04:00:00Z',minutes:1395}]})).toBeNull();
 });
});
