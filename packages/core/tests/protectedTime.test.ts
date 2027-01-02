import {describe,it,expect} from 'vitest';
import {endProtectedRepeatsAfter,protectedTimeBlocks,laterProtectedDay,protectedOccurrence,applyReviewedProtectedTime,decodeProtectedTimes,validProtectedTime,unresolvedProtectedTimes,type ProtectedTime,agendaTimeline,chooseFreeTimeTask,previewAgendaDay,archiveDeviceKeys,accountKeysForDeletion} from '../src';
const zone='Asia/Karachi',now=new Date('2026-12-23T11:00Z'),today='2026-12-23';
const rest:ProtectedTime={id:'rest-1',kind:'rest',title:'Rest after class',day:today,time:'16:05',minutes:55};
describe('protected personal time',()=>{
 it('uses exact profile wall time and refuses invalid/repeated times instead of inventing them',()=>{
  expect(protectedOccurrence(rest,zone)).toMatchObject({startsAt:'2026-12-23T11:05:00.000Z',endsAt:'2026-12-23T12:00:00.000Z'});
  expect(protectedOccurrence({...rest,day:'2026-11-01',time:'01:30'},'America/New_York')).toBeNull();
  expect(protectedOccurrence({...rest,day:'2026-03-08',time:'02:30'},'America/New_York')).toBeNull();
  expect(validProtectedTime({...rest,minutes:0})).toBe(false);
  expect(unresolvedProtectedTimes([{...rest,day:'2026-11-01',time:'01:30'}],'2026-11-01','America/New_York')).toHaveLength(1);
 });
 it('protects free-time, full day and timeline without converting windows into tasks or rewards',()=>{
  const task={id:'task',task_id:'task',title:'Review lecture',kind:'one_off' as const,status:'pending' as const,important:false,effort:2,duration_min:15,scheduled_at:null,occurrence_date:today,xp_awarded:0,coins_awarded:0};
  const blocks=protectedTimeBlocks([rest],now,zone);
  expect(chooseFreeTimeTask([task],now,new Date('2026-12-23T11:25Z'),{commitments:blocks,timeZone:zone}).kind).toBe('next_commitment');
  const preview=previewAgendaDay([task],now,zone,0,blocks);
  expect(preview.slots.find(slot=>slot.fixed)).toMatchObject({title:rest.title,domain:'rest'});
  expect(preview.slots.find(slot=>slot.id==='task')?.startAt).toBe('2026-12-23T12:10:00.000Z');
  const timeline=agendaTimeline([task],[],[],today,zone,[rest]);
  expect(timeline.find(row=>row.source==='personal')).toMatchObject({title:rest.title,time:'16:05',endTime:'17:00',protectedId:rest.id});
  expect(task.xp_awarded).toBe(0);
 });
 it('retains windows crossing midnight and excludes fully ended previous-day slots',()=>{
  const night={...rest,day:'2026-12-22',time:'23:30',minutes:480,kind:'sleep' as const,title:'Sleep'};
  const query=new Date('2026-12-22T20:00Z');
  expect(protectedTimeBlocks([night],query,zone)).toHaveLength(1);
  const timeline=agendaTimeline([],[],[],'2026-12-23',zone,[night]);
  expect(timeline[0]).toMatchObject({day:'2026-12-23',time:'00:00',endTime:'07:30'});
  expect(protectedTimeBlocks([night],now,zone)).toEqual([]);
 });
 it('projects a selected weekday series into the rolling horizon, only from its start date',()=>{
   const recurring={...rest,days:[1,3,5]};
   const blocks=protectedTimeBlocks([recurring],now,zone);
   expect(blocks.map(b=>b.starts_at.slice(0,10))).toEqual(['2026-12-23','2026-12-25','2026-12-28','2026-12-30']);
   const rows=agendaTimeline([],[],[],today,zone,[recurring]);
   expect(rows.map(row=>row.day)).toEqual(['2026-12-23','2026-12-25','2026-12-28']);
   expect(new Set(rows.map(row=>row.key)).size).toBe(rows.length);
   expect(validProtectedTime({...recurring,days:[]})).toBe(false);
   expect(validProtectedTime({...recurring,days:[1,1]})).toBe(false);
   expect(protectedOccurrence({...recurring,day:'2026-12-24'},zone)?.date).toBe('2026-12-25');
 });
 it('preserves malformed storage and registers records for both privacy export and deletion',()=>{
  expect(decodeProtectedTimes(null)).toEqual([]);
  expect(decodeProtectedTimes(JSON.stringify({version:1,entries:[rest]}))).toEqual([rest]);
  expect(()=>decodeProtectedTimes('{broken')).toThrow();
  expect(()=>decodeProtectedTimes(JSON.stringify({version:1,entries:[rest,rest]}))).toThrow();
  const owner='00000000-0000-4000-8000-000000000071',key='@lifequest/protected-time/v1/'+owner;
  expect(archiveDeviceKeys(owner,'device-plans',[key])).toEqual([key]);
  expect(accountKeysForDeletion(owner,[key])).toEqual([key]);
 });
});

it('applies only an exactly reviewed protected window and preserves concurrent edits',()=>{
 const original=[rest],changed=[{...rest,title:'Changed in other window'}];
 expect(applyReviewedProtectedTime(original,rest,{...rest,time:'17:00'})).toEqual([{...rest,time:'17:00'}]);
 expect(applyReviewedProtectedTime(changed,rest,{...rest,time:'17:00'})).toBeNull();
 expect(applyReviewedProtectedTime(changed,rest,null)).toBeNull();
 expect(applyReviewedProtectedTime(original,rest,null)).toEqual([]);
 expect(applyReviewedProtectedTime(original,null,rest)).toBeNull();
 expect(applyReviewedProtectedTime(original,rest,{...rest,id:'different'})).toBeNull();
});

describe('long-horizon protected time',()=>{
 it('only projects explicitly saved repeats and a continuing prior date, never future or unrelated windows',()=>{
  const friday={...rest,id:'friday',day:'2026-12-25',days:[5]};
  const night:ProtectedTime={...rest,id:'night',day:'2026-12-31',time:'23:00',minutes:480,kind:'sleep'};
  const tomorrow={...rest,id:'later',day:'2027-01-02'};
  const day=laterProtectedDay([friday,night,tomorrow],'2027-01-01',zone);
  expect(day.map(x=>x.id)).toEqual(['night:2026-12-31','friday:2027-01-01']);
  expect(day[0]).toMatchObject({continues:true,endsLater:false,endsAt:'2027-01-01T02:00:00.000Z'});
  expect(day[1]).toMatchObject({recurring:true,continues:false});
  expect(laterProtectedDay([friday,night,tomorrow],'2027-01-02',zone).map(x=>x.id)).toEqual(['later:2027-01-02']);
 });
 it('keeps a 24-hour window across a spring-forward day even when it began two date labels earlier',()=>{
  const sleep:ProtectedTime={...rest,day:'2027-03-13',time:'23:30',minutes:1440,kind:'sleep'};
  expect(laterProtectedDay([sleep],'2027-03-15','America/New_York')).toMatchObject([{date:'2027-03-13',continues:true,endsAt:'2027-03-15T04:30:00.000Z'}]);
 });
 it('shows an unresolved selected clock without claiming an actual time or an empty date',()=>{
  const spring={...rest,day:'2027-03-14',time:'02:30'};
  expect(laterProtectedDay([spring],spring.day,'America/New_York')).toMatchObject([{startsAt:null,endsAt:null,date:spring.day}]);
  expect(laterProtectedDay([spring],spring.day,'not/a-zone')).toEqual([]);
 });
});

 describe('reviewed end of protected repeating windows',()=>{
  it('keeps the selected end date, current overnight continuation and original exception bytes',()=>{
   const row:ProtectedTime={id:'night-rest',kind:'sleep',title:'Night rest',day:'2026-12-21',time:'22:00',minutes:480,days:[1,2,3,4,5],cancelledDates:[{date:'2026-12-22',kind:'sleep',fromDay:'2026-12-21',clock:'22:00',minutes:480,days:[1,2,3,4,5]}],rescheduledDates:[{date:'2026-12-24',kind:'sleep',fromDay:'2026-12-21',clock:'22:00',minutes:480,days:[1,2,3,4,5],newClock:'23:00'}]};
   const end=endProtectedRepeatsAfter(row,today)!;expect(end).toEqual({...row,repeatUntil:today});expect(protectedOccurrence(end,zone,'2026-12-22')).toBeNull();expect(protectedOccurrence(end,zone,today)?.endsAt).toBe('2026-12-24T01:00:00.000Z');expect(protectedOccurrence(end,zone,'2026-12-24')).toBeNull();expect(laterProtectedDay([end],'2026-12-24',zone).map(x=>x.id)).toEqual(['night-rest:2026-12-23']);
   expect(applyReviewedProtectedTime([row],row,end)).toEqual([end]);expect(applyReviewedProtectedTime([{...row,time:'21:00'}],row,end)).toBeNull();expect(endProtectedRepeatsAfter(end,today)).toBeNull();
  });
  it('never ends a one-off, future-only series, already-ended row or a non-selected last-date with no future start',()=>{
   expect(endProtectedRepeatsAfter(rest,today)).toBeNull();expect(endProtectedRepeatsAfter({...rest,days:[4],day:today},today)).toBeNull();expect(endProtectedRepeatsAfter({...rest,day:'2026-12-24',days:[4]},today)).toBeNull();expect(endProtectedRepeatsAfter({...rest,day:'2026-12-21',days:[1],repeatUntil:'2026-12-25'},today)).toBeNull();expect(endProtectedRepeatsAfter({...rest,days:[3,4],repeatUntil:today},today)).toBeNull();expect(endProtectedRepeatsAfter({...rest,days:[3,4]},'bad-date')).toBeNull();
  });
  it('can end on a non-repeat day while preserving all earlier starts and saved alert flags',()=>{
   const row:ProtectedTime={...rest,kind:'meal',day:'2026-12-21',days:[1,4],reminderEnabled:true};const end=endProtectedRepeatsAfter(row,today)!;expect(end).toEqual({...row,repeatUntil:today});expect(protectedOccurrence(end,zone,'2026-12-21')).not.toBeNull();expect(protectedOccurrence(end,zone,today)).toBeNull();expect(protectedOccurrence(end,zone,'2026-12-24')).toBeNull();
  });
 });
