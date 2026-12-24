import {describe,it,expect} from 'vitest';
import {dueRecallQueue,makeDueRecallSeed,verifyDueRecallSeed} from '../src/planner/dueRecallQueue';
import type {ProjectCard,RevisionQuestion} from '../src/planner/projects';
const day='2026-12-24',zone='Asia/Karachi',owner='a';
const due:RevisionQuestion={id:'q',prompt:'Regression?',answer:'Check existing behavior'};
const later:RevisionQuestion={id:'later',prompt:'Boundary?',answer:'Edge',schedule:{stage:1,lastReviewedOn:day,dueOn:'2026-12-25'}};
const card=(id:string,title:string,dueDate:string,extra:Partial<ProjectCard>={}):ProjectCard=>({id,title,kind:'exam',dueDate,nextStep:'',progress:[],revisionQuestions:[due,later],...extra});
describe('due recall queue and exact handoff',()=>{
 it('uses only saved active unique cards ordered by deadline and due count',()=>{
  const a=card('a','Later exam','2027-01-29'),b=card('b','Project','2027-01-10',{kind:'project'}),c=card('c','Closed','2027-01-01',{completed:true}),d=card('d','Nothing due','',{revisionQuestions:[later]});
  const duplicate=card('dup','Ambiguous','2027-01-01'),bad=card('bad','Bad question','',{revisionQuestions:[due,due]});
  const input=[a,b,c,d,duplicate,duplicate,bad];
  expect(dueRecallQueue(input,day)).toEqual([{id:'b',title:'Project',deadline:'2027-01-10',due:1,kind:'project',total:2},{id:'a',title:'Later exam',deadline:'2027-01-29',due:1,kind:'exam',total:2}]);
  expect(dueRecallQueue(input,'invalid')).toEqual([]);expect(input[0].revisionQuestions).toEqual([due,later]);
 });
 it('never opens a stale account, date, zone, changed or duplicate card',()=>{
  const a=card('a','Exam','');const seed=makeDueRecallSeed([a],'a',owner,day,zone)!;
  expect(verifyDueRecallSeed(seed,owner,day,zone,[a])).toEqual(a);
  expect(verifyDueRecallSeed(seed,'b',day,zone,[a])).toBeNull();
  expect(verifyDueRecallSeed(seed,owner,'2026-12-25',zone,[a])).toBeNull();
  expect(verifyDueRecallSeed(seed,owner,day,'UTC',[a])).toBeNull();
  expect(verifyDueRecallSeed(seed,owner,day,zone,[{...a,revisionQuestions:[later]}])).toBeNull();
  expect(verifyDueRecallSeed(seed,owner,day,zone,[a,a])).toBeNull();
  expect(makeDueRecallSeed([a],'missing',owner,day,zone)).toBeNull();
  expect(makeDueRecallSeed([{...a,completed:true}],'a',owner,day,zone)).toBeNull();
 });
});
