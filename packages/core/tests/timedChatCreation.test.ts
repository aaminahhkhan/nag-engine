import {describe,it,expect} from 'vitest';
import {parseTimedChatCreation} from '../src/planner/timedChatCreation';
const today='2026-12-24',parse=(message:string)=>parseTimedChatCreation(message,today);
describe('explicit clock and repeating task drafts',()=>{
 it('uses exact 24-hour clock and date, including tomorrow and reordered date',()=>{
  const base={kind:'draft',draft:{title:'Read notes',kind:'one_off',clock:'15:00',durationMinutes:25,targetDay:'2026-12-25',routineDays:null}};
  expect(parse('Add task: Read notes tomorrow at 15:00 for 25 minutes')).toEqual(base);
  expect(parse('Add task: Read notes at 15:00 tomorrow for 25 minutes')).toEqual(base);
  expect(parse('Add task: Read notes on 2026-12-25 at 15:00 for 25 minutes')).toEqual(base);
  expect(parse('I need to read notes today at 15:00')).toMatchObject({kind:'draft',draft:{title:'read notes',targetDay:today,clock:'15:00',durationMinutes:null}});
 });
 it('normalizes human clocks, exact durations and named dates into the same review',()=>{
  const one={title:'Read notes',kind:'one_off',clock:'15:00',durationMinutes:60,targetDay:'2026-12-25',routineDays:null};
  for(const text of ['Add task: Read notes tomorrow at 3 pm for an hour','Add task: Read notes for an hour on Friday at 3PM','Add task: Read notes at 3 p.m. on Friday for 1 hour','Please add a task: Read notes on Friday at 15:00 for 60 min'])expect(parse(text),text).toEqual({kind:'draft',draft:one});
  expect(parse('Add task: Read notes tomorrow at noon for 1 hour 30 minutes')).toMatchObject({kind:'draft',draft:{clock:'12:00',durationMinutes:90,targetDay:'2026-12-25'}});
  expect(parse('Add task: Read notes on Monday at 12 am')).toMatchObject({kind:'draft',draft:{clock:'00:00',targetDay:'2026-12-28'}});
  expect(parse('Add task: Read notes on Monday at midnight')).toMatchObject({kind:'draft',draft:{clock:'00:00'}});
  expect(parseTimedChatCreation('Add task: Read at 9:05PM on Friday','2026-12-31')).toMatchObject({kind:'draft',draft:{clock:'21:05',targetDay:'2027-01-01'}});
  expect(parse('Add task: Read at 4 pm')).toMatchObject({kind:'draft',draft:{clock:'16:00',targetDay:today}});
 });
 it('preserves explicit repeating days and does not invent time',()=>{
  expect(parse('Add routine: Read notes on Monday and Friday at 19:00 for 20 minutes')).toEqual({kind:'draft',draft:{title:'Read notes',kind:'routine',clock:'19:00',durationMinutes:20,targetDay:today,routineDays:[1,5]}});
  expect(parse('Add task: Drink water every day')).toMatchObject({kind:'draft',draft:{kind:'routine',clock:null,routineDays:[1,2,3,4,5,6,7]}});
  expect(parse('Add routine: Review notes weekends')).toMatchObject({kind:'draft',draft:{routineDays:[6,7]}});
  expect(parse('Add routine: Read notes on Monday and Friday starting on Friday at 7 pm for half an hour')).toMatchObject({kind:'draft',draft:{routineDays:[1,5],clock:'19:00',targetDay:'2026-12-25',durationMinutes:30}});
  expect(parse('Add task: Read notes every Monday and Friday at 7pm')).toMatchObject({kind:'draft',draft:{kind:'routine',routineDays:[1,5],clock:'19:00'}});
  expect(parse('Add routine: Drink water every day starting tomorrow at 09:00')).toMatchObject({kind:'draft',draft:{title:'Drink water',targetDay:'2026-12-25',clock:'09:00'}});
 });
 it('preserves explicit effort and importance on normal timed and recurring reviews',()=>{
  expect(parse('Add task: Review on January 4, 2027 at 3 pm, effort: 5, important')).toMatchObject({kind:'draft',draft:{title:'Review',targetDay:'2027-01-04',clock:'15:00',effort:5,important:true}});
  expect(parse('Add routine: Review notes every Monday at 7pm | priority: normal | effort: 1')).toMatchObject({kind:'draft',draft:{title:'Review notes',kind:'routine',effort:1,important:false,routineDays:[1]}});
  expect(parse('Add task: Review tomorrow at 3 pm | effort: 6')).toEqual({kind:'clarify'});
  expect(parse('Add task: Review tomorrow at 3 pm | important | normal')).toEqual({kind:'clarify'});
  expect(parse('Add task: Review tomorrow | important')).toBeNull();
 });
 it('refuses ambiguous and invalid timing, recurrence, unrelated multi-task inputs',()=>{
  for(const input of ['Add task: Read at 4','Add task: Read on Thursday at 3pm','Add task: Read next Friday at 3pm','Add task: Read on Monday and Friday at 3pm','Add task: Read Friday at 3pm','Add task: Read by 3pm Friday','Add task: Read at 13pm','Add task: Read tomorrow at 12:60pm','Add task: Read tomorrow at 3:30','Add task: Read at noon and 3pm','Add task: Read at 3pm for 1 hour 70 minutes','Add task: Read at 3pm for about an hour','Add task: Read at 3pm for 2h','Add task: Read at 3pm tomorrow for 20 min today','Add task: Read at half past three','Add routine: Read at dawn every day','Add task: Read tomorrow at 24:00','Add routine: Read on Monday and Monday at 10:00','Add routine: Read every week','Add task: Read next week at 15:00','Add task: Read tomorrow at 10:00 for 1441 minutes','Add task: Read on 2027-12-25 at 15:00','Add task: Read on 2026-02-30 at 15:00','Add task: Read at 15:00; Check papers','Add task: Read today at 15:00\nCheck papers'])
   expect(parse(input),input).toEqual({kind:'clarify'});
  expect(parse('Add task: Read notes tomorrow for 25 minutes')).toBeNull();
  expect(parse('Add tasks: Read notes; Check papers')).toBeNull();
 });
});
