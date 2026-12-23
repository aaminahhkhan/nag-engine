import {describe,expect,it} from 'vitest';
import {
  activeMedicationReminders,computeMedicationNotificationSchedules,createMedicationReminder,decodeMedicationStore,
  diffMedicationNotificationSchedules,emptyMedicationStore,latestMedicationOutcome,recordMedicationOutcome,validateMedicationInput,resolveMedicationTarget,medicationReminderStatus,setMedicationReminderActive,
  pinLegacyMedicationZones,reviewMedicationSchedule,resolveMedicationTargetAt,medicationDateForReminder,
} from '../src/planner/medication';

const input={name:'Iron syrup',dose:'5',unit:'mL',instructions:'Use the saved label instructions.',
  times:['09:00'],startDate:'2026-12-22',endDate:null,source:'Prescription label'};

describe('private medication records',()=>{
  it('requires exact user-entered dose, source, date and schedule',()=>{
    expect(validateMedicationInput({...input,dose:''})).toEqual({error:'Enter the dose exactly as written and its unit.'});
    expect(validateMedicationInput({...input,source:''})).toEqual({error:'Enter where these instructions came from.'});
    expect(validateMedicationInput({...input,times:['25:00']})).toEqual({error:'Enter at least one valid reminder time in HH:MM format.'});
    expect(validateMedicationInput(input)).toEqual({value:input});
  });
  it('keeps not-sure and corrections as an audit trail without inferring a dose',()=>{
    const reminder=createMedicationReminder(input,'r1','2026-12-22T08:00:00Z');
    let store={...emptyMedicationStore(),reminders:[reminder]};
    store=recordMedicationOutcome(store,{id:'e1',reminderId:'r1',scheduledDate:'2026-12-22',scheduledTime:'09:00',
      outcome:'not_sure',recordedAt:'2026-12-22T09:05:00Z'});
    store=recordMedicationOutcome(store,{id:'e2',reminderId:'r1',scheduledDate:'2026-12-22',scheduledTime:'09:00',
      outcome:'taken',recordedAt:'2026-12-22T09:10:00Z',correctionOf:'e1'});
    expect(store.records).toHaveLength(2);
    expect(latestMedicationOutcome(store,'r1','2026-12-22','09:00')?.outcome).toBe('taken');
    expect(store.records[1].correctionOf).toBe('e1');
    expect(latestMedicationOutcome(store,'r1','2026-12-22','21:00')).toBeNull();
  });
  it('keeps each time on the same day independent and validates the saved schedule',()=>{
    const reminder=createMedicationReminder({...input,times:['09:00','21:00']},'r1','2026-12-22T08:00:00Z');
    let store={...emptyMedicationStore(),reminders:[reminder]};
    store=recordMedicationOutcome(store,{id:'am',reminderId:'r1',scheduledDate:'2026-12-22',scheduledTime:'09:00',
      outcome:'taken',recordedAt:'2026-12-22T09:01:00Z'});
    expect(latestMedicationOutcome(store,'r1','2026-12-22','09:00')?.outcome).toBe('taken');
    expect(latestMedicationOutcome(store,'r1','2026-12-22','21:00')).toBeNull();
    expect(()=>recordMedicationOutcome(store,{id:'bad',reminderId:'r1',scheduledDate:'2026-12-22',scheduledTime:'13:00',
      outcome:'taken',recordedAt:'2026-12-22T13:01:00Z'})).toThrow('Invalid medication record');
  });
  it('resolves the exact historical slot, even paused, without permitting a new snooze',()=>{
    const reminder=createMedicationReminder({...input,times:['09:00','21:00'],endDate:'2026-12-24'},'r1','2026-12-22T08:00:00Z');
    const store={...emptyMedicationStore(),reminders:[reminder]};
    const target={reminderId:'r1',scheduledDate:'2026-12-22',scheduledTime:'21:00'};
    expect(resolveMedicationTarget(store,target,'2026-12-23')).toMatchObject({date:'2026-12-22',time:'21:00',canSnooze:false});
    expect(resolveMedicationTarget(store,target,'2026-12-22')?.canSnooze).toBe(true);
    expect(resolveMedicationTarget({...store,reminders:[{...reminder,active:false}]},target,'2026-12-22')?.canSnooze).toBe(false);
    for(const invalid of [{...target,scheduledDate:'2026-12-24'},{...target,scheduledDate:'2026-12-21'},{...target,scheduledTime:'10:00'},{...target,reminderId:'other'}])
      expect(resolveMedicationTarget(store,invalid,'2026-12-23')).toBeNull();
    const recorded=recordMedicationOutcome(store,{id:'late',...target,outcome:'not_sure',recordedAt:'2026-12-23T11:00:00Z'});
    expect(latestMedicationOutcome(recorded,'r1','2026-12-22','21:00')?.id).toBe('late');
    expect(latestMedicationOutcome(recorded,'r1','2026-12-23','21:00')).toBeNull();
    expect(()=>recordMedicationOutcome(store,{id:'invalid',...target,scheduledDate:'2026-12-21',outcome:'not_sure',recordedAt:'2026-12-23T11:00:00Z'})).toThrow();
  });
  it('migrates first-review records without a time instead of discarding private history',()=>{
    const reminder=createMedicationReminder(input,'r1','2026-12-22T08:00:00Z');
    const legacy={...emptyMedicationStore(),reminders:[reminder],records:[{id:'old',reminderId:'r1',scheduledDate:'2026-12-22',
      outcome:'not_sure',recordedAt:'2026-12-22T09:05:00Z',correctionOf:null}]};
    expect(decodeMedicationStore(JSON.stringify(legacy)).records[0].scheduledTime).toBeNull();
  });
  it('schedules each active wall-clock time in the profile timezone without exposing dose content',()=>{
    const reminder=createMedicationReminder({...input,times:['09:00','21:00'],endDate:'2026-12-23'},'r1','2026-12-22T02:00:00Z');
    const store={...emptyMedicationStore(),reminders:[reminder]};
    const items=computeMedicationNotificationSchedules(store,'Asia/Karachi',new Date('2026-12-22T03:30:00Z'),2);
    expect(items.map(item=>[item.scheduledDate,item.scheduledTime,item.triggerTime.toISOString()])).toEqual([
      ['2026-12-22','09:00','2026-12-22T04:00:00.000Z'],
      ['2026-12-22','21:00','2026-12-22T16:00:00.000Z'],
      ['2026-12-23','09:00','2026-12-23T04:00:00.000Z'],
      ['2026-12-23','21:00','2026-12-23T16:00:00.000Z'],
    ]);
    expect(computeMedicationNotificationSchedules({...store,reminders:[{...reminder,active:false}]},'Asia/Karachi',
      new Date('2026-12-22T03:30:00Z'),2)).toEqual([]);
    expect(computeMedicationNotificationSchedules(store,'Not/A-TimeZone',new Date('2026-12-22T03:30:00Z'),2)).toEqual([]);
  });
  it('does not re-alert an already recorded slot, but keeps later times and days',()=>{
    const reminder=createMedicationReminder({...input,times:['09:00','21:00']},'r1','2026-12-22T02:00:00Z');
    let store={...emptyMedicationStore(),reminders:[reminder]};
    store=recordMedicationOutcome(store,{id:'early',reminderId:'r1',scheduledDate:'2026-12-22',scheduledTime:'09:00',
      outcome:'not_sure',recordedAt:'2026-12-22T03:20:00Z'});
    const desired=computeMedicationNotificationSchedules(store,'Asia/Karachi',new Date('2026-12-22T03:30:00Z'),2);
    expect(desired.map(slot=>[slot.scheduledDate,slot.scheduledTime])).toEqual([
      ['2026-12-22','21:00'],['2026-12-23','09:00'],['2026-12-23','21:00']]);
  });
  it('diffs moved, paused and unchanged OS medication alerts by stable slot id',()=>{
    const reminder=createMedicationReminder({...input,times:['09:00','21:00']},'r1','2026-12-22T02:00:00Z');
    const desired=computeMedicationNotificationSchedules({...emptyMedicationStore(),reminders:[reminder]},'Asia/Karachi',
      new Date('2026-12-22T03:30:00Z'),1);
    const diff=diffMedicationNotificationSchedules([
      {id:desired[0].id,triggerMs:desired[0].triggerTime.getTime()},
      {id:'lq-med:stale:2026-12-22:1200',triggerMs:Date.parse('2026-12-22T07:00:00Z')},
    ],desired);
    expect(diff.toCancel).toEqual(['lq-med:stale:2026-12-22:1200']);
    expect(diff.toSchedule.map(item=>item.scheduledTime)).toEqual(['21:00']);
  });
  it('preserves plans and history across pause and resume, including future and ended schedules',()=>{
    const reminder=createMedicationReminder({...input,endDate:'2026-12-24'},'r1','2026-12-22T08:00:00Z');
    let store={...emptyMedicationStore(),reminders:[reminder]};
    store=recordMedicationOutcome(store,{id:'entry',reminderId:'r1',scheduledDate:'2026-12-22',scheduledTime:'09:00',outcome:'skipped',recordedAt:'2026-12-22T09:01:00Z'});
    expect(medicationReminderStatus(reminder,'2026-12-21')).toBe('scheduled');
    const paused=setMedicationReminderActive(store,'r1',false,'2026-12-22');
    expect(medicationReminderStatus(paused.reminders[0],'2026-12-22')).toBe('paused');
    expect(paused.records).toEqual(store.records);
    expect(setMedicationReminderActive(paused,'r1',true,'2026-12-22')).toEqual(store);
    expect(medicationReminderStatus(paused.reminders[0],'2026-12-25')).toBe('ended');
    expect(()=>setMedicationReminderActive(paused,'r1',true,'2026-12-25')).toThrow();
  });
  it('filters active dates and rejects damaged or cross-reminder corrections',()=>{
    const reminder=createMedicationReminder({...input,endDate:'2026-12-23'},'r1','2026-12-22T08:00:00Z');
    const other=createMedicationReminder(input,'r2','2026-12-22T08:00:00Z');
    let store={...emptyMedicationStore(),reminders:[reminder,other]};
    store=recordMedicationOutcome(store,{id:'e1',reminderId:'r1',scheduledDate:'2026-12-22',scheduledTime:'09:00',
      outcome:'skipped',recordedAt:'2026-12-22T09:05:00Z'});
    expect(()=>recordMedicationOutcome(store,{id:'e2',reminderId:'r2',scheduledDate:'2026-12-22',scheduledTime:'09:00',
      outcome:'taken',recordedAt:'2026-12-22T09:10:00Z',correctionOf:'e1'})).toThrow();
    expect(activeMedicationReminders(store,'2026-12-23')).toHaveLength(2);
    expect(activeMedicationReminders(store,'2026-12-24').map(item=>item.id)).toEqual(['r2']);
    expect(()=>decodeMedicationStore('{broken')).toThrow();
    expect(decodeMedicationStore(JSON.stringify(store))).toEqual(store);
  });
});

describe('pinned medication time zones',()=>{
  it('migrates legacy reminders once without changing the recorded history or scheduled alerts',()=>{
    const reminder=createMedicationReminder(input,'r1','2026-12-22T02:00:00Z');
    const now=new Date('2026-12-23T00:30:00Z');
    const legacy=recordMedicationOutcome({...emptyMedicationStore(),reminders:[reminder]},
      {id:'old',reminderId:'r1',scheduledDate:'2026-12-22',scheduledTime:'09:00',outcome:'taken',recordedAt:'2026-12-22T04:01:00Z'});
    const pinned=pinLegacyMedicationZones(legacy,'Asia/Karachi');
    expect(pinned.records).toBe(legacy.records);
    expect(pinned.reminders[0].timeZone).toBe('Asia/Karachi');
    expect(pinLegacyMedicationZones(pinned,'America/Los_Angeles')).toBe(pinned);
    expect(computeMedicationNotificationSchedules(pinned,'America/Los_Angeles',now)).toEqual(
      computeMedicationNotificationSchedules(legacy,'Asia/Karachi',now));
    expect(decodeMedicationStore(JSON.stringify(pinned))).toEqual(pinned);
    expect(()=>pinLegacyMedicationZones(legacy,'Not/A-Zone')).toThrow();
    expect(()=>decodeMedicationStore(JSON.stringify({...pinned,reminders:[{...reminder,timeZone:'oops'}]}))).toThrow();
  });
  it('uses each saved local day and only permits snooze for an elapsed slot',()=>{
    const now=new Date('2026-12-23T00:30:00Z');
    const morning=createMedicationReminder({...input,times:['05:00','09:00']},'a',now.toISOString(),'Asia/Karachi');
    const evening=createMedicationReminder({...input,times:['18:00']},'b',now.toISOString(),'America/Los_Angeles');
    const store={...emptyMedicationStore(),reminders:[morning,evening]};
    expect(medicationDateForReminder(morning,now,'UTC')).toBe('2026-12-23');
    expect(medicationDateForReminder(evening,now,'UTC')).toBe('2026-12-22');
    const at=(reminderId:string,scheduledDate:string,scheduledTime:string)=>resolveMedicationTargetAt(store,{reminderId,scheduledDate,scheduledTime},now,'UTC');
    expect(at('a','2026-12-23','05:00')?.canSnooze).toBe(true);
    expect(at('a','2026-12-23','09:00')?.canSnooze).toBe(false);
    expect(at('b','2026-12-22','18:00')?.canSnooze).toBe(false);
    expect(at('b','2026-12-23','18:00')).toBeNull();
    expect(at('a','2026-12-22','05:00')?.canSnooze).toBe(false);
  });
  it('flags missing and repeated local clock times without guessing the alert',()=>{
    for(const [date,time,now] of [['2027-03-14','02:30','2027-03-13T12:00:00Z'],['2027-11-07','01:30','2027-11-06T12:00:00Z']]){
      const reminder=createMedicationReminder({...input,startDate:date,times:[time]},'r',now,'America/New_York');
      const store={...emptyMedicationStore(),reminders:[reminder]};
      const review=reviewMedicationSchedule(store,'UTC',new Date(now),3);
      expect(review.clockGaps).toEqual([{reminderId:'r',scheduledDate:date,scheduledTime:time,timeZone:'America/New_York'}]);
      expect(review.items).toHaveLength(1);
      expect(review.items[0].scheduledDate).not.toBe(date);
      expect(resolveMedicationTargetAt(store,{reminderId:'r',scheduledDate:date,scheduledTime:time},
        new Date(date+'T12:00:00Z'),'UTC')?.canSnooze).toBe(false);
    }
  });
  it('reports the actual number of otherwise valid alerts beyond the queue cap',()=>{
    const reminder=createMedicationReminder({...input,times:['09:00','10:00','11:00']},'r','2026-12-22T00:00:00Z','UTC');
    const review=reviewMedicationSchedule({...emptyMedicationStore(),reminders:[reminder]},'Asia/Karachi',new Date('2026-12-22T00:00:00Z'),2,2);
    expect(review.items.map(x=>x.scheduledTime)).toEqual(['09:00','10:00']);
    expect(review.omittedCount).toBe(4);
    expect(review.clockGaps).toEqual([]);
  });
});
