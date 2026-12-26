import {describe,it,expect} from 'vitest';
import {parseLaterRoutineDay,laterRoutineClock,type LaterRoutineRow} from '../src/planner/laterRoutineDay';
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
