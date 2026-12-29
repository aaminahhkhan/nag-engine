import {describe,it,expect} from 'vitest';
import {applyLearningChange,validLearningPath,parseLearningStep,learningPathSummary,learningForChat,learningChatIntent,projectBriefIntent,datedLearningTargets,learningTargetLabel,nextLearningTaskDraft,checkProjectEdit,type LearningStep,type ProjectCard} from '../src';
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

describe('ready learning Agenda draft',()=>{
 it('selects the first saved ready step in due-date order without guessing minutes',()=>{
  expect(learningChatIntent('Draft my next learning task')).toBe('draft');
  expect(learningChatIntent('Plan my next learning step.')).toBe('draft');
  expect(learningChatIntent('Add my next learning step to Agenda')).toBe('draft');
  const later={...project,id:'later',dueDate:'2027-02-01'};
  const ready=nextLearningTaskDraft([later,project],today,[]);
  expect(ready).toMatchObject({card:{id:'p'},step:{id:'a',minutes:null},duplicate:false});
  const after=changed(applyLearningChange(project,{kind:'complete',expected:a},today));
  expect(nextLearningTaskDraft([after],today,[])).toMatchObject({step:{id:'b',minutes:25}});
 });
 it('does not count future prerequisite evidence, completed projects or duplicate identities',()=>{
  const future={...project,learningPath:[{...a,completedOn:nextDay},b,c]};
  expect(nextLearningTaskDraft([future],today,[])).toBeNull();
  expect(nextLearningTaskDraft([project,project],today,[])).toBeNull();
  expect(nextLearningTaskDraft([{...project,completed:true}],today,[])).toBeNull();
  expect(nextLearningTaskDraft([project],'bad',[])).toBeNull();
 });
 it('recognizes an exact same-day task without choosing a different step or mutating anything',()=>{
  const snapshot=JSON.stringify(project);
  expect(nextLearningTaskDraft([project],today,[{title:' READ  KOTLIN ',occurrence_date:today}])).toMatchObject({step:{id:'a'},duplicate:true});
  expect(nextLearningTaskDraft([project],today,[{title:'Read Kotlin',occurrence_date:nextDay}])).toMatchObject({duplicate:false});
  expect(JSON.stringify(project)).toBe(snapshot);
 });
});


describe('advisory dated project targets',()=>{
 it('validates exact optional dates, refuses new dates past project deadline, and retains legacy shape',()=>{
  expect(parseLearningStep({id:'x',kind:'milestone',title:'Demo',minutes:'',prerequisites:[],targetDate:'2027-01-05'})).toEqual({step:{id:'x',kind:'milestone',title:'Demo',minutes:null,prerequisites:[],targetDate:'2027-01-05'}});
  expect(parseLearningStep({id:'x',kind:'milestone',title:'Demo',minutes:'',prerequisites:[],targetDate:'2027-02-30'})).toHaveProperty('error');
  expect(parseLearningStep({id:'x',kind:'milestone',title:'Demo',minutes:'',prerequisites:[],targetDate:''})).toEqual({step:{id:'x',kind:'milestone',title:'Demo',minutes:null,prerequisites:[]}});
  expect(applyLearningChange(project,{kind:'save',expected:a,step:{...a,targetDate:'2027-01-11'}},today)).toHaveProperty('error');
  expect(validLearningPath([{...a,targetDate:'2027-02-30'}])).toBe(false);
  expect(validLearningPath([a,b,c])).toBe(true);
 });
 it('keeps advisory targets and completion dates separate, reports moved-deadline conflict, refuses peer-stale edits',()=>{
  const next=changed(applyLearningChange(project,{kind:'save',expected:a,step:{...a,targetDate:'2026-12-24'}},today));
  expect(applyLearningChange(next,{kind:'save',expected:a,step:{...a,targetDate:'2026-12-25'}},today)).toHaveProperty('error');
  const done=changed(applyLearningChange(next,{kind:'complete',expected:next.learningPath![0]},'2026-12-25'));
  expect(done.learningPath![0]).toMatchObject({targetDate:'2026-12-24',completedOn:'2026-12-25'});
  const undone=changed(applyLearningChange(done,{kind:'undo',expected:done.learningPath![0]},'2026-12-26'));
  expect(undone.learningPath![0]).toMatchObject({targetDate:'2026-12-24'});
  expect(undone.learningPath![0].completedOn).toBeUndefined();
  expect(learningTargetLabel(undone.learningPath![0],{...undone,dueDate:'2026-12-23'},'2026-12-25')).toBe('Target passed: 24 Dec 2026 · After project deadline');
  expect(learningTargetLabel(a,project,today)).toBeNull();
  expect(undone.progress).toEqual(project.progress);
 });
 it('lists only exact open owned project targets, in date order, without inventing readiness',()=>{
  const card={...project,learningPath:[{...a,targetDate:'2026-12-24'},{...b,targetDate:'2026-12-23'},c]};
  expect(datedLearningTargets([card],today).map(r=>[r.step.id,r.waiting,r.label])).toEqual([['b',true,'Target today: 23 Dec 2026 · Prerequisite has a later target'],['a',false,'Target: 24 Dec 2026']]);
  expect(datedLearningTargets([card,card],today)).toEqual([]);
  expect(datedLearningTargets([{...card,completed:true}],today)).toEqual([]);
  expect(datedLearningTargets([{...card,learningPath:[{...a,targetDate:'2026-12-24',completedOn:today},b,c]}],today)).toEqual([]);
  expect(learningChatIntent('Show my project milestones')).toBe('targets');
  expect(projectBriefIntent('Show my project milestones')).toBeNull();
  expect(projectBriefIntent('Open project: milestones')).toMatchObject({kind:'project',title:'milestones'});
 });
});
