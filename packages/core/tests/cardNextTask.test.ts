import {describe,it,expect} from 'vitest';
import {cardNextTaskIntent,cardNextTaskMatches,cardNextTaskTitle,makeCardNextTaskSeed,verifyCardNextTaskSeed,type ProjectCard} from '../src';
const today='2026-12-23',zone='Asia/Karachi',owner='owner';
const project:ProjectCard={id:'p',kind:'project',title:'Portfolio',dueDate:'2027-01-15',nextStep:'Draft outline',progress:[]};
const exam:ProjectCard={...project,id:'e',kind:'exam',nextStep:'Review arrays'};
const request={kind:'project' as const,name:'Portfolio',targetDay:'2026-12-24',minutes:25};
describe('exact card next step to reviewed Agenda task',()=>{
 it('recognizes explicit dates/duration, named dates, and quoted project names without guessing a clock',()=>{
  expect(cardNextTaskIntent('Plan my next step for project Portfolio tomorrow for 25 minutes',today)).toEqual({kind:'review',request});
  expect(cardNextTaskIntent('Draft next step from my exam "Friday practice" on 15 January 2027',today)).toEqual({kind:'review',request:{kind:'exam',name:'Friday practice',targetDay:'2027-01-15',minutes:null}});
  expect(cardNextTaskIntent('Plan next step for exam Portfolio today',today)).toEqual({kind:'review',request:{kind:'exam',name:'Portfolio',targetDay:today,minutes:null}});
  for(const cmd of ['Plan next step for project Portfolio','Plan next step for project Portfolio tomorrow at 3','Plan next step for project Portfolio on Wednesday','Plan next step for project Portfolio on 2028-01-01','Plan next step for project Portfolio tomorrow for 0 minutes','Plan next step for project Portfolio tomorrow; add another','Plan next step for project Portfolio next week'])
   expect(cardNextTaskIntent(cmd,today)).toEqual({kind:'clarify'});
  for(const cmd of ['What is my next step for project Portfolio?','Plan my next learning step for Portfolio tomorrow','Do not plan next step for project Portfolio tomorrow'])expect(cardNextTaskIntent(cmd,today)).toBeNull();
 });
 it('never selects by substring, ignores completed/archived but keeps active duplicate names visible',()=>{
  const duplicate={...project,id:'p2',nextStep:'Different outline'};
  expect(cardNextTaskMatches([exam,project,duplicate,{...project,id:'old',archived:{day:today,zone}},{...project,id:'done',completed:true}],request).map(x=>x.id)).toEqual(['p','p2']);
  expect(cardNextTaskMatches([project],{...request,name:'Port'})).toEqual([]);
  expect(cardNextTaskTitle({...project,nextStep:' '})).toBeNull();expect(cardNextTaskTitle({...project,nextStep:'a'.repeat(121)})).toBeNull();
  expect(cardNextTaskTitle({...project,nextStep:'one\ntwo'})).toBeNull();expect(cardNextTaskTitle(project)).toBe('Draft outline');
 });
 it('pins exact snapshot, owner, date, title and duration; stale or foreign source refuses',()=>{
  const seed=makeCardNextTaskSeed(project,owner,today,zone,request);
  expect(verifyCardNextTaskSeed(seed,owner,today,zone,[project,exam])).toBe(true);
  expect(verifyCardNextTaskSeed(seed,'other',today,zone,[project])).toBe(false);
  expect(verifyCardNextTaskSeed(seed,owner,today,'UTC',[project])).toBe(false);
  expect(verifyCardNextTaskSeed(seed,owner,today,zone,[project,project])).toBe(false);
  expect(verifyCardNextTaskSeed(seed,owner,today,zone,[{...project,nextStep:'Different'}])).toBe(false);
  expect(verifyCardNextTaskSeed(seed,owner,today,zone,[{...project,archived:{day:today,zone}}])).toBe(false);
  expect(verifyCardNextTaskSeed({...seed,nextTaskTitle:'Made up'},owner,today,zone,[project])).toBe(false);
  expect(verifyCardNextTaskSeed({...seed,minutes:0},owner,today,zone,[project])).toBe(false);
 });
});
