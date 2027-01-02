import {describe,it,expect} from 'vitest';
import {parseTimedChatCreation,ambiguousTaskClockChoice} from '../src/planner/timedChatCreation';
import {parseDatedChatTask,parseDatedChatTaskList} from '../src/planner/chatTaskBatch';
const today='2026-12-31';
const timed=(s:string)=>parseTimedChatCreation(s,today);
const dated=(s:string)=>parseDatedChatTask(s,today);
describe('separate authored task titles from schedule clauses',()=>{
 it('reproduces the weekend review failure and preserves the explicitly authored start, cadence, clock and effort',()=>{
  for(const name of ['Cedar weekend review','"Cedar weekend review"','“Cedar weekend review”']){
   expect(timed('Add routine: '+name+' every Sunday and Monday starting on January 3, 2027 at 8 am for 15 minutes | important | effort: 3')).toEqual({kind:'draft',draft:{title:'Cedar weekend review',kind:'routine',clock:'08:00',durationMinutes:15,targetDay:'2027-01-03',routineDays:[1,7],important:true,effort:3}});
  }
 });
 it('retains lexical deliverable names only with a parsed schedule',()=>{
  expect(timed('Add task: Monday notes tomorrow at 5 pm')).toMatchObject({kind:'draft',draft:{title:'Monday notes',clock:'17:00',targetDay:'2027-01-01'}});
  expect(timed('Add routine: Monthly report every Monday')).toMatchObject({kind:'draft',draft:{title:'Monthly report',clock:null,routineDays:[1]}});
  expect(timed('Add task: Daily review tomorrow for 20 minutes')).toBeNull();
  expect(dated('Add task: Daily review tomorrow for 20 minutes')).toMatchObject({kind:'draft',row:{title:'Daily review',day:'2027-01-01',durationMinutes:20}});
  expect(timed('Add task: Daily review')).toEqual({kind:'clarify'});
  expect(parseDatedChatTaskList('Add tasks: Cedar tomorrow notes tomorrow; Cedar later review on 2027-01-05',today)).toBeNull();
 });
 it('does not parse time, dates, duration or effort inside a literal title',()=>{
  expect(timed('Add task: "Read at 7, effort: 4, today for 20 minutes" tomorrow at 6 pm | effort: 2')).toMatchObject({kind:'draft',draft:{title:'Read at 7, effort: 4, today for 20 minutes',clock:'18:00',durationMinutes:null,effort:2,targetDay:'2027-01-01'}});
  expect(dated('Add task: "Study before noon, important" tomorrow for 15 minutes | effort: 3')).toEqual({kind:'draft',row:{title:'Study before noon, important',day:'2027-01-01',durationMinutes:15,important:false,effort:3}});
  expect(dated('Add task: "Friday review"')).toMatchObject({kind:'draft',row:{title:'Friday review',day:today}});
  expect(timed('Add routine: "Every day tracker" every Saturday starting tomorrow')).toMatchObject({kind:'draft',draft:{title:'Every day tracker',routineDays:[6],targetDay:'2027-01-01'}});
 });
 it('keeps AM and PM options tied only to the actual outside clock',()=>{
  const choice=ambiguousTaskClockChoice('Add task: "Meet at 7, Friday notes" tomorrow at 6 for 15 minutes',today);
  expect(choice?.am).toMatchObject({title:'Meet at 7, Friday notes',clock:'06:00',durationMinutes:15});
  expect(choice?.pm).toMatchObject({title:'Meet at 7, Friday notes',clock:'18:00',durationMinutes:15});
 });
 it('rejects unclosed or mixed quotes, residual schedule, conflicts and conditionals',()=>{
  for(const s of [
   'Add routine: "Cedar weekend review every Sunday at 8 am',
   'Add routine: "Cedar" notes every Sunday at 8 am',
   'Add task: "Cedar" tomorrow at 6 pm at 7 pm',
   'Add task: "Cedar" tomorrow at 6 pm if free',
   'Add task: "Cedar" tomorrow at 6 pm | effort: 6',
   'Add task: "Cedar; report" tomorrow at 6 pm',
   'Add task: "Cedar|report" tomorrow at 6 pm',
   'Add task: "Cedar" tomorrow at 6 pm\nAnother task',
   'Add task: Read next Monday notes tomorrow at 6 pm',
   'Add task: Read on Monday notes tomorrow at 6 pm',
   'Add task: Read every Monday notes tomorrow at 6 pm',
   'Add task: Read Friday tomorrow at 6 pm',
   'Add task: Read notes if free tomorrow at 6 pm',
   'Add routine: Cedar weekend review every Sunday and Monday starting on February 30, 2027 at 8 am',
  ]){expect(timed(s),s).toEqual({kind:'clarify'});expect(ambiguousTaskClockChoice(s,today),s).toBeNull();}
  expect(dated('Add task: "Cedar" tomorrow until Friday')).toEqual({kind:'clarify'});
  expect(dated('Add task: "Cedar" tomorrow if free')).toEqual({kind:'clarify'});
  expect(dated('Add task: "Cedar" tomorrow at 6 pm')).toEqual({kind:'clarify'});
 });
});
