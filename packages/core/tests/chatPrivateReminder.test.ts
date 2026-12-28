import {describe,expect,it} from 'vitest';
import {isPrivateReminderText,privateReminderHistoryDraft,parseChatPrivateReminder} from '../src';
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
