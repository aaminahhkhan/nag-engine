import {describe,it,expect} from 'vitest';
import {computeProtectedReminderPlan,parseProtectedReminderTarget,resolveProtectedReminder,diffProtectedReminders,validProtectedTime,type ProtectedTime} from '../src';
const zone='Asia/Karachi',day='2026-12-23',now=new Date(day+'T11:00Z');
const water:ProtectedTime={id:'water',kind:'hydration',title:'Private water break',day,time:'16:05',minutes:5,days:[1,3,5],reminderEnabled:true};
describe('optional protected window reminders',()=>{
 it('keeps default quiet and projects only explicit selected days with no old alerts',()=>{
  expect(computeProtectedReminderPlan([{...water,reminderEnabled:undefined}], 'owner',now,{enabled:true,timeZone:zone}).items).toEqual([]);
  expect(computeProtectedReminderPlan([water],'owner',now,{enabled:false,timeZone:zone}).items).toEqual([]);
  const p=computeProtectedReminderPlan([water],'owner',now,{enabled:true,timeZone:zone});
  expect(p.items.map(i=>i.target.day)).toEqual(['2026-12-23','2026-12-25','2026-12-28']);
  expect(p.items[0].at.toISOString()).toBe('2026-12-23T11:05:00.000Z');
  expect(JSON.stringify(p.items)).not.toContain(water.title);
  expect(computeProtectedReminderPlan([water],'owner',now,{enabled:true,timeZone:zone,quietStart:'16:00',quietEnd:'17:00'}).quietCount).toBe(3);
  expect(validProtectedTime({...water,kind:'sleep'})).toBe(false);
 });
 it('handles unresolved clocks and bounded queue without silently guessing',()=>{
  const repeat={...water,day:'2026-11-01',days:undefined,time:'01:30'};
  expect(computeProtectedReminderPlan([repeat],'owner',new Date('2026-11-01T04:00Z'),{enabled:true,timeZone:'America/New_York'})).toMatchObject({items:[],unresolvedCount:1});
  const busy=Array.from({length:20},(_,i)=>({...water,id:'water-'+i,days:undefined}));
  expect(computeProtectedReminderPlan(busy,'owner',now,{enabled:true,timeZone:zone})).toMatchObject({items:expect.any(Array),overflowCount:6});
 });
 it('exact owner/zone/clock/window review and no stale navigation, separate queue',()=>{
  const p=computeProtectedReminderPlan([water],'owner',now,{enabled:true,timeZone:zone}),item=p.items[0],target=item.target,after=new Date(target.atMs+1000);
  expect(parseProtectedReminderTarget({...target,kind:'protected-reminder'})).toEqual(target);
  expect(resolveProtectedReminder([water],target,'owner',zone,after)).toEqual(water);
  for(const row of [{...water,reminderEnabled:false},{...water,time:'17:00'},{...water,days:[5]}])expect(resolveProtectedReminder([row],target,'owner',zone,after)).toBeNull();
  expect(resolveProtectedReminder([water],target,'other',zone,after)).toBeNull();
  expect(resolveProtectedReminder([water],target,'owner','UTC',after)).toBeNull();
  expect(resolveProtectedReminder([water],target,'owner',zone,new Date(target.atMs+86400001))).toBeNull();
  expect(diffProtectedReminders([item.id,'lq-study:keep','lq-med:keep'],[])).toEqual({cancel:[item.id],schedule:[]});
 });
});
