import {describe,it,expect} from 'vitest';
import {readProtectedSchedule,protectedScheduleIntent,type ProtectedTime} from '../src';
const day='2026-12-23',zone='Asia/Karachi',now=Date.parse('2026-12-23T11:00:00Z');
const row:ProtectedTime={id:'tuition',kind:'work',title:'Tuition',day,time:'15:00',minutes:240,days:[1,2,3,4,5],repeatUntil:'2026-12-28'};
const sig={kind:'work' as const,fromDay:day,clock:row.time,minutes:row.minutes,days:row.days!};
const read=(rows:ProtectedTime[],title='tuition')=>readProtectedSchedule(rows,{title},day,zone,now);
describe('named protected schedule read',()=>{
 it('recognizes explicit names, familiar everyday queries, never steals arbitrary exam questions or compound mutations',()=>{
  expect(protectedScheduleIntent('When is my next tuition?')).toEqual({title:'tuition'});
  expect(protectedScheduleIntent('When is my university next?')).toEqual({title:'university'});
  expect(protectedScheduleIntent('Show protected schedule: Evening tuition')).toEqual({title:'Evening tuition'});
  expect(protectedScheduleIntent('When is my next protected window: Evening tuition?')).toEqual({title:'Evening tuition'});
  expect(protectedScheduleIntent('Show protected schedule')).toBe('clarify');
  expect(protectedScheduleIntent('When is my next exam?')).toBeNull();
  expect(protectedScheduleIntent('When is my next tuition and move it?')).toBeNull();
  expect(protectedScheduleIntent('Show protected schedule: Tuition; cancel it')).toBe('clarify');
 });
 it('projects only matching dates through the inclusive term end, with actual move, cancel and currently active',()=>{
  const data={...row,cancelledDates:[{...sig,date:'2026-12-24'}],rescheduledDates:[{...sig,date:'2026-12-25',newClock:'17:00'}]};
  const r=read([data,{...row,id:'other',title:'University'}])!;
  expect(r.matched).toBe(1);expect(r.through).toBe('2027-01-05');
  expect(r.rows.map(x=>[x.date,x.state,x.clock,x.moved,x.startsAt])).toEqual([
   [day,'active','15:00',false,'2026-12-23T10:00:00.000Z'],
   ['2026-12-24','cancelled','15:00',false,null],
   ['2026-12-25','upcoming','17:00',true,'2026-12-25T12:00:00.000Z'],
   ['2026-12-28','upcoming','15:00',false,'2026-12-28T10:00:00.000Z']]);
  expect(read([row],'tuition extra')!.matched).toBe(0);
 });
 it('preserves separate exact same-name series and refuses invalid duplicate IDs or stale day',()=>{
  const r=read([row,{...row,id:'second',title:'TUITION',time:'21:00'}])!;
  expect(r.matched).toBe(2);expect(r.rows.filter(x=>x.date===day).map(x=>x.series)).toEqual([2,1]);
  expect(read([row,row])).toBeNull();
  expect(readProtectedSchedule([row],{title:'Tuition'},'2026-12-24',zone,now)).toBeNull();
 });
 it('keeps a continuing overnight, saved early departure, and pinned exam calendar date without claiming attendance',()=>{
  const overnight:ProtectedTime={id:'night',kind:'work',title:'Tuition',day:'2026-12-22',time:'23:00',minutes:1440};
  const early:ProtectedTime={...row,earlyEnds:[{date:day,kind:'work',clock:row.time,plannedMinutes:240,elapsedMs:30*60000,zone}]};
  const exam:ProtectedTime={id:'exam',kind:'exam',title:'Tuition',day:'2026-12-22',time:'22:00',minutes:60,examZone:'UTC'};
  const r=read([overnight,early,exam])!;
  expect(r.rows.find(x=>x.sourceId==='night')).toMatchObject({date:day,continues:true,state:'active'});
  expect(r.rows.find(x=>x.sourceId==='tuition')).toMatchObject({state:'ended',earlyEnd:true});
  expect(r.rows.find(x=>x.sourceId==='exam')).toMatchObject({date:day,sourceDate:'2026-12-22',sourceZone:'UTC',state:'ended'});
 });
 it('unresolved clock is never assigned an instant or claimed to be upcoming',()=>{
  const r=readProtectedSchedule([row],{title:'Tuition'},day,zone,now,()=>null)!;
  expect(r.rows.every(x=>x.state==='unresolved'&&x.startsAt===null&&x.endsAt===null)).toBe(true);
  const prior:ProtectedTime={...row,id:'prior',day:'2026-12-22',time:'23:00',minutes:240,days:undefined,repeatUntil:undefined};
  expect(readProtectedSchedule([prior],{title:'Tuition'},day,zone,now,()=>null)!.rows[0]).toMatchObject({date:'2026-12-22',state:'unresolved',startsAt:null,endsAt:null});
 });
});
