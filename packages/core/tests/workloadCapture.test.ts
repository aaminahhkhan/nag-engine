import {describe, expect, it} from 'vitest';
import {captureWorkload} from '../src';

describe('X’s mixed teaching and study intake',()=>{
  it('separates three grades, board prep and personal exams without guessing dates',()=>{
    const result=captureWorkload('I have lots to do. I have to make test for 10th 9th and 2nd year. I already made some, but need a new one for second term and to make them prepare for board. Also I have my own exams in January I need to prepare for.');
    expect(result?.items.map(item=>item.title)).toEqual([
      'Grade 10: draft second-term test','Grade 9: draft second-term test','Second year: draft second-term test',
      'Plan board prep for students','January exams',
    ]);
    expect(result?.items.every(item=>item.dueDate==='')).toBe(true);
    expect(result?.needsSubjects).toBe(true);
  });
  it('handles comma-separated classes and does not confuse a teaching test with an exam card',()=>{
    const result=captureWorkload('I need to draft tests for Grade 9, class X, and 2nd year.');
    expect(result?.items.map(item=>item.kind)).toEqual(['project','project','project']);
    expect(result?.needsSubjects).toBe(false);
  });
  it('does not infer obligations from past work, unrelated dates, or direct negation',()=>{
    expect(captureWorkload('I finished the tests for grade 9. My exams are over.')).toBeNull();
    expect(captureWorkload('I don’t have to make tests for Grade 9.')).toBeNull();
    expect(captureWorkload('I picked up my book in January.')).toBeNull();
  });
  it('offers an undated personal exam draft when the month is known',()=>{
    expect(captureWorkload('My exams are in January.')?.items).toEqual([{kind:'exam',title:'January exams',dueDate:'',nextStep:''}]);
  });
});

describe('X reviews an explicitly dated personal exam', () => {
  it.each(['I have Calculus exam on 15th January 2031.', 'My Calculus exam is on 2031-01-15.'])('captures %s', message => {
    expect(captureWorkload(message)).toEqual({needsSubjects:true,items:[
      {kind:'exam',title:'Calculus exam',dueDate:'2031-01-15',nextStep:''},
    ]});
  });
  it.each(['I have Calculus exam on 31 February 2027', 'I have Calculus exam on 03/04/2027',
    'I have no Calculus exam on 15 January 2031', 'I have a test to make for students on 15 January 2031'])('does not guess from %s', message => {
      expect(captureWorkload(message)).toBeNull();
    });
});

import {captureRelativeExam} from '../src/planner/workloadCapture';
describe('relative personal exam announcement',()=>{
 const today='2026-12-24'; // Thursday, profile calendar
 it('drafts clear days using the profile calendar',()=>{
  expect(captureRelativeExam('I have Calculus exam tomorrow',today)?.item.dueDate).toBe('2026-12-25');
  expect(captureRelativeExam('My Software testing exam is on Monday',today)?.item.dueDate).toBe('2026-12-28');
  expect(captureRelativeExam('I have an exam today',today)).toMatchObject({needsTitle:true,item:{title:'Exam',dueDate:today}});
 });
 it('never guesses next or same-day weekdays, including across year boundaries',()=>{
  expect(captureRelativeExam('I have an exam next Thursday',today)).toMatchObject({needsTitle:true,item:{dueDate:''},dateChoices:['2026-12-31','2027-01-07']});
  expect(captureRelativeExam('My Calculus exam is next Friday',today)?.dateChoices).toEqual(['2026-12-25','2027-01-01']);
  expect(captureRelativeExam('My Calculus exam is Thursday',today)?.dateChoices).toEqual([today,'2026-12-31']);
 });
 it.each(['I have no exam tomorrow','I have to make an exam tomorrow','I have student exams tomorrow','I have a test tomorrow','My exam was cancelled tomorrow'])('refuses %s',message=>expect(captureRelativeExam(message,today)).toBeNull());
});

import {captureProjectDraft,reviewedProjectMatches} from '../src';
describe('explicit project and goal drafts',()=>{
 const today='2026-12-24';
 it('keeps only authored project card details, not a task',()=>{
  expect(captureProjectDraft('Add project: Portfolio update due tomorrow; next: Draft a case study',today)).toEqual({
   kind:'draft',item:{kind:'project',title:'Portfolio update',dueDate:'2026-12-25',nextStep:'Draft a case study'},phrase:'tomorrow',dateChoices:[]});
  expect(captureProjectDraft('Add goal: Learn Kotlin',today)).toEqual({
   kind:'draft',item:{kind:'project',title:'Learn Kotlin',dueDate:'',nextStep:''},phrase:null,dateChoices:[]});
  expect(captureProjectDraft('Create project: HCI report due 29 January 2027; next step: Draw diagram.',today)).toMatchObject({item:{dueDate:'2027-01-29',nextStep:'Draw diagram.'}});
 });
 it('offers exact profile-calendar choices rather than guessing next/this weekday',()=>{
  expect(captureProjectDraft('My Mobile app project is due next Thursday',today)).toMatchObject({item:{title:'Mobile app project',dueDate:''},dateChoices:['2026-12-31','2027-01-07']});
  expect(captureProjectDraft('I have a Robotics project due Monday',today)).toMatchObject({item:{title:'Robotics project',dueDate:'2026-12-28'},dateChoices:[]});
  expect(captureProjectDraft('Add project: UI work due Thursday',today)).toMatchObject({item:{dueDate:''},dateChoices:['2026-12-24','2026-12-31']});
 });
 it.each(['Add project','Add project:','My project is due tomorrow','I have a project due tomorrow','Add project: due Monday','Add project: X Friday','Add project: X\nAdd task: Y','Add project: X due 2026-02-31','Add project: X due yesterday','Add project: X due 2026-12-23',
  'Add project: X due next month','Add project: X due 2027-01-01 at 4 pm','Add goal: X; Add task: Import','Add project: X; next:','Add project: X tomorrow','Add project: X due',
  'Add project: X; next: Step; next: Another','Add project: '+ 'x'.repeat(101)])('clarifies malformed request %s',text=>expect(captureProjectDraft(text,today)).toEqual({kind:'clarify'}));
 it.each(['My project was cancelled','I have no Robotics project due tomorrow','I have to submit a project due tomorrow','My Robotics project is not due tomorrow','Add task: Portfolio update tomorrow','Move my Software testing exam to tomorrow','Add learning steps to Kotlin: Lesson: Basics','I need to make tests for grade 9'])('leaves unrelated chat alone %s',text=>expect(captureProjectDraft(text,today)).toBeNull());
 it('matches project titles conservatively and never conflates a same-named exam',()=>{
  const base={dueDate:'',nextStep:'',progress:[]};
  const cards=[{...base,id:'p',title:'Existing work',kind:'project' as const},{...base,id:'e',title:'Existing work',kind:'exam' as const},{...base,id:'old',title:' existing  work ',kind:'project' as const,completed:true}];
  expect(reviewedProjectMatches(cards,{...base,title:'EXISTING WORK project',kind:'project'}).map(c=>c.id)).toEqual(['p','old']);
 });
});

import {captureCardBatch,newCardBatchConflict,type ProjectCard} from '../src';
describe('explicit mixed card review',()=>{
 const today='2026-12-24';
 it('captures multiple distinct named cards and exact/ambiguous dates separately',()=>{
  const result=captureCardBatch('Add cards: exam: Networks due tomorrow; exam: HCI due next Friday; project: Grade 10 tests due 2027-01-04 | next: Draft questions',today);
  expect(result).toEqual({kind:'draft',rows:[
   {item:{kind:'exam',title:'Networks',dueDate:'2026-12-25',nextStep:''},phrase:'tomorrow',dateChoices:[],needsTitle:false},
   {item:{kind:'exam',title:'HCI',dueDate:'',nextStep:''},phrase:'next Friday',dateChoices:['2026-12-25','2027-01-01'],needsTitle:false},
   {item:{kind:'project',title:'Grade 10 tests',dueDate:'2027-01-04',nextStep:'Draft questions'},phrase:'2027-01-04',dateChoices:[],needsTitle:false}
  ]});
 });
 it('recognizes complete natural separated announcements and keeps unknown dates',()=>{
  expect(captureCardBatch('I have Calculus exam tomorrow; My Portfolio project is due next Thursday',today)).toMatchObject({kind:'draft',rows:[{item:{kind:'exam',title:'Calculus exam',dueDate:'2026-12-25'}},{item:{kind:'project',title:'Portfolio project',dueDate:''},dateChoices:['2026-12-31','2027-01-07']}]});
  expect(captureCardBatch('Add cards: exam: SQE; project: FYP',today)).toMatchObject({kind:'draft',rows:[{item:{dueDate:''}},{item:{dueDate:''}}]});
 });
 it.each(['Add cards','Add cards: exam: X','Add cards: exam: X due yesterday; project: Y','Add cards: exam: X; task: Y','Add cards: exam: X; project: Y due 9','Add cards: exam: X;; project: Y','Add cards: exam: X; project: Y | send it','Add cards: exam: Exam; project: Y','Add cards: '+Array.from({length:7},(_,i)=>'exam: E'+i).join('; ')])('refuses the whole malformed batch %s',s=>expect(captureCardBatch(s,today)).toEqual({kind:'clarify'}));
 it('leaves singular next steps and task batches on their existing route',()=>{
  expect(captureCardBatch('Add project: Portfolio due tomorrow; next: draft title',today)).toBeNull();
  expect(captureCardBatch('Add tasks: Read 20 minutes; Write notes',today)).toBeNull();
 });
 it('rejects edited same-kind duplicates or archived/closed existing names without conflating project and exam',()=>{
  const saved:ProjectCard={id:'x',kind:'exam',title:'Networks exam',dueDate:'',nextStep:'',progress:[],completed:true};
  const draft={kind:'exam' as const,title:'Networks',dueDate:'',nextStep:''};
  expect(newCardBatchConflict([saved],[draft])).toBe('Networks');
  expect(newCardBatchConflict([],[draft,{...draft,title:'Networks exam'}])).toBe('Networks exam');
  expect(newCardBatchConflict([saved],[{...draft,kind:'project'}])).toBeNull();
 });
});
