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
      {id:'s',day:today,minutes:20,topic:'Calculus',complete:false},
    ]};
    const days=[{day:today,minutes:25},{day:'2026-12-09',minutes:5}];
    expect(proposeStudyStarter(today,'',plan,days)).toEqual([]);
    expect(proposeStudyStarter(today,'2026-12-11',plan,days)).toEqual([]);
  });
});
