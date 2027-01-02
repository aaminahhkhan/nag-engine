import {describe,expect,it} from 'vitest';
import {decodeMixedPlanningWindows,makeMixedPlanningWindow,keepMixedPlanningWindow,keepMixedPlanningWindows,mixedPlanningWindowStatus,mixedPlanningStudyWindow,MAX_MIXED_PLANNING_WINDOWS,validMixedPlanningWindows,accountKeysForDeletion,archiveDeviceKeys} from '../src';
const owner='00000000-0000-4000-8000-000000000123',other='00000000-0000-4000-8000-000000000124';
const scope={owner,today:'2026-12-27',zone:'Asia/Karachi',now:new Date('2026-12-27T10:00:00+05:00')};
const input={owner,day:'2026-12-28',zone:scope.zone,start:'08:00',end:'12:00',rest:15};
const record=makeMixedPlanningWindow(input,'study','window-1',scope)!;
describe('saved mixed planning availability',()=>{
 it('preserves the original free window and priority only, with no work or receipt snapshot',()=>{
  expect(record).toEqual({...input,id:'window-1',createdDay:scope.today,first:'study'});
  expect(decodeMixedPlanningWindows(JSON.stringify({version:1,windows:[record]}),owner)).toEqual([record]);
  expect(mixedPlanningStudyWindow(record,scope)).toEqual({start:'08:15',end:'12:00',dayOffset:1,taskBufferMinutes:5});
  expect(record).not.toHaveProperty('tasks');expect(record).not.toHaveProperty('study');expect(record).not.toHaveProperty('receipt');
 });
 it('resumes after profile midnight by the original absolute date, not yesterday’s offset',()=>{
  const tomorrow={...scope,today:input.day,now:new Date(input.day+'T06:00:00+05:00')};
  expect(mixedPlanningWindowStatus(record,tomorrow)).toBe('available');
  expect(mixedPlanningStudyWindow(record,tomorrow)).toEqual({start:'08:15',end:'12:00',dayOffset:0,taskBufferMinutes:5});
  expect(mixedPlanningWindowStatus(record,{...tomorrow,now:new Date(input.day+'T08:00:00+05:00')})).toBe('started');
  expect(mixedPlanningStudyWindow(record,{...tomorrow,now:new Date(input.day+'T08:00:00+05:00')})).toBeNull();
  expect(mixedPlanningWindowStatus(record,{...tomorrow,now:new Date(input.day+'T12:00:00+05:00')})).toBe('expired');
  expect(mixedPlanningWindowStatus(record,{...scope,zone:'UTC'})).toBe('calendar-changed');
  expect(mixedPlanningWindowStatus(record,{...scope,owner:other})).toBe('invalid');
 });
 it('rejects invalid dates, elapsed clocks, rest that cannot fit and repeated DST',()=>{
  for(const override of [{owner:other},{day:'2026-12-26'},{day:'2027-01-03'},{start:'noon'},{end:'08:00'},{rest:240},{start:'11:50',end:'12:00'},{zone:'UTC'}])expect(makeMixedPlanningWindow({...input,...override},'study','bad',scope)).toBeNull();
  const ny={owner,today:'2026-11-01',zone:'America/New_York',now:new Date('2026-11-01T00:00:00-04:00')};
  expect(makeMixedPlanningWindow({owner,zone:ny.zone,day:ny.today,start:'01:30',end:'03:30',rest:0},'tasks','dst',ny)).toBeNull();
  expect(makeMixedPlanningWindow({...input,day:scope.today,start:'09:59',end:'12:00'},'study','past',scope)).toBeNull();
 });
 it('deduplicates identical windows, preserves other dates and refuses overwrite beyond the cap',()=>{
  const existing=keepMixedPlanningWindow([],record,owner)!;
  expect(keepMixedPlanningWindow(existing,{...record,id:'second',first:'tasks'},owner)).toEqual([{...record,first:'tasks'}]);
  const rows=Array.from({length:MAX_MIXED_PLANNING_WINDOWS},(_,i)=>({...record,id:'window-'+i,start:'0'+(i+1)+':00',end:'09:00'}));
  expect(validMixedPlanningWindows(rows,owner)).toBe(true);
  expect(keepMixedPlanningWindow(rows,{...record,id:'new',start:'09:00',end:'12:00'},owner)).toBeNull();
  expect(keepMixedPlanningWindow(rows,{...rows[0],id:'new',first:'tasks'},owner)?.length).toBe(MAX_MIXED_PLANNING_WINDOWS);
  expect(keepMixedPlanningWindow(existing,{...record,owner:other},owner)).toBeNull();
 });
 it('fails closed on damaged, duplicate and extra content, exports/removes only the owning key',()=>{
  for(const malformed of [{version:2,windows:[record]},{version:1,windows:[record,{...record,id:'other'}]},{version:1,windows:[{...record,private:'not allowed'}]},{version:1,windows:[{...record,owner:other}]}])expect(()=>decodeMixedPlanningWindows(JSON.stringify(malformed),owner)).toThrow();
  const key='@lifequest/mixed-planning-windows/v1/'+owner,foreign='@lifequest/mixed-planning-windows/v1/'+other;
  expect(archiveDeviceKeys(owner,'device-plans',[key,foreign])).toEqual([key]);
  expect(accountKeysForDeletion(owner,[key,foreign])).toEqual([key]);
 });
});

it('keeps a chosen group all-or-nothing, preserving unrelated records and exact matching IDs',()=>{
 const later={...record,id:'window-later',day:'2026-12-29',start:'14:00',end:'17:00'};
 const existing=[record],before=JSON.stringify(existing);
 expect(keepMixedPlanningWindows(existing,[{...record,id:'retry',first:'tasks'},later],owner)).toEqual([{...record,first:'tasks'},later]);
 expect(keepMixedPlanningWindows(existing,[later,{...record,id:'invalid',day:'2026-12-30',owner:other}],owner)).toBeNull();
 expect(keepMixedPlanningWindows(existing,[later,{...later,id:'duplicate'}],owner)).toBeNull();
 const full=Array.from({length:7},(_,i)=>({...record,id:'window-'+i,start:'0'+(i+1)+':00',end:'09:00'}));
 expect(keepMixedPlanningWindows(full,[{...full[0],id:'matching',first:'tasks'},later],owner)).toBeNull();
 expect(full[0].first).toBe('study');expect(JSON.stringify(existing)).toBe(before);
});
