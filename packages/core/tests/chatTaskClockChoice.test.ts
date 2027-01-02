import {describe,it,expect} from 'vitest';
import {ambiguousTaskClockChoice,taskClockChoiceReply,parseTimedChatCreation} from '../src';
const today='2026-12-23';
describe('explicit task meridiem clarification',()=>{
 it('preserves the exact name, calendar day, estimate and selected effort',()=>{
  const text='Add task: Prepare Grade 10 test tomorrow at 7 for 25 minutes, important, effort: 4';
  expect(parseTimedChatCreation(text,today)).toEqual({kind:'clarify'});
  const c=ambiguousTaskClockChoice(text,today)!;
  expect(c).toEqual({am:{title:'Prepare Grade 10 test',kind:'one_off',clock:'07:00',durationMinutes:25,targetDay:'2026-12-24',routineDays:null,important:true,effort:4},pm:{title:'Prepare Grade 10 test',kind:'one_off',clock:'19:00',durationMinutes:25,targetDay:'2026-12-24',routineDays:null,important:true,effort:4},amLabel:'7:00 AM',pmLabel:'7:00 PM'});
  expect(ambiguousTaskClockChoice('Add task: Prepare Grade 10 test tomorrow at 7 for 25 minutes | important | effort: 4',today)?.pm).toEqual(c.pm);
  for(const answer of ['PM','7 pm','7:00 PM','19:00'])expect(taskClockChoiceReply(c,answer)).toEqual(c.pm);
  for(const answer of ['AM','7 am','07:00'])expect(taskClockChoiceReply(c,answer)).toEqual(c.am);
  for(const answer of ['yes','7','7:30 pm','not now','make a new task','tomorrow at 7 pm'])expect(taskClockChoiceReply(c,answer)).toBeNull();
 });
 it('retains explicit recurrence and reminder intent, but does not enable alerts or save',()=>{
  const c=ambiguousTaskClockChoice('Remind me to review notes every Monday and Friday at 12',today)!;
  expect(c.am).toMatchObject({title:'review notes',kind:'routine',routineDays:[1,5],clock:'00:00',targetDay:today,reminderRequested:true});
  expect(c.pm).toMatchObject({clock:'12:00',routineDays:[1,5],reminderRequested:true});
  const study=ambiguousTaskClockChoice('Practice Kotlin 20 minutes a day at 7',today)!;
  expect(study.am).toMatchObject({kind:'routine',practiceRoutine:true,durationMinutes:20,clock:'07:00'});
  expect(ambiguousTaskClockChoice('Add task: Review notes at 7:30',today)?.pm.clock).toBe('19:30');
 });
 it('never changes an already exact 24-hour clock or guesses other ambiguous inputs',()=>{
  for(const text of ['Add task: Review at 07:30','Add task: Review at 7 pm','Add task: Review tomorrow','Add task: Review at 19','Add task: Review at 0','Add task: Review at 7 or 8','Add task: Review at 7 at 8','Add task: Review tomorrow at 7; another task','Remind me to take aspirin at 7','Add task: Review on 2026-02-30 at 7','Add task: Review at 7, effort: 9','Practice Kotlin at 7','Remind me to review if I am free at 7','Add task: Review next week at 7'])expect(ambiguousTaskClockChoice(text,today),text).toBeNull();
 });
});
