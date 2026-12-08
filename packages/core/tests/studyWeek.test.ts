import { describe, expect, it } from 'vitest';
import { studyWeekBounds, studyWeekSummary, validateStudySession } from '../src';

describe('weekly study planning', () => {
  it('finds the Monday to Sunday window without a time-zone shift', () => {
    expect(studyWeekBounds('2027-01-01')).toEqual({start:'2026-12-28',end:'2027-01-03'});
    expect(studyWeekBounds('2026-12-06')).toEqual({start:'2026-11-30',end:'2026-12-06'});
  });
  it('refuses dates beyond the exam and keeps start dates separate from deadlines', () => {
    expect(validateStudySession('2027-01-30','25','2026-12-08','2027-01-29')).toHaveProperty('error');
    expect(validateStudySession('2026-12-07','25','2026-12-08','2027-01-29')).toHaveProperty('error');
    expect(validateStudySession('2027-02-30','25','2026-12-08','')).toHaveProperty('error');
    expect(validateStudySession('2027-01-29','25','2026-12-08','2027-01-29')).toEqual({minutes:25});
  });
  it('keeps studied time, remaining goal and pending plans separate', () => {
    const sessions = [
      {id:'done',day:'2026-12-08',minutes:25,topic:'Arrays',complete:true},
      {id:'planned',day:'2026-12-09',minutes:30,topic:'Recursion',complete:false},
      {id:'missed',day:'2026-12-07',minutes:35,topic:'Trees',complete:false},
      {id:'separate week',day:'2026-12-14',minutes:30,topic:'Review',complete:false},
      {id:'invalid completed future',day:'2026-12-10',minutes:90,topic:'Review',complete:true},
    ];
    expect(studyWeekSummary({targetMinutes:90,sessions},'2026-12-08'))
      .toMatchObject({done:25,planned:30,remaining:65});
  });
});
