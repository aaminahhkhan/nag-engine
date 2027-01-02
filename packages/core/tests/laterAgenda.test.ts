import {describe,it,expect} from 'vitest';
import {laterAgendaWindow,laterAgendaOffset,laterAgendaClock,parseLaterAgendaPage,verifiedLaterAgendaSeed,type LaterAgendaRow} from '../src/planner/laterAgenda';
const today='2026-12-24',zone='Asia/Karachi',owner='00000000-0000-4000-8000-000000000201';
const range=laterAgendaWindow(today,7)!;
const row=(n:number):LaterAgendaRow=>({id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),task_id:owner,day:range.start,title:'Task '+n,effort:2,important:false,minutes:30,status:'pending',clock:null,at:null});
const payload={owner_id:owner,today,zone,start:range.start,end:range.end,after_day:null,after_id:null,rows:[row(1),row(2)],has_more:false};
describe('later Agenda',()=>{
 it('bounds the exact date window including year rollover and day 365',()=>{
  expect(range).toEqual({start:'2026-12-31',end:'2027-01-29'});
  expect(laterAgendaWindow(today,365)).toEqual({start:'2027-12-24',end:'2027-12-24'});
  expect(laterAgendaOffset(today,'2027-12-24')).toBe(365);
  for(const offset of [6,366,8.5])expect(laterAgendaWindow(today,offset)).toBeNull();
  expect(laterAgendaOffset(today,'2027-02-30')).toBeNull();
 });
 it('refuses stale owner/calendar/cursor, duplicate/unordered or malformed rows and truncated page claims',()=>{
  expect(parseLaterAgendaPage(payload,owner,today,zone,range,null)).toEqual({rows:payload.rows,hasMore:false});
  for(const invalid of [{...payload,owner_id:'other'},{...payload,today:'2026-12-25'},{...payload,zone:'UTC'},{...payload,after_day:range.start},{...payload,rows:[row(2),row(1)]},{...payload,rows:[row(1),row(1)]},{...payload,rows:[{...row(1),day:'2027-12-24'}]},{...payload,has_more:true}])expect(parseLaterAgendaPage(invalid,owner,today,zone,range,null)).toBeNull();
  const page=Array.from({length:20},(_,i)=>row(i+1));
  expect(parseLaterAgendaPage({...payload,rows:page,has_more:true},owner,today,zone,range,null)?.hasMore).toBe(true);
  expect(parseLaterAgendaPage({...payload,after_day:range.start,after_id:row(20).id,rows:[row(21)]},owner,today,zone,range,row(20))?.rows).toEqual([row(21)]);
 });
 it('shows saved local time only when actual instant and date agree',()=>{
  expect(laterAgendaClock(row(1),zone)).toBe('Any time');
  expect(laterAgendaClock({...row(1),clock:'09:30'},zone)).toBe('Time needs review · no alarm');
  expect(laterAgendaClock({...row(1),clock:'09:30',at:range.start+'T04:30:00Z'},zone)).toBe('09:30');
  expect(laterAgendaClock({...row(1),clock:'09:30',at:range.start+'T10:30:00Z'},zone)).toBe('Time needs review · no alarm');
 });
});

describe('exact later day navigation',()=>{
 it('keeps requested day mode inside the 365-day horizon and scopes navigation to owner and calendar',()=>{
  const seed={owner,today,zone,date:'2027-01-29'};
  expect(verifiedLaterAgendaSeed(seed,owner,today,zone)).toBe(36);
  expect(laterAgendaWindow(today,36,true)).toEqual({start:'2027-01-29',end:'2027-01-29'});
  expect(laterAgendaWindow(today,36)).toEqual({start:'2027-01-29',end:'2027-02-27'});
  expect(verifiedLaterAgendaSeed(seed,'other',today,zone)).toBeNull();
  expect(verifiedLaterAgendaSeed(seed,owner,'2026-12-25',zone)).toBeNull();
  expect(verifiedLaterAgendaSeed(seed,owner,today,'UTC')).toBeNull();
  expect(verifiedLaterAgendaSeed({...seed,date:'2028-01-29'},owner,today,zone)).toBeNull();
  expect(verifiedLaterAgendaSeed({...seed,date:'2026-12-25'},owner,today,zone)).toBeNull();
 });
});
