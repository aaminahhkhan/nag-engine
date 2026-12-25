import {describe,it,expect} from 'vitest';
import {projectBriefIntent,datedProjectBriefIntent,projectBrief,type ProjectCard} from '../src';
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

describe('exact future saved card dates',()=>{
 const date='2027-01-29';
 it('recognizes date-specific read only and refuses bad dates',()=>{
  const review=(scope:'study'|'deadlines'|'both',kind:'all'|'exam'|'project'='all')=>({kind:'review',request:{kind,date:{day:date,scope}}});
  expect(datedProjectBriefIntent('Show my study on January 29, 2027',today)).toEqual(review('study'));
  expect(datedProjectBriefIntent('What deadlines do I have on 29th Jan 2027?',today)).toEqual(review('deadlines'));
  expect(datedProjectBriefIntent('Show my study and deadlines on 2027-01-29',today)).toEqual(review('both'));
  expect(datedProjectBriefIntent('Show my exam deadlines for January 29 2027',today)).toEqual(review('deadlines','exam'));
  expect(datedProjectBriefIntent('Show my project deadlines on Jan 29 2027',today)).toEqual(review('deadlines','project'));
  expect(datedProjectBriefIntent('Show my study on January 29',today)).toEqual({kind:'clarify'});
  expect(datedProjectBriefIntent('What deadlines do I have on February 30, 2027?',today)).toEqual({kind:'clarify'});
  expect(datedProjectBriefIntent('Show my study on January 29, 2028',today)).toEqual({kind:'outside',day:'2028-01-29'});
  expect(datedProjectBriefIntent('Show my study on December 23, 2026',today)).toEqual({kind:'outside',day:'2026-12-23'});
  for(const text of ['Plan my study January 29 2027','Show my exams','Show my deadlines','Add task: Study tomorrow'])expect(datedProjectBriefIntent(text,today)).toBeNull();
 });
 it('shows only saved exact date, excludes completed cards, preserves real clock and status',()=>{
  const examLater={...exam,dueDate:date,studyPlan:{targetMinutes:60,sessions:[
   {id:'other',day:'2027-01-28',topic:'Other day',minutes:10,complete:false},
   {id:'a',day:date,topic:'Testing',minutes:35,complete:false,plannedTime:'09:00'},
   {id:'b',day:date,topic:'Already checked',minutes:15,complete:true},
  ]}};
  const projectLater={...base,dueDate:date};
  const done={...base,id:'done',dueDate:date,completed:true};
  const cards=[examLater,projectLater,done],before=JSON.stringify(cards);
  const rows=projectBrief(cards,{kind:'all',date:{day:date,scope:'both'}},today,'Asia/Karachi');
  expect(rows.map(r=>r.id).sort()).toEqual(['a','b']);
  expect(rows.find(r=>r.id==='b')?.dateItems).toEqual({deadline:true,study:[{id:'a',topic:'Testing',minutes:35,clock:'09:00',clockNeedsReview:false,complete:false},{id:'b',topic:'Already checked',minutes:15,clock:null,clockNeedsReview:false,complete:true}]});
  expect(projectBrief(cards,{kind:'all',date:{day:date,scope:'study'}},today,'Asia/Karachi').map(r=>r.id)).toEqual(['b']);
  expect(projectBrief(cards,{kind:'project',date:{day:date,scope:'deadlines'}},today,'Asia/Karachi').map(r=>r.id)).toEqual(['a']);
  expect(projectBrief(cards,{kind:'all',date:{day:'2027-02-05',scope:'both'}},today,'Asia/Karachi')).toEqual([]);
  expect(JSON.stringify(cards)).toBe(before);
 });
 it('keeps invalid or repeated wall clocks unverified in exact saved-date recap',()=>{
  const ambiguous={...exam,dueDate:'2027-11-07',studyPlan:{targetMinutes:30,sessions:[{id:'fold',day:'2027-11-07',topic:'Uncertain clock',minutes:30,complete:false,plannedTime:'01:30'}]}};
  expect(projectBrief([ambiguous],{kind:'all',date:{day:'2027-11-07',scope:'both'}},'2027-11-06','America/New_York')[0].dateItems?.study).toEqual([{id:'fold',topic:'Uncertain clock',minutes:30,clock:null,clockNeedsReview:true,complete:false}]);
 });
});
