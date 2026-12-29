import {describe,expect,it} from 'vitest';
import {parseLearningRoadmap,applyLearningRoadmap,reviseLearningRoadmapRow,type ProjectCard} from '../src';
const day='2026-12-23';
const card:ProjectCard={id:'course',title:'Kotlin course',kind:'project',dueDate:'2027-01-30',nextStep:'Practice',progress:[],learningPath:[
 {id:'existing',kind:'skill',title:'Basics',minutes:null,prerequisites:[],completedOn:day},
 {id:'waiting',kind:'practice',title:'Existing exercise',minutes:25,prerequisites:['existing']}]};
const source='Lesson: Collections for 25 min; Practice: Build a list for half an hour\nMilestone: Ship demo';
const rows=()=>{const r=parseLearningRoadmap(source);if('error'in r)throw Error(r.error);return r.rows.map((row,i)=>({...row,id:'new'+i}));};
describe('reviewed learning roadmap',()=>{
 it('captures explicit typed steps, exact estimates and unknown duration',()=>{
  expect(parseLearningRoadmap(source)).toEqual({rows:[{kind:'lesson',title:'Collections',minutes:25},{kind:'practice',title:'Build a list',minutes:30},{kind:'milestone',title:'Ship demo',minutes:null}]});
 });
 it('rejects unknown types, duplicate names, missing/invalid estimates, dates and too many rows',()=>{
  for(const value of ['Lesson: One','Learn collections; Practice: Other','Lesson: A; Skill: a','Lesson: A for 5 hours; Practice: B','Lesson: A for 25; Practice: B','Lesson: A tomorrow; Practice: B',Array.from({length:9},(_,i)=>'Lesson: '+i).join(';')])
   expect(parseLearningRoadmap(value),value).toHaveProperty('error');
 });
 it('appends only selected rows, preserving existing history and explicitly chaining in selected order',()=>{
  const r=applyLearningRoadmap(card,[rows()[0],rows()[2]],true,day);
  expect(r).toHaveProperty('card');if('error'in r)throw Error(r.error);
  expect(r.steps.map(s=>s.prerequisites)).toEqual([[],['new0']]);
  expect(r.card.learningPath?.slice(0,2)).toEqual(card.learningPath);
  expect(r.card.learningPath?.map(s=>s.id)).toEqual(['existing','waiting','new0','new2']);
  expect(r.steps.every(s=>!s.completedOn)).toBe(true);
  expect(card.learningPath).toHaveLength(2);
 });
 it('default leaves prerequisites independent and refuses invalid or duplicate appends atomically',()=>{
  const r=applyLearningRoadmap(card,rows(),false,day);if('error'in r)throw Error(r.error);
  expect(r.steps.every(s=>s.prerequisites.length===0)).toBe(true);
  expect(applyLearningRoadmap(card,[rows()[0],{...rows()[1],title:'Basics'}],true,day)).toHaveProperty('error');
  expect(applyLearningRoadmap(card,[rows()[0],{...rows()[1],id:'new0'}],true,day)).toHaveProperty('error');
  expect(applyLearningRoadmap(card,[{...rows()[0],id:'existing'}],false,day)).toHaveProperty('error');
  expect(applyLearningRoadmap({...card,completed:true},rows(),true,day)).toHaveProperty('error');
  expect(applyLearningRoadmap(card,rows(),false,'bad')).toHaveProperty('error');
  expect(card.learningPath).toHaveLength(2);
 });
});


it('reviews explicit advisory dates in a batch without reading unsupported date prose or changing old progress',()=>{
 const parsed=parseLearningRoadmap('Lesson: Collections for 25 min | target: 2027-01-03; Milestone: Ship demo | target: 2027-01-05');
 expect(parsed).toEqual({rows:[{kind:'lesson',title:'Collections',minutes:25,targetDate:'2027-01-03'},{kind:'milestone',title:'Ship demo',minutes:null,targetDate:'2027-01-05'}]});
 if('error'in parsed)throw Error(parsed.error);
 const selection=parsed.rows.map((row,i)=>({...row,id:'target-'+i}));
 const r=applyLearningRoadmap(card,selection,true,day);if('error'in r)throw Error(r.error);
 expect(r.steps.map(s=>[s.targetDate,s.prerequisites,s.completedOn])).toEqual([['2027-01-03',[],undefined],['2027-01-05',['target-0'],undefined]]);
 expect(r.card.learningPath?.slice(0,2)).toEqual(card.learningPath);
 expect(applyLearningRoadmap(card,[selection[0],{...selection[1],targetDate:'2027-01-31'}],true,day)).toHaveProperty('error');
 for(const bad of ['Milestone: Demo | target: tomorrow; Lesson: Read','Milestone: Demo | target: 2027-02-30; Lesson: Read','Milestone: Demo due 2027-01-05; Lesson: Read','Milestone: Demo | target: 2027-01-05 | target: 2027-01-06; Lesson: Read'])expect(parseLearningRoadmap(bad),bad).toHaveProperty('error');
});

it('revises one draft row with stable id, exact editable text and unchanged peers',()=>{
 const original=rows(),r=reviseLearningRoadmapRow(card,original,'new1',{kind:'review',title:'Review examples',minutes:'35',targetDate:'2027-01-05'});
 if('error'in r)throw Error(r.error);
 expect(r.rows).toEqual([original[0],{id:'new1',kind:'review',title:'Review examples',minutes:35,targetDate:'2027-01-05'},original[2]]);
 expect(parseLearningRoadmap(r.text)).toEqual({rows:r.rows.map(({id,...row})=>row)});
 expect(original[1].title).toBe('Build a list');
 const cleared=reviseLearningRoadmapRow(card,r.rows,'new1',{kind:'review',title:'Review examples',minutes:'',targetDate:''});
 expect(cleared).toMatchObject({rows:[original[0],{id:'new1',kind:'review',title:'Review examples',minutes:null},original[2]]});
 if('error'in cleared)throw Error(cleared.error);
 expect(cleared.rows[1]).not.toHaveProperty('targetDate');
 const saved=applyLearningRoadmap(card,[r.rows[0],r.rows[1]],true,day);
 expect(saved).toMatchObject({steps:[{id:'new0',prerequisites:[]},{id:'new1',prerequisites:['new0']}]});
});
it('refuses duplicate, ambiguous, invalid and missing row edits without rewriting the draft',()=>{
 const original=rows(),base={kind:'lesson' as const,title:'Revised',minutes:'25',targetDate:''};
 for(const edit of [{title:'collections'},{title:'Basics'},{title:'Read tomorrow'},{title:'Read; Skill: Add another'},{title:'Read | target: 2027-01-05'},{title:'Read for 15 min'},{minutes:'0'},{minutes:'240.5'},{targetDate:'2027-02-30'},{targetDate:'2027-02-01'}]){
  expect(reviseLearningRoadmapRow(card,original,'new1',{...base,...edit})).toHaveProperty('error');
 }
 expect(reviseLearningRoadmapRow(card,original,'missing',base)).toHaveProperty('error');
 expect(original).toEqual(rows());
});
