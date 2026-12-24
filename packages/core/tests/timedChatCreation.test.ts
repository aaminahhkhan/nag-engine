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
 it('preserves explicit repeating days and does not invent time',()=>{
  expect(parse('Add routine: Read notes on Monday and Friday at 19:00 for 20 minutes')).toEqual({kind:'draft',draft:{title:'Read notes',kind:'routine',clock:'19:00',durationMinutes:20,targetDay:today,routineDays:[1,5]}});
  expect(parse('Add task: Drink water every day')).toMatchObject({kind:'draft',draft:{kind:'routine',clock:null,routineDays:[1,2,3,4,5,6,7]}});
  expect(parse('Add routine: Review notes weekends')).toMatchObject({kind:'draft',draft:{routineDays:[6,7]}});
  expect(parse('Add routine: Drink water every day starting tomorrow at 09:00')).toMatchObject({kind:'draft',draft:{title:'Drink water',targetDay:'2026-12-25',clock:'09:00'}});
 });
 it('refuses ambiguous and invalid timing, recurrence, unrelated multi-task inputs',()=>{
  for(const input of ['Add task: Read at 4','Add task: Read at 4 pm','Add task: Read tomorrow at 24:00','Add task: Read on Friday at 15:00','Add routine: Read on Monday and Monday at 10:00','Add routine: Read every week','Add task: Read next week at 15:00','Add task: Read tomorrow at 10:00 for 1441 minutes','Add task: Read on 2027-12-25 at 15:00','Add task: Read on 2026-02-30 at 15:00','Add task: Read at 15:00; Check papers','Add task: Read today at 15:00\nCheck papers'])
   expect(parse(input),input).toEqual({kind:'clarify'});
  expect(parse('Add task: Read notes tomorrow for 25 minutes')).toBeNull();
  expect(parse('Add tasks: Read notes; Check papers')).toBeNull();
 });
});
