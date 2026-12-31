import {describe,expect,it} from 'vitest';
import {isPrivateReminderText,privateReminderHistoryDraft,parseChatPrivateReminder,medicationHistoryRange,medicationHistoryRecords,type MedicationRecord} from '../src';
const today='2026-12-24';
describe('private reminder chat handoff',()=>{
 it('redacts explicit prefix-first private input before the optional history draft',()=>{
  for(const text of ['Private reminder: Fictional A','MEDICATION REMINDER: Fictional B daily','Add a private reminder: Fictional C','remind me to take my medicine at 7 pm','Please remind me to take my pills tomorrow at 8 pm','Open private reminders']){
   expect(isPrivateReminderText(text)).toBe(true);expect(privateReminderHistoryDraft(text)).toBe('');
  }
  for(const text of ['Add: Read notes','Remind me to drink water at 7 pm','I need to take my laptop','Protect time for rest'])expect(privateReminderHistoryDraft(text)).toBe(text);
 });
 it('opens the separate private editor without inference, and never interprets a generic task',()=>{
  expect(parseChatPrivateReminder('Open my private reminders',today)).toEqual({kind:'open'});
  expect(parseChatPrivateReminder('Add a medication reminder',today)).toEqual({kind:'add'});
  expect(parseChatPrivateReminder('Remind me to take my medicine at 7 pm',today)).toEqual({kind:'add'});
  expect(parseChatPrivateReminder('Remind me to drink water at 7 pm',today)).toBeNull();
 });
 it('only captures an explicit label, daily or exact one-date schedule, and exact clocks',()=>{
  expect(parseChatPrivateReminder('Private reminder: Fictional A daily at 7 am and 7 pm',today)).toEqual({kind:'draft',prefill:{name:'Fictional A',times:['07:00','19:00'],startDate:today,endDate:null}});
  expect(parseChatPrivateReminder('Add a private reminder: Sample today at 9 am',today)).toEqual({kind:'draft',prefill:{name:'Sample',times:['09:00'],startDate:today,endDate:today}});
  expect(parseChatPrivateReminder('Medication reminder: “Fictional B” tomorrow at 18:30',today)).toEqual({kind:'draft',prefill:{name:'Fictional B',times:['18:30'],startDate:'2026-12-25',endDate:'2026-12-25'}});
  expect(parseChatPrivateReminder('Private reminder: Sample daily at noon starting 2027-01-01',today)).toEqual({kind:'draft',prefill:{name:'Sample',times:['12:00'],startDate:'2027-01-01',endDate:null}});
  for(const text of ['Private reminder: A at 7 pm','Private reminder: A daily at 7','Private reminder: A daily at 7 pm and 19:00','Private reminder: A on 2026-12-20 at 7 pm','Private reminder: A daily at 7 pm; add task','Private reminder: A every Monday at 7 pm'])expect(parseChatPrivateReminder(text,today),text).toEqual({kind:'clarify'});
 });
});

describe('private recorded date history',()=>{
 it('opens only exact dates or bounded profile-date periods, redacts aliases and malformed requests',()=>{
  expect(parseChatPrivateReminder('Show private reminder history for the last 14 days',today)).toEqual({kind:'history',filter:{kind:'period',days:14,end:today}});
  expect(parseChatPrivateReminder('Review medication history on 2026-11-20',today)).toEqual({kind:'history',filter:{kind:'date',date:'2026-11-20'}});
  expect(parseChatPrivateReminder('Show my supplement correction history yesterday',today)).toEqual({kind:'history',filter:{kind:'date',date:'2026-12-23'}});
  expect(parseChatPrivateReminder('Show private reminder history',today)).toEqual({kind:'history',filter:{kind:'all'}});
  for(const text of ['Private reminder history for 90 days','Show medication history on 2026-02-30','Show medicine history for last 7 days; new reminder','Show supplement history for last month']){
   expect(privateReminderHistoryDraft(text)).toBe('');expect(parseChatPrivateReminder(text,today)).toEqual({kind:'clarify_history'});
  }
 });
 it('keeps the complete original correction chain, not dates shifted by logging time',()=>{
  const rows:MedicationRecord[]=[
   {id:'a',reminderId:'1',scheduledDate:'2026-12-10',scheduledTime:'08:00',outcome:'not_sure',recordedAt:'2026-12-10T18:00:00Z',correctionOf:null},
   {id:'b',reminderId:'2',scheduledDate:'2026-12-24',scheduledTime:'08:00',outcome:'taken',recordedAt:'2026-12-23T20:00:00Z',correctionOf:null},
   {id:'c',reminderId:'1',scheduledDate:'2026-12-10',scheduledTime:'08:00',outcome:'skipped',recordedAt:'2026-12-24T12:00:00Z',correctionOf:'a'},
   {id:'d',reminderId:'1',scheduledDate:'2026-12-11',scheduledTime:null,outcome:'not_sure',recordedAt:'2026-12-11T12:00:00Z',correctionOf:null},
  ];
  expect(medicationHistoryRange({kind:'period',days:14,end:today})).toEqual({start:'2026-12-11',end:today});
  expect(medicationHistoryRecords(rows,{kind:'date',date:'2026-12-10'}).map(r=>r.id)).toEqual(['c','a']);
  expect(medicationHistoryRecords(rows,{kind:'period',days:14,end:today}).map(r=>r.id)).toEqual(['d','b']);
  expect(medicationHistoryRecords(rows,{kind:'all'}).map(r=>r.id)).toEqual(['d','c','b','a']);
  expect(medicationHistoryRecords(rows,{kind:'date',date:'2026-02-30'})).toEqual([]);
  expect(rows.map(r=>r.id)).toEqual(['a','b','c','d']);
 });
});

it('reviews explicitly named natural private schedules, without guessing doses, labels, cadence or times',()=>{
 const weekly='Remind me to take my supplement called Fictional-Cedar on Mondays and Fridays at 7 pm starting today.';
 const daily='Remind me to take my medicine called Fictional-Quartz at 8 am every day starting tomorrow.';
 const single='Remind me to take my medicine named Fictional-Larch tomorrow at 9 pm.';
 expect(parseChatPrivateReminder(weekly,today)).toEqual({kind:'draft',prefill:{name:'Fictional-Cedar',times:['19:00'],days:[1,5],startDate:today,endDate:null}});
 expect(parseChatPrivateReminder(daily,today)).toEqual({kind:'draft',prefill:{name:'Fictional-Quartz',times:['08:00'],startDate:'2026-12-25',endDate:null}});
 expect(parseChatPrivateReminder(single,today)).toEqual({kind:'draft',prefill:{name:'Fictional-Larch',times:['21:00'],startDate:'2026-12-25',endDate:'2026-12-25'}});
 expect(parseChatPrivateReminder('Please remind me about my medication named “Fictional A” every day at 7 am and 7 pm',today)).toEqual({kind:'draft',prefill:{name:'Fictional A',times:['07:00','19:00'],startDate:today,endDate:null}});
 expect(parseChatPrivateReminder('Remind me to take my pill named Sample at 9 pm tomorrow',today)).toEqual({kind:'draft',prefill:{name:'Sample',times:['21:00'],startDate:'2026-12-25',endDate:'2026-12-25'}});
 for(const text of ['Remind me to take my medicine named Sample at 7 pm','Remind me to take my medicine called Fictional-Ambiguous daily at 7.','Remind me to take my medicine named Sample at 7 pm every day starting 2026-12-20','Remind me to take my medicine named Sample daily at 7 pm; add task','Remind me to take my medicine named Sample at 7 pm and 19:00 every day','Remind me to take my medicine named Sample on Mondays at 7 pm']){
  expect(parseChatPrivateReminder(text,today),text).toEqual({kind:'clarify'});expect(privateReminderHistoryDraft(text)).toBe('');
 }
 for(const text of [weekly,daily,single])expect(privateReminderHistoryDraft(text)).toBe('');
 expect(parseChatPrivateReminder('Remind me to take my medicine at 7 pm',today)).toEqual({kind:'add'});
 expect(parseChatPrivateReminder('Remind me to take my medicine named',today)).toEqual({kind:'clarify'});
 expect(parseChatPrivateReminder('Remind me to take my laptop tomorrow at 7 pm',today)).toBeNull();
});
