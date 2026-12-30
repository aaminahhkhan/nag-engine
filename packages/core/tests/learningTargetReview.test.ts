import {describe,expect,it} from 'vitest';
import {learningTargetReviewRows,filterLearningTargetReview,type ProjectCard,type LearningStep} from '../src';
const today='2026-12-23';
const step=(id:string,title:string,targetDate?:string,prerequisites:string[]=[],completedOn?:string):LearningStep=>({id,title,kind:'lesson',minutes:20,prerequisites,...(targetDate?{targetDate}:{}),...(completedOn?{completedOn}:{})});
const card=(id:string,title:string,path:LearningStep[],extra:Partial<ProjectCard>={}):ProjectCard=>({id,title,kind:'project',dueDate:'2027-01-10',nextStep:'',completed:false,progress:[],learningPath:path,...extra});
describe('complete private roadmap target review',()=>{
 it('projects every open dated active target and separates passed, today and upcoming from checked or undated',()=>{
  const a=card('A','Garden',[step('done','Checked','2026-12-21',[],'2026-12-22'),step('past','Past','2026-12-22',['done']),step('today','Today',today,['past']),step('later','Later','2027-01-11'),step('none','Undated')]);
  const b=card('B','Portfolio',[step('b1','Feedback','2026-12-24'),step('b2','Submit','2026-12-28',['b1']),step('b3','Review','2026-12-29')]);
  const rows=learningTargetReviewRows([a,b,card('C','Archive',[step('c','Hidden','2026-12-23')],{archived:{day:today,zone:'UTC'}}),card('D','Completed',[step('d','Hidden','2026-12-23')],{completed:true})],today)!;
  expect(rows.map(r=>r.step.id)).toEqual(['past','today','b1','b2','b3','later']);
  expect(rows.map(r=>r.waiting)).toEqual([false,true,false,true,false,false]);
  expect(filterLearningTargetReview(rows,'passed').map(r=>r.step.id)).toEqual(['past']);
  expect(filterLearningTargetReview(rows,'upcoming').map(r=>r.step.id)).toEqual(['today','b1','b2','b3','later']);
  expect(rows.at(-1)?.label).toContain('After project deadline');
  expect(rows.every(r=>r.canOpen)).toBe(true);
 });
 it('fails closed for invalid, duplicated and future-completion active paths rather than silently omitting them',()=>{
  const a=card('A','Garden',[step('a','Draft',today)]);
  expect(learningTargetReviewRows([a,a],today)).toBeNull();
  expect(learningTargetReviewRows([a,card('B','Broken',[step('b','Lost',today,['missing'])])],today)).toBeNull();
  expect(learningTargetReviewRows([a,card('B','Future',[step('b','Future',today,[],'2026-12-24')])],today)).toBeNull();
  expect(learningTargetReviewRows([a],'bad')).toBeNull();
  expect(learningTargetReviewRows([a,card('B','Broken deadline',[],{dueDate:'2026-02-30'})],today)).toBeNull();
 });
 it('retains distinct same-name targets with different deadlines but refuses indistinguishable visible rows',()=>{
  const a=card('A','Garden',[step('a','Outline',today)]),b=card('B','garden',[step('b','Outline',today)]);
  expect(learningTargetReviewRows([a,b],today)?.map(r=>r.canOpen)).toEqual([false,false]);
  expect(learningTargetReviewRows([a,{...b,dueDate:'2027-01-11'}],today)?.every(r=>r.canOpen)).toBe(true);
  expect(learningTargetReviewRows([a,{...b,learningPath:[{...b.learningPath![0],minutes:30}]}],today)?.every(r=>r.canOpen)).toBe(true);
 });
});
