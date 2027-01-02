import {describe,it,expect} from 'vitest';
import {appendMedicationReminder,createMedicationReminder,emptyMedicationStore,decodeMedicationStore,validateMedicationInput,medicationOccursOn,firstMedicationDate,medicationRepeatLabel,activeMedicationReminders,resolveMedicationTarget,recordMedicationOutcome,reviewMedicationSchedule,diffMedicationNotificationSchedules,replaceMedicationReminder,privateReminderPlanning,laterPrivateReminderDay,parseChatPrivateReminder,privateReminderHistoryDraft,type MedicationInput} from '../src';
const zone='Asia/Karachi',start='2026-12-23',created='2026-12-23T00:00:00Z';
const input:MedicationInput={name:'Fictional sample',dose:'written',unit:'sample',instructions:'',source:'fictional label',times:['09:00','19:00'],startDate:start,endDate:null};
const reminder=(extra:Partial<MedicationInput>={},id='week')=>createMedicationReminder({...input,...extra},id,created,zone);
describe('explicit private reminder weekdays',()=>{
 it('validates weekday ranges, canonical order and dates; older stores remain daily',()=>{
  expect(validateMedicationInput({...input,days:[5,1,3]})).toEqual({value:{...input,days:[1,3,5]}});
  for(const days of [[],[1,1],[-1],[7],[1.5],['1'],null])expect(validateMedicationInput({...input,days:days as number[] })).toHaveProperty('error');
  expect(validateMedicationInput({...input,endDate:start,days:[1]})).toHaveProperty('error');
  const daily=appendMedicationReminder(emptyMedicationStore(),reminder({},'daily'));
  expect(daily.version).toBe(1);expect(decodeMedicationStore(JSON.stringify(daily))).toEqual(daily);
  const weekly=appendMedicationReminder(daily,reminder({days:[1,5]}));
  expect(weekly.version).toBe(2);expect(decodeMedicationStore(JSON.stringify(weekly))).toEqual(weekly);
  expect(()=>decodeMedicationStore(JSON.stringify({...weekly,version:1}))).toThrow();
  expect(()=>decodeMedicationStore(JSON.stringify({...weekly,reminders:[daily.reminders[0],{...weekly.reminders[1],days:[5,1]}]}))).toThrow();
  expect(medicationRepeatLabel(weekly.reminders[1])).toBe('Mon, Fri');expect(firstMedicationDate(weekly.reminders[1])).toBe('2026-12-25');
  expect(medicationOccursOn(weekly.reminders[1],'2026-12-24')).toBe(false);
  expect(firstMedicationDate({...input,days:[1],endDate:'not-a-date'})).toBeNull();
  const spring=(days:number[])=>appendMedicationReminder(emptyMedicationStore(),createMedicationReminder({...input,startDate:'2026-03-07',endDate:'2026-03-09',times:['02:30'],days},'spring',created,'America/Los_Angeles'));
  const beforeSpring=new Date('2026-03-07T08:00:00Z');
  expect(reviewMedicationSchedule(spring([1]),'UTC',beforeSpring,3).clockGaps).toEqual([]);
  expect(reviewMedicationSchedule(spring([0]),'UTC',beforeSpring,3).clockGaps).toHaveLength(1);
  expect(reviewMedicationSchedule(spring([0]),'UTC',beforeSpring,3).items).toEqual([]);
 });
 it('does not post or retain wrong-day alarms, and only exact scheduled slots are reviewable',()=>{
  const r=reminder({days:[1,3,5]}),s=appendMedicationReminder(emptyMedicationStore(),r);
  const now=new Date('2026-12-23T01:00Z'),review=reviewMedicationSchedule(s,zone,now,7);
  expect(review.items.map(i=>i.scheduledDate)).toEqual(['2026-12-23','2026-12-23','2026-12-25','2026-12-25','2026-12-28','2026-12-28']);
  const stale={id:'lq-med:week:2026-12-24:0900',triggerMs:Date.parse('2026-12-24T04:00Z')};
  expect(diffMedicationNotificationSchedules([stale],review.items).toCancel).toEqual([stale.id]);
  expect(activeMedicationReminders(s,'2026-12-24')).toEqual([]);expect(activeMedicationReminders(s,'2026-12-25')).toEqual([r]);
  const target={reminderId:r.id,scheduledDate:'2026-12-24',scheduledTime:'09:00'};
  expect(resolveMedicationTarget(s,target,'2026-12-25')).toBeNull();
  const outcome={...target,id:'made-up',outcome:'not_sure' as const,recordedAt:'2026-12-25T04:00Z'};
  expect(()=>recordMedicationOutcome(s,outcome)).toThrow();
  const valid=recordMedicationOutcome(s,{...outcome,scheduledDate:'2026-12-23'});
  expect(resolveMedicationTarget(valid,{...target,scheduledDate:'2026-12-23'},'2026-12-25')?.canSnooze).toBe(false);
  expect(()=>decodeMedicationStore(JSON.stringify({...s,records:[{...outcome,correctionOf:null}]}))).toThrow();
 });
 it('keeps weekday in source zone across the date line and private planning, with no content',()=>{
  const r=createMedicationReminder({...input,startDate:'2026-12-21',days:[1],times:['23:45']},'west',created,'Etc/GMT+12');
  const s=appendMedicationReminder(emptyMedicationStore(),r),plan=privateReminderPlanning(s,'2026-12-23','Pacific/Kiritimati');
  expect(plan.points.map(p=>p.starts_at)).toEqual(['2026-12-22T11:45:00.000Z']);
  expect(JSON.stringify(plan)).not.toMatch(/Fictional sample|fictional label|west/);
  expect(laterPrivateReminderDay(s,'2026-12-23','2026-12-30','Pacific/Kiritimati')?.clocks).toEqual(['01:45']);
  expect(laterPrivateReminderDay(s,'2026-12-23','2026-12-31','Pacific/Kiritimati')?.clocks).toEqual([]);
 });
 it('uses first actual date when replacing, not an excluded elapsed time, keeps source history',()=>{
  const old=reminder({},'old'),s=appendMedicationReminder(emptyMedicationStore(),old);
  const replaced=replaceMedicationReminder(s,old,{...input,days:[5],times:['09:00']},'new',zone,new Date('2026-12-23T11:00Z'),zone);
  expect(replaced.version).toBe(2);expect(replaced.reminders[0].replacedBy).toBe('new');
  expect(firstMedicationDate(replaced.reminders[1])).toBe('2026-12-25');
  expect(()=>replaceMedicationReminder(s,old,{...input,days:[3],times:['09:00']},'new',zone,new Date('2026-12-23T11:00Z'),zone)).toThrow(/upcoming/);
 });
 it('recognizes only explicit marked weekday schedule and keeps it out of chat history',()=>{
  const text='Private reminder: Fictional A on Mondays and Fridays at 7 pm starting tomorrow';
  expect(parseChatPrivateReminder(text,start)).toEqual({kind:'draft',prefill:{name:'Fictional A',times:['19:00'],days:[1,5],startDate:'2026-12-24',endDate:null}});
  expect(privateReminderHistoryDraft(text)).toBe('');
  for(const invalid of ['Private reminder: Fictional A on Monday at 7 pm','Private reminder: Fictional A on Monday and Mondays at 7 pm starting today','Private reminder: Fictional A on Monday at 7 starting today'])expect(parseChatPrivateReminder(invalid,start)).toEqual({kind:'clarify'});
 });
});
