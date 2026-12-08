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
