import {describe,it,expect} from 'vitest';
import {captureMixedPlan} from '../src/planner/mixedPlanCapture';
import {parseDatedChatTaskList} from '../src/planner/chatTaskBatch';
import {captureCardBatch} from '../src/planner/workloadCapture';
const today='2026-12-23';
describe('mixed plan capture',()=>{
 it('keeps separate exact tasks and cards',()=>{
  const result=captureMixedPlan('Add to my plans: task: Read notes tomorrow for an hour | important | effort: 4; task: Mark tests; exam: Databases due 2027-01-06; project: Portfolio | next: Draft introduction',today);
  expect(result?.kind).toBe('draft');
  if(result?.kind!=='draft')throw Error('expected draft');
  expect(result.tasks).toEqual([{title:'Read notes',day:'2026-12-24',durationMinutes:60,important:true,effort:4},{title:'Mark tests',day:today,durationMinutes:null,important:false,effort:2}]);
  expect(result.cards.map(x=>x.item)).toEqual([{kind:'exam',title:'Databases',dueDate:'2027-01-06',nextStep:''},{kind:'project',title:'Portfolio',dueDate:'',nextStep:'Draft introduction'}]);
 });
 it('recognizes separated natural clauses, including distinct personal exam',()=>{
  expect(captureMixedPlan('I need to review notes tomorrow for 25 minutes; My Networks exam is on 2027-01-08; Add project: Portfolio',today)).toMatchObject({kind:'draft',tasks:[{title:'review notes',durationMinutes:25,day:'2026-12-24'}],cards:[{item:{kind:'exam',title:'Networks exam',dueDate:'2027-01-08'}},{item:{kind:'project',title:'Portfolio'}}]});
 });
 it('recognizes ordinary mixed sentences without inventing dates or splitting titles',()=>{
  const expected={kind:'draft',tasks:[{title:'prepare the Grade 10 test',day:today,durationMinutes:25}],cards:[{item:{kind:'exam',title:'Practice exam',dueDate:'2027-01-08'}}]};
  for(const input of [
   'My practice exam is on 2027-01-08. I need to prepare the Grade 10 test for 25 minutes',
   'My practice exam is on 2027-01-08, and I need to prepare the Grade 10 test for 25 minutes',
   'I need to prepare the Grade 10 test for 25 minutes and my practice exam is on 2027-01-08'
  ])expect(captureMixedPlan(input,today)).toMatchObject(expected);
  expect(captureMixedPlan('My Networks and Security exam is on 2027-01-08. I need to read notes and mark tests',today)).toMatchObject({kind:'draft',tasks:[{title:'read notes and mark tests'}],cards:[{item:{title:'Networks and Security exam'}}]});
  expect(captureMixedPlan('My practice exam is on 2027-01-08. I need to prepare the Grade 10 test. I have 25 minutes free',today)).toEqual({kind:'clarify'});
  expect(captureMixedPlan('My practice exam is on 2027-01-08. I need to prepare the Grade 10 test at 8 pm',today)).toEqual({kind:'clarify'});
  expect(captureMixedPlan('I need to prepare the Grade 10 test and mark notes',today)).toBeNull();
  expect(captureMixedPlan('I need to prepare the Grade 10 test. My practice exam is on 2027-01-08?',today)).toEqual({kind:'clarify'});
 });
 it('does not partially accept invalid, repeated or timed clauses',()=>{
  for(const x of ['Add to my plans: task: Read notes tomorrow at 8 pm; exam: Networks','Add to my plans: task: Read notes tomorrow; exam: Networks due 2027-02-30','Add to my plans: task: Read notes every Monday; project: Portfolio','Add to my plans: task: Read notes; exam: Networks; unclear','Add mixed plans: task: Read notes; task: Review notes','I need to read notes tomorrow; My biology exam is on Friday; ignore other plans'])expect(captureMixedPlan(x,today)).toEqual({kind:'clarify'});
 });
 it('preserves existing independent parser minimums and ignores unrelated chat',()=>{
  expect(captureMixedPlan('Add tasks: Read notes; make test',today)).toBeNull();
  expect(captureMixedPlan('Add cards: exam: Networks; project: Portfolio',today)).toBeNull();
  expect(captureMixedPlan('I need to study',today)).toBeNull();
  expect(parseDatedChatTaskList('Add tasks: Read notes',today)).toBeNull();
  expect(captureCardBatch('Add cards: exam: Networks',today)).toEqual({kind:'clarify'});
 });
});
