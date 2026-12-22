import {describe,expect,it} from 'vitest';
import {
  activeMedicationReminders,createMedicationReminder,decodeMedicationStore,emptyMedicationStore,
  latestMedicationOutcome,recordMedicationOutcome,validateMedicationInput,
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
  it('migrates first-review records without a time instead of discarding private history',()=>{
    const reminder=createMedicationReminder(input,'r1','2026-12-22T08:00:00Z');
    const legacy={...emptyMedicationStore(),reminders:[reminder],records:[{id:'old',reminderId:'r1',scheduledDate:'2026-12-22',
      outcome:'not_sure',recordedAt:'2026-12-22T09:05:00Z',correctionOf:null}]};
    expect(decodeMedicationStore(JSON.stringify(legacy)).records[0].scheduledTime).toBeNull();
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
