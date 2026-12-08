import { describe, expect, it } from 'vitest';
import { proposeStudyStarter, starterStudyDays } from '../src';

describe('reviewable starter study dates',()=>{
  it('only suggests declared dates that are strictly before the exam, with a break',()=>{
    const today='2026-12-08', exam='2026-12-11';
    expect(starterStudyDays(today,exam)).toEqual(['2026-12-08','2026-12-09','2026-12-10']);
    expect(proposeStudyStarter(today, exam, {sessions:[],targetMinutes:0},[
      {day:today,minutes:25},{day:'2026-12-10',minutes:240},{day:exam,minutes:30},
    ])).toEqual([
      {day:today,minutes:20,topic:'',onAgenda:true,reminderTime:null},
      {day:'2026-12-10',minutes:45,topic:'',onAgenda:true,reminderTime:null},
    ]);
  });
  it('does not add a duplicate session, fill rest-only days or assume a deadline',()=>{
    const today='2026-12-08', plan={targetMinutes:0,sessions:[
      {id:'s',day:today,minutes:20,topic:'NCST',complete:false},
    ]};
    const days=[{day:today,minutes:25},{day:'2026-12-09',minutes:5}];
    expect(proposeStudyStarter(today,'',plan,days)).toEqual([]);
    expect(proposeStudyStarter(today,'2026-12-11',plan,days)).toEqual([]);
  });
  it('extends only by choice and crosses a year without adding dates on or after the exam',()=>{
    const today='2026-12-27', exam='2027-01-07', plan={sessions:[],targetMinutes:0};
    expect(starterStudyDays(today,exam).at(-1)).toBe('2027-01-02');
    expect(starterStudyDays(today,exam,14)).toHaveLength(11);
    expect(starterStudyDays(today,exam,14).at(-1)).toBe('2027-01-06');
    expect(starterStudyDays(today,'2027-02-01',14).at(-1)).toBe('2027-01-09');
    const availability=[{day:'2027-01-04',minutes:25},{day:exam,minutes:60}];
    expect(proposeStudyStarter(today,exam,plan,availability)).toEqual([]);
    expect(proposeStudyStarter(today,exam,plan,availability,14)).toEqual([
      {day:'2027-01-04',minutes:20,topic:'',onAgenda:true,reminderTime:null},
    ]);
  });
  it('keeps second-week occupied and rest-only days clear and prevents duplicate dates',()=>{
    const today='2026-12-27', exam='2027-02-01', plan={targetMinutes:0,sessions:[
      {id:'s',day:'2027-01-04',minutes:20,topic:'Booked',complete:false},
    ]};
    const availability=[
      {day:'2027-01-04',minutes:60},{day:'2027-01-05',minutes:5},
      {day:'2027-01-06',minutes:30},{day:'2027-01-06',minutes:60},{day:'2027-01-10',minutes:90},
    ];
    expect(proposeStudyStarter(today,exam,plan,availability,14)).toEqual([
      {day:'2027-01-06',minutes:25,topic:'',onAgenda:true,reminderTime:null},
    ]);
  });
});
