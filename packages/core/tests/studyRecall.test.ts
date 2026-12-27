import {describe,it,expect} from 'vitest';
import {makeStudyRecallSeed,verifyStudyRecallSeed,applyStudyRecallRound,type ProjectCard,type RevisionRound} from '../src';
const day='2026-12-23',future='2026-12-24',owner='owner',zone='UTC';
const exam:ProjectCard={id:'exam',kind:'exam',title:'Networks',dueDate:'2026-12-29',nextStep:'',progress:[],
 chapters:[{id:'net',subject:'Networking',title:'Subnetting',estimatedMinutes:30,difficulty:'medium',status:'learning'},
 {id:'rate',subject:'Networking',title:'Data rates',estimatedMinutes:25,difficulty:'medium',status:'learning'}],
 revisionQuestions:[{id:'due',chapterId:'net',prompt:'Addresses?',answer:'32'},
 {id:'early',chapterId:'net',prompt:'Broadcast?',answer:'Last',schedule:{stage:2,lastReviewedOn:'2026-12-21',dueOn:future}},
 {id:'later',chapterId:'net',prompt:'Later?',answer:'Later',schedule:{stage:3,lastReviewedOn:'2026-12-20',dueOn:'2026-12-27'}},
 {id:'other',chapterId:'rate',prompt:'Rate?',answer:'Bits/s'}],
 studyPlan:{targetMinutes:60,sessions:[{id:'book',day:future,topic:'Networking: Subnetting',chapterId:'net',minutes:30,complete:false,onAgenda:true,plannedTime:'14:00',reminderTime:null,studyMethod:'recall'}]}};
const ref={cardId:'exam',sessionId:'book'},make=()=>makeStudyRecallSeed([exam],ref,owner,day,zone)!;
const round=(id:string,...questions:NonNullable<ProjectCard['revisionQuestions']>):RevisionRound=>({id,day,timeZone:zone,answers:questions.map(question=>({question,recalled:true}))});
describe('exact booked chapter recall',()=>{
 it('selects the exact active study chapter and due-by-date subset, refusing invalid or stale scope',()=>{
  const seed=make();expect(seed.questions.map(q=>q.id)).toEqual(['due','early']);expect(seed.targetDay).toBe(future);
  expect(verifyStudyRecallSeed(seed,owner,day,zone,[exam])).toEqual(seed);
  expect(verifyStudyRecallSeed(seed,'other',day,zone,[exam])).toBeNull();
  expect(verifyStudyRecallSeed(seed,owner,future,zone,[exam])).toBeNull();
  expect(makeStudyRecallSeed([{...exam,archived:{day,zone}}],ref,owner,day,zone)).toBeNull();
  expect(makeStudyRecallSeed([{...exam,studyPlan:{...exam.studyPlan!,sessions:exam.studyPlan!.sessions.map(s=>({...s,studyMethod:'read'}))}}],ref,owner,day,zone)).toBeNull();
  expect(makeStudyRecallSeed([{...exam,studyPlan:{...exam.studyPlan!,sessions:exam.studyPlan!.sessions.map(s=>({...s,complete:true}))}}],ref,owner,day,zone)).toBeNull();
  expect(makeStudyRecallSeed([exam,{...exam,title:'Clone'}],ref,owner,day,zone)).toBeNull();
  expect(makeStudyRecallSeed([{...exam,revisionQuestions:[...exam.revisionQuestions!,{...exam.revisionQuestions![0],chapterId:'rate'}]}],ref,owner,day,zone)).toBeNull();
 });
 it('explicit early approval and exact question scope protect other chapters and the actual study block',()=>{
  const seed=make(),q=exam.revisionQuestions!;
  expect(applyStudyRecallRound([exam],seed,round('early',q[1]),owner,day,zone,false)).toMatchObject({error:expect.stringContaining('early practice')});
  expect(applyStudyRecallRound([exam],seed,round('wrong',q[3]),owner,day,zone,true)).toMatchObject({error:expect.stringContaining('exact saved questions')});
  expect(applyStudyRecallRound([exam],seed,round('later',q[2]),owner,day,zone,true)).toMatchObject({error:expect.stringContaining('exact saved questions')});
  const early=applyStudyRecallRound([exam],seed,round('early',q[1]),owner,day,zone,true);
  if('error'in early)throw Error(early.error);
  expect(early.cards[0].revisionQuestions).toEqual(q);expect(early.cards[0].studyPlan).toEqual(exam.studyPlan);expect(early.cards[0].chapters).toEqual(exam.chapters);
  expect(early.cards[0].progress[0].date).toBe(day);expect(early.cards[0].progress[0].revisionRound?.answers[0].question.id).toBe('early');
  const result=applyStudyRecallRound(early.cards,early.seed,round('due',q[0]),owner,day,zone,true);
  if('error'in result)throw Error(result.error);
  expect(result.cards[0].revisionQuestions![0].schedule).toEqual({stage:1,lastReviewedOn:day,dueOn:future});
  expect(result.cards[0].revisionQuestions!.slice(1)).toEqual(q.slice(1));expect(result.cards[0].studyPlan).toEqual(exam.studyPlan);
  expect(applyStudyRecallRound(result.cards,seed,round('old',q[0]),owner,day,zone,true)).toMatchObject({error:expect.stringContaining('changed')});
 });
 it('today or overdue uses currently due questions and stale peer will not overwrite the changed question',()=>{
  const past={...exam,studyPlan:{...exam.studyPlan!,sessions:exam.studyPlan!.sessions.map(s=>({...s,day:'2026-12-22'}))}};
  const seed=makeStudyRecallSeed([past],ref,owner,day,zone)!;
  expect(seed.targetDay).toBe(day);expect(seed.questions.map(q=>q.id)).toEqual(['due']);
  const q=exam.revisionQuestions![0],changed={...past,revisionQuestions:past.revisionQuestions!.map(a=>a.id===q.id?{...a,answer:'changed'}:a)};
  expect(applyStudyRecallRound([changed],seed,round('stale',q),owner,day,zone,false)).toMatchObject({error:expect.stringContaining('changed')});
  const saved=applyStudyRecallRound([past],seed,round('today',q),owner,day,zone,false);
  if('error'in saved)throw Error(saved.error);
  expect(saved.seed.questions).toEqual([]);expect(saved.cards[0].studyPlan).toEqual(past.studyPlan);
 });
});
