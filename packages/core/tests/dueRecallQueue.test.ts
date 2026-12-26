import {describe,it,expect} from 'vitest';
import {dueRecallQueue,makeDueRecallSeed,verifyDueRecallSeed,recallWeek,recallQuestionsForDay,makeRecallWeekSeed,verifyRecallWeekSeed} from '../src/planner/dueRecallQueue';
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

describe('saved seven-day recall forecast',()=>{
 it('counts overdue/new today once, exact future dates only, including year rollover',()=>{
  const nowDay='2026-12-29',q=(id:string,on:string,last='2026-12-20'):RevisionQuestion=>({id,prompt:id,answer:'Answer',schedule:{stage:1,dueOn:on,lastReviewedOn:last}});
  const a=card('a','Exam','2027-01-14',{revisionQuestions:[due,q('overdue','2026-12-28'),q('today','2026-12-29'),q('future','2027-01-01'),q('beyond','2027-01-05')]});
  const b=card('b','Learning','',{kind:'project',revisionQuestions:[q('second','2027-01-01')]});
  const dup=card('dup','Ambiguous',''),bad=card('bad','Bad','',{revisionQuestions:[due,due]});
  const data=[a,b,dup,dup,bad,{...b,id:'closed',completed:true}];
  const before=JSON.stringify(data),week=recallWeek(data,nowDay);
  expect(week.map(x=>[x.day,x.count])).toEqual([['2026-12-29',3],['2026-12-30',0],['2026-12-31',0],['2027-01-01',2],['2027-01-02',0],['2027-01-03',0],['2027-01-04',0]]);
  expect(week[3].rows.map(x=>x.id)).toEqual(['a','b']);expect(JSON.stringify(data)).toBe(before);
 });
 it('opens only the questions on that forecast date, excluding other due and future dates',()=>{
  const overdue={...later,id:'past',schedule:{stage:1,lastReviewedOn:'2026-12-20',dueOn:'2026-12-23'}};
  const future={...later,id:'future',schedule:{stage:1,lastReviewedOn:day,dueOn:'2026-12-27'}};
  const questions=[due,overdue,later,future];
  expect(recallQuestionsForDay(questions,day,day).map(q=>q.id)).toEqual(['q','past']);
  expect(recallQuestionsForDay(questions,day,'2026-12-25')).toEqual([later]);
  expect(recallQuestionsForDay(questions,day,'2026-12-27')).toEqual([future]);
  for(const invalid of ['2026-12-23','2026-12-31','2026-02-30','wrong'])expect(recallQuestionsForDay(questions,day,invalid)).toEqual([]);
  expect(recallQuestionsForDay(questions,'wrong',day)).toEqual([]);
  expect(recallWeek([card('a','Exam','',{revisionQuestions:questions})],day).map(row=>row.count)).toEqual([2,1,0,1,0,0,0]);
 });
 it('supports a week with nothing due today, but refuses stale day, owner, zone or changed counts',()=>{
  const a=card('a','Exam','',{revisionQuestions:[later]});const seed=makeRecallWeekSeed([a],owner,day,zone)!;
  expect(seed.week[0].count).toBe(0);expect(seed.week[1].count).toBe(1);
  expect(verifyRecallWeekSeed(seed,owner,day,zone,[a])).toBe(true);
  expect(verifyRecallWeekSeed(seed,'b',day,zone,[a])).toBe(false);
  expect(verifyRecallWeekSeed(seed,owner,day,'UTC',[a])).toBe(false);
  expect(verifyRecallWeekSeed(seed,owner,'2026-12-25',zone,[a])).toBe(false);
  expect(verifyRecallWeekSeed(seed,owner,day,zone,[{...a,revisionQuestions:[due]}])).toBe(false);
  expect(makeRecallWeekSeed([a,a],owner,day,zone)).toBeNull();
 });
});
