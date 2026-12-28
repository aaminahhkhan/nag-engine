import {describe,expect,it} from 'vitest';
import {createMedicationReminder,decodeMedicationStore,emptyMedicationStore,recordMedicationOutcome,
 replaceMedicationReminder,medicationReminderStatus,resolveMedicationTargetAt,setMedicationReminderActive,
 computeMedicationNotificationSchedules,diffMedicationNotificationSchedules} from '../src/planner/medication';

const first={name:'Sample label',dose:'as written',unit:'sample unit',source:'Old fictional label',instructions:'Old written instructions',times:['09:00','21:00'],startDate:'2026-12-22',endDate:null};
const authored={...first,dose:'new written value',instructions:'New written instructions',source:'New fictional label',times:['18:00'],startDate:'2026-12-23'};
const zone='Asia/Karachi',now=new Date('2026-12-23T05:00:00Z');
function fixture(){
 const original=createMedicationReminder(first,'old','2026-12-22T01:00:00Z',zone),other=createMedicationReminder({...first,name:'Other label'},'other','2026-12-22T01:00:00Z',zone);
 const before=recordMedicationOutcome({...emptyMedicationStore(),reminders:[original,other]},{
  id:'entry',reminderId:'old',scheduledDate:'2026-12-23',scheduledTime:'09:00',outcome:'not_sure',recordedAt:'2026-12-23T04:05:00Z'});
 return {original,other,before};
}
describe('explicitly replaced private reminder',()=>{
 it('preserves the original instructions and records, only retires the exact source, and cancels its scheduled alerts',()=>{
  const {original,other,before}=fixture();
  const next=replaceMedicationReminder(before,original,authored,'new',zone,now,'UTC');
  expect(next.reminders[0]).toEqual({...original,active:false,replacedBy:'new',retiredAt:now.toISOString()});
  expect(next.reminders[1]).toBe(other);
  expect(next.reminders[2]).toMatchObject({...authored,id:'new',active:true,timeZone:zone,createdAt:now.toISOString()});
  expect(next.records).toBe(before.records);expect(before.reminders[0]).toBe(original);
  expect(medicationReminderStatus(next.reminders[0],'2026-12-23')).toBe('replaced');
  const alerts=computeMedicationNotificationSchedules(before,'UTC',now,2),after=computeMedicationNotificationSchedules(next,'UTC',now,2);
  expect(after.every(a=>a.reminderId!=='old')).toBe(true);
  expect(after.some(a=>a.reminderId==='new'&&a.scheduledTime==='18:00')).toBe(true);
  const diff=diffMedicationNotificationSchedules(alerts.map(a=>({id:a.id,triggerMs:a.triggerTime.getTime()})),after);
  expect(diff.toCancel).toEqual(alerts.filter(a=>a.reminderId==='old').map(a=>a.id));
  expect(diff.toSchedule.every(a=>a.reminderId==='new')).toBe(true);
  expect(decodeMedicationStore(JSON.stringify(next))).toEqual(next);
  expect(()=>setMedicationReminderActive(next,'old',true,'2026-12-23')).toThrow();
 });
 it('allows only corrections of exact recorded slots on a retired schedule, never stale new intake or a snooze',()=>{
  const {original,before}=fixture(),next=replaceMedicationReminder(before,original,authored,'new',zone,now,zone);
  const old={reminderId:'old',scheduledDate:'2026-12-23',scheduledTime:'09:00'};
  expect(resolveMedicationTargetAt(next,old,now,zone)?.canSnooze).toBe(false);
  expect(resolveMedicationTargetAt(next,{...old,scheduledTime:'21:00'},new Date('2026-12-23T18:00Z'),zone)).toBeNull();
  expect(()=>recordMedicationOutcome(next,{id:'bad',...old,scheduledTime:'21:00',outcome:'taken',recordedAt:now.toISOString()})).toThrow();
  expect(()=>recordMedicationOutcome(next,{id:'snooze',...old,outcome:'snoozed',recordedAt:now.toISOString(),correctionOf:'entry'})).toThrow();
  const corrected=recordMedicationOutcome(next,{id:'correction',...old,outcome:'skipped',recordedAt:now.toISOString(),correctionOf:'entry'});
  expect(corrected.records[0]).toBe(before.records[0]);expect(corrected.records[1].correctionOf).toBe('entry');
  expect(()=>recordMedicationOutcome(corrected,{id:'stale',...old,outcome:'taken',recordedAt:now.toISOString(),correctionOf:'entry'})).toThrow();
 });
 it('refuses a replacement alert at the exact same instant as an already recorded original slot',()=>{
  const {original,before}=fixture();
  const recorded=recordMedicationOutcome(before,{id:'early-existing',reminderId:'old',scheduledDate:'2026-12-23',scheduledTime:'21:00',outcome:'not_sure',recordedAt:now.toISOString()});
  expect(()=>replaceMedicationReminder(recorded,original,{...authored,times:['16:00']},'different-zone','UTC',now,zone)).toThrow(/already recorded original slot/);
  expect(recorded.reminders[0]).toBe(original);
  expect(recorded.records).toHaveLength(2);
 });
 it('refuses stale source, duplicate ids, elapsed or ambiguous first-day clocks, missing source, and backdated replacements',()=>{
  const {original,before}=fixture();
  const replace=(input=authored,id='new',z=zone,time=now,expected=original)=>replaceMedicationReminder(before,expected,input,id,z,time,zone);
  expect(()=>replace(authored,'other')).toThrow();
  expect(()=>replace(authored,'new',zone,now,{...original,source:'changed'})).toThrow();
  expect(()=>replace({...authored,source:''})).toThrow();
  expect(()=>replace({...authored,startDate:'2026-12-22'})).toThrow();
  expect(()=>replace({...authored,times:['09:00']})).toThrow(/upcoming/);
  expect(()=>replace({...authored,startDate:'2027-03-14',times:['02:30']},'new','America/New_York')).toThrow(/unique/);
  const next=replace();expect(()=>replaceMedicationReminder(next,original,authored,'again',zone,now,zone)).toThrow();
  expect(()=>decodeMedicationStore(JSON.stringify({...next,reminders:[{...next.reminders[0],active:true},...next.reminders.slice(1)]}))).toThrow();
  expect(()=>decodeMedicationStore(JSON.stringify({...next,reminders:[{...next.reminders[0],replacedBy:'missing'},...next.reminders.slice(1)]}))).toThrow();
 });
});
