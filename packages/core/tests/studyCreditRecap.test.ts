import {describe,it,expect} from 'vitest';
import {studyCreditRead,studyCreditRecap,studyCreditReply,type ProjectCard,type StudySession,type StudyCreditRead} from '../src';
const today='2026-12-23';
const session=(id:string,day:string,minutes:number,complete=false,completedOn?:string):StudySession=>({id,day,minutes,complete,completedOn,topic:id});
const card=(id:string,sessions:StudySession[],fields:Partial<ProjectCard>={}):ProjectCard=>({id,title:id,kind:'exam',dueDate:'2027-01-30',nextStep:'',progress:[],studyPlan:{targetMinutes:120,sessions},...fields});
const read=(text:string)=>studyCreditRead(text,today) as Extract<StudyCreditRead,{kind:'range'}>;
describe('exact saved study credit read',()=>{
 it('understands explicit calendar weeks and bounded profile date ranges',()=>{
  expect(read('How much did I study this week?')).toEqual({kind:'range',start:'2026-12-21',end:'2026-12-27'});
  expect(read('Show my study progress last week')).toEqual({kind:'range',start:'2026-12-14',end:'2026-12-20'});
  expect(read('How much have I studied today?')).toEqual({kind:'range',start:today,end:today});
  expect(read('How many minutes did I study yesterday?')).toEqual({kind:'range',start:'2026-12-22',end:'2026-12-22'});
  expect(read('Show my study time for the last fourteen days')).toEqual({kind:'range',start:'2026-12-10',end:today});
  expect(read('Study progress on 2026-11-24')).toEqual({kind:'range',start:'2026-11-24',end:'2026-11-24'});
  for(const query of ['How much did I study tomorrow?','Show my study progress last 60 days','Study progress on 2026-12-32','Study time on 2026-11-23'])expect(studyCreditRead(query,today)).toEqual({kind:'clarify'});
  expect(studyCreditRead('How much have I studied for Networks?',today)).toBeNull();
  expect(studyCreditRead('How much have I studied for my Last Year Calculus exam?',today)).toBeNull();
  expect(studyCreditRead('How much have I studied for the last 60 days?',today)).toEqual({kind:'clarify'});
  expect(read('How much have I studied for the last 7 days?')).toEqual({kind:'range',start:'2026-12-17',end:today});
  for(const query of ['Mark study session: History','Add task: Show my study time','How much work did I do?','I should study today'])expect(studyCreditRead(query,today)).toBeNull();
 });
 it('reads all cards, late checks by recorded day, and never doubles timer minutes',()=>{
  const cards=[card('One',[session('late','2026-12-08',25,true,today),session('future','2026-12-24',60),session('missed','2026-12-22',15)]),
  card('Two',[session('a','2026-12-22',30,true,'2026-12-22')],{completed:true}),
  card('Three',[session('b',today,20,true),session('unstarted','2026-12-24',120)],{archived:{day:today,zone:'UTC'}}),
  card('Four',[session('c',today,5,true)]),
  card('Five',[session('d','2026-12-18',45,true)],{progress:[{id:'focus',date:today,note:'Focus record',focusLog:{minutes:10,finishedAtMs:1,finishedZone:'UTC'}}]})];
  const before=JSON.stringify(cards),week=studyCreditRecap(cards,read('Study progress'),today)!;
  expect(week).toMatchObject({credited:80,focus:10,planned:60,unchecked:15});
  expect(week.rows).toHaveLength(5);
  const reply=studyCreditReply(read('Study progress'),week,today);
  expect(reply).toContain('80 min checked as studied');expect(reply).toContain('10 min in saved focus timers (separate, not added)');expect(reply).toContain('+1 more card included in the total.');
  expect(studyCreditRecap(cards,read('How much did I study today?'),today)).toMatchObject({credited:50,focus:10,planned:0,unchecked:0});
  expect(studyCreditRecap(cards,read('How much did I study yesterday?'),today)).toMatchObject({credited:30,focus:0,planned:0,unchecked:15});
  expect(studyCreditRecap(cards,read('How much did I study last week?'),today)).toMatchObject({credited:45,focus:0});
  expect(JSON.stringify(cards)).toBe(before);
 });
 it('distinguishes absent records and refuses ambiguous duplicate identity',()=>{
  const empty=studyCreditRecap([],read('Study progress today'),today)!;
  expect(studyCreditReply(read('Study progress today'),empty,today)).toContain('That doesn’t mean you didn’t study.');
  const c=card('one',[session('one',today,20,true)]);
  expect(studyCreditRecap([c,c],read('Study progress'),today)).toBeNull();
  expect(studyCreditRecap([card('one',[c.studyPlan!.sessions[0],c.studyPlan!.sessions[0]])],read('Study progress'),today)).toBeNull();
 });
});
