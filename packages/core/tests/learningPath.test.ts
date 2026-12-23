import {describe,it,expect} from 'vitest';
import {applyLearningChange,validLearningPath,parseLearningStep,learningPathSummary,learningForChat,learningChatIntent,checkProjectEdit,type LearningStep,type ProjectCard} from '../src';
const today='2026-12-23',nextDay='2026-12-24';
const a:LearningStep={id:'a',kind:'skill',title:'Read Kotlin',minutes:null,prerequisites:[]};
const b:LearningStep={id:'b',kind:'practice',title:'Build a list',minutes:25,prerequisites:['a']};
const c:LearningStep={id:'c',kind:'milestone',title:'Finish demo',minutes:30,prerequisites:['b']};
const project:ProjectCard={id:'p',kind:'project',title:'Kotlin course',dueDate:'2027-01-10',nextStep:'',progress:[],learningPath:[a,b,c]};
function changed(result:ReturnType<typeof applyLearningChange>){if('error'in result)throw Error(result.error);return result.card;}
describe('learning path',()=>{
 it('supports real sequential skill, lesson, practice, review and milestone without fabricated default durations',()=>{
  expect(parseLearningStep({id:'lesson',kind:'lesson',title:'  Lesson one ',minutes:'',prerequisites:[]})).toEqual({step:{id:'lesson',kind:'lesson',title:'Lesson one',minutes:null,prerequisites:[]}});
  expect(parseLearningStep({id:'bad',kind:'review',title:'Review',minutes:'-4',prerequisites:[]})).toHaveProperty('error');
  expect(validLearningPath(project.learningPath)).toBe(true);
  expect(learningPathSummary(project.learningPath!).ready.map(s=>s.id)).toEqual(['a']);
  expect(learningPathSummary(project.learningPath!).blocked.map(s=>s.id)).toEqual(['b','c']);
 });
 it('allows explicit dated progression and reviewable undo, but never completes locked dependents',()=>{
  expect(applyLearningChange(project,{kind:'complete',expected:b},today)).toHaveProperty('error');
  const first=changed(applyLearningChange(project,{kind:'complete',expected:a},today));
  expect(first.learningPath![0].completedOn).toBe(today);
  expect(first.progress).toEqual([]); // no fake course reward or completion event
  const second=changed(applyLearningChange(first,{kind:'complete',expected:b},nextDay));
  expect(learningPathSummary(second.learningPath!).ready.map(s=>s.id)).toEqual(['c']);
  expect(applyLearningChange(second,{kind:'undo',expected:second.learningPath![0]},nextDay)).toHaveProperty('error');
  const undone=changed(applyLearningChange(second,{kind:'undo',expected:second.learningPath![1]},nextDay));
  expect(undone.learningPath![1].completedOn).toBeUndefined();
  expect(applyLearningChange(undone,{kind:'complete',expected:b},'invalid')).toHaveProperty('error');
 });
 it('rejects stale review, circular prerequisites, duplicates, missing prerequisite, and removal of evidence',()=>{
  expect(applyLearningChange(project,{kind:'save',expected:a,step:{...a,prerequisites:['c']}},today)).toHaveProperty('error');
  expect(applyLearningChange(project,{kind:'save',expected:b,step:{...b,prerequisites:['missing']}},today)).toHaveProperty('error');
  expect(applyLearningChange(project,{kind:'save',expected:null,step:{...b,id:'copy',title:' BUILD  A LIST '}},today)).toHaveProperty('error');
  expect(applyLearningChange(project,{kind:'remove',expected:a},today)).toHaveProperty('error');
  const edited=changed(applyLearningChange(project,{kind:'save',expected:b,step:{...b,minutes:40}},today));
  expect(applyLearningChange(edited,{kind:'save',expected:b,step:{...b,minutes:15}},today)).toHaveProperty('error');
  expect(applyLearningChange({...project,completed:true},{kind:'complete',expected:a},today)).toHaveProperty('error');
  expect(checkProjectEdit(project,{...project,kind:'exam'})).toContain('learning path');
 });
 it('uses only saved active courses and ready steps in read-only chat',()=>{
  expect(learningChatIntent('What should I learn next?')).toBe('next');
  expect(learningChatIntent('Show my learning progress.')).toBe('progress');
  expect(learningChatIntent('I hate learning')).toBeNull();
  expect(learningForChat([project,{...project,id:'closed',completed:true},{...project,id:'no',learningPath:[]}]).map(x=>[x.card.id,x.ready[0].title])).toEqual([['p','Read Kotlin']]);
 });
});
