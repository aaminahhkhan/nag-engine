import {describe,it,expect} from 'vitest';
import {parseTimedChatCreation,isTaskReminderRequest,plainTaskReminderTitle,taskReminderClockFollowup} from '../src/planner/timedChatCreation';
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
 it('drafts explicit natural reminders without guessing or stealing private care intents',()=>{
  expect(parse('Please remind me to submit the report tomorrow at 6 pm')).toEqual({kind:'draft',draft:{title:'submit the report',kind:'one_off',clock:'18:00',durationMinutes:null,targetDay:'2026-12-25',routineDays:null,reminderRequested:true}});
  expect(parse('Remind me about the report at 6 pm on Friday')).toMatchObject({kind:'draft',draft:{title:'the report',clock:'18:00',targetDay:'2026-12-25',reminderRequested:true}});
  expect(parse('Remind me to review notes every Monday and Friday at 7 pm')).toMatchObject({kind:'draft',draft:{title:'review notes',kind:'routine',clock:'19:00',routineDays:[1,5],reminderRequested:true}});
  for(const text of ['Remind me to call','Remind me to call tomorrow at 3','Remind me to call in 15 minutes','Remind me to call every day','Remind me to call next Friday at 3 pm','Remind me to call if I get home at 3 pm','Remind me to not call at 3 pm','Remind me to call tomorrow at 3 pm; email at 4 pm','Remind me to call tomorrow at 3 pm and then email'])expect(parse(text),text).toEqual({kind:'clarify'});
  for(const text of ['Please remind me to drink water tomorrow at 9 am','Remind me to eat lunch tomorrow at noon','Remind me to take my medicine at 9 am','Please remind me to take my pills tomorrow at 9 am']){expect(isTaskReminderRequest(text),text).toBe(false);expect(parse(text),text).toBeNull();}
 });
 it('only carries a plain reminder title into an exact clock-only reply',()=>{
  const title=plainTaskReminderTitle('Remind me to send report');expect(title).toBe('send report');
  expect(taskReminderClockFollowup(title!,'tomorrow at 6 pm',today)).toMatchObject({kind:'draft',draft:{title,clock:'18:00',targetDay:'2026-12-25',reminderRequested:true}});
  expect(taskReminderClockFollowup(title!,'at 7:15 pm on Friday',today)).toMatchObject({kind:'draft',draft:{title,clock:'19:15',targetDay:'2026-12-25'}});
  for(const reply of ['yes','3','tomorrow at 3','tomorrow at 6 pm and delete it','I need to work tomorrow at 6 pm'])expect(taskReminderClockFollowup(title!,reply,today),reply).toBeNull();
  for(const request of ['Remind me to take my pills','Remind me to call tomorrow','Remind me to call at 3','Remind me to call if I get home','Remind me to call | effort: 3'])expect(plainTaskReminderTitle(request),request).toBeNull();
 });
 it('captures a natural daily practice habit with an authored duration and cadence',()=>{
  const daily={kind:'draft',draft:{title:'Practice Kotlin',kind:'routine',clock:null,durationMinutes:20,targetDay:today,routineDays:[1,2,3,4,5,6,7]}};
  for(const input of ['Practice Kotlin 20 minutes a day','Please practice Kotlin for 20 minutes every day','I want to practice Kotlin every day for 20 minutes','I need to practice Kotlin 20 minutes per day'])expect(parse(input),input).toEqual(daily);
  expect(parse('I would like to study Networks for half an hour every weekday starting tomorrow')).toEqual({kind:'draft',draft:{title:'Study Networks',kind:'routine',clock:null,durationMinutes:30,targetDay:'2026-12-25',routineDays:[1,2,3,4,5]}});
  expect(parse('Revise graphs for 25 min every Monday and Friday starting tomorrow at 7 pm, effort: 3, important')).toMatchObject({kind:'draft',draft:{title:'Revise graphs',kind:'routine',clock:'19:00',durationMinutes:25,targetDay:'2026-12-25',routineDays:[1,5],effort:3,important:true}});
 });
 it('refuses vague, conflicting, retrospective and conditional practice requests',()=>{
  for(const input of ['Practice Kotlin every day','Practice Kotlin for about 20 minutes every day','Practice Kotlin 0 minutes a day','Practice Kotlin 1441 minutes a day','Practice Kotlin 20 minutes a day at 3','Practice Kotlin 20 minutes a day starting yesterday','Practice Kotlin 20 minutes every week','Practice Kotlin 20 minutes every day until Friday','Practice Kotlin 20 minutes every day if I feel okay','Practice Kotlin 20 minutes a day; Study SQL','Practice Kotlin 20 minutes a day?','Practice 20 minutes a day','Practice Kotlin 20 minutes daily or 30 minutes tomorrow','Practice Kotlin for 20 minutes daily, effort: 6'])expect(parse(input),input).toEqual({kind:'clarify'});
  for(const input of ['I practiced Kotlin 20 minutes a day','I study Kotlin every day','Should I practice Kotlin 20 minutes a day?','Practice Kotlin on Friday for 20 minutes','Practice Kotlin','I do not want to practice Kotlin every day'])expect(parse(input),input).toBeNull();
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
