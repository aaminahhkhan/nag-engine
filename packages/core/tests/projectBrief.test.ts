import {describe,it,expect} from 'vitest';
import {projectBriefIntent,projectBrief,type ProjectCard} from '../src';
const today='2026-12-24';
const base:ProjectCard={id:'a',title:'FYP',kind:'project',dueDate:'2027-01-02',nextStep:'Test the demo',progress:[{id:'p',date:'2026-12-22',note:'Saved baseline'}]};
const exam:ProjectCard={id:'b',title:'FYP',kind:'exam',dueDate:'2026-12-23',nextStep:'Revise chapters',progress:[],chapters:[{id:'c',subject:'SE',title:'Testing',estimatedMinutes:20,difficulty:'easy',status:'reviewed'}],studyPlan:{targetMinutes:60,sessions:[{id:'s',day:'2026-12-23',topic:'Testing',minutes:20,complete:true},{id:'up',day:'2026-12-25',topic:'Next',minutes:25,complete:false,plannedTime:'09:00'}]}};
describe('read-only exact project and exam overview',()=>{
 it('handles explicit natural requests without misclassifying edits or tasks',()=>{
  expect(projectBriefIntent('What exams do I have?')).toEqual({kind:'exam',completed:false});
  expect(projectBriefIntent('Show my completed projects')).toEqual({kind:'project',completed:true});
  expect(projectBriefIntent('What’s my next step for project: FYP?')).toEqual({kind:'project',title:'FYP'});
  expect(projectBriefIntent('When is my exam FYP?')).toEqual({kind:'exam',title:'FYP'});
  expect(projectBriefIntent('Show my deadlines')).toEqual({kind:'all',completed:false});
  for(const text of ['Add: show projects','Move my project FYP','when is my next exam','what was my study progress','delete project FYP'])expect(projectBriefIntent(text)).toBeNull();
 });
 it('uses exact names, separates kind, retains duplicates and never assumes progress from history',()=>{
  const cards=[base,exam,{...base,id:'c',dueDate:'',completed:true}];
  expect(projectBrief(cards,{kind:'all',title:' fyp '},today,'Asia/Karachi').map(c=>c.id)).toEqual(['b','a','c']);
  expect(projectBrief(cards,{kind:'project',title:'fy'},today,'Asia/Karachi')).toEqual([]);
  expect(projectBrief(cards,{kind:'project'},today,'Asia/Karachi')).toMatchObject([{id:'a',complete:false,nextStep:'Test the demo',recentProgress:{date:'22 Dec 2026',note:'Saved baseline'},progressCount:1}]);
  expect(projectBrief(cards,{kind:'project',completed:true},today,'Asia/Karachi')).toMatchObject([{id:'c',complete:true,nextStep:null,dueLabel:'No deadline saved'}]);
  expect(projectBrief(cards,{kind:'exam'},today,'Asia/Karachi')[0].study).toContain('1 of 1 chapters marked reviewed · 20 min recorded complete · Next saved session: 25 Dec 2026 at 09:00 · 25 min');
  expect(projectBrief(cards,{kind:'exam'},today,'Asia/Karachi')[0].dueLabel).toContain('Date passed');
  expect(projectBrief(cards,{kind:'all'},'bad','Asia/Karachi')).toEqual([]);
  const ambiguous={...exam,studyPlan:{targetMinutes:30,sessions:[{id:'a',day:'2027-11-07',topic:'Uncertain',minutes:30,complete:false,plannedTime:'01:30'}]}};
  expect(projectBrief([ambiguous],{kind:'exam'},'2027-11-06','America/New_York')[0].study).toContain('Clock needs review');

 });
});
