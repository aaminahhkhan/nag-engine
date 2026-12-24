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
