import {describe,it,expect} from 'vitest';
import {applyRevisionRound,applyRevisionQuestionChange,latestRevisionAttempts,missedRecallQueue,makeMissedRecallSeed,verifyRecallNavigationSeed,interpretPlannerMessage,type ProjectCard,type RevisionQuestion,type RevisionRound} from '../src';
const day='2026-12-23',zone='Asia/Karachi';
const q=(id:string):RevisionQuestion=>({id,prompt:'Question '+id,answer:'Answer '+id});
const a=q('a'),b=q('b'),c=q('c');
const card:ProjectCard={id:'exam',kind:'exam',title:'Testing',dueDate:'2027-01-04',nextStep:'Study',revisionQuestions:[a,b,c],progress:[]};
const record=(base:ProjectCard,id:string,answers:RevisionRound['answers'],date=day)=>{
 const saved=applyRevisionRound(base,{id,day:date,timeZone:zone,answers},date,zone);
 if('error'in saved)throw Error(saved.error);return saved.card;
};
const review=(x:ProjectCard,today=day)=>latestRevisionAttempts(x.revisionQuestions!,x.progress,today);
describe('latest saved recall outcomes',()=>{
 it('returns only the current missed question after real round and preserves unknowns',()=>{
  const saved=record(card,'one',[{question:a,recalled:false},{question:b,recalled:true}]);
  const bytes=JSON.stringify(saved);
  expect(review(saved)).toEqual({matched:2,missed:[saved.revisionQuestions![0]],withoutResult:1});
  expect(JSON.stringify(saved)).toBe(bytes);expect(review(card)).toEqual({matched:0,missed:[],withoutResult:3});
 });
 it('uses newest saved attempt even for same-day early practice without altering schedules',()=>{
  const saved=record(card,'one',[{question:a,recalled:false},{question:b,recalled:true}]);
  const again=record(saved,'two',[{question:saved.revisionQuestions![0],recalled:true}]);
  expect(again.revisionQuestions).toEqual(saved.revisionQuestions);
  expect(review(again)).toEqual({matched:2,missed:[],withoutResult:1});
  const miss=record(again,'three',[{question:again.revisionQuestions![1],recalled:false}]);
  expect(review(miss)?.missed).toEqual([miss.revisionQuestions![1]]);
 });
 it('does not apply a deleted or revised question’s old results even if a previous round matches',()=>{
  const old=record(card,'one',[{question:a,recalled:false}]);
  const original=old.revisionQuestions![0];
  const edit=applyRevisionQuestionChange(old,{kind:'edit',original,draft:{...original,answer:'New wording'}});
  if('error'in edit)throw Error(edit.error);
  expect(review(edit.card)).toEqual({matched:0,missed:[],withoutResult:3});
  const changed=record(edit.card,'two',[{question:edit.card.revisionQuestions![0],recalled:false}]);
  const current={...changed,revisionQuestions:[original,b,c]};
  expect(review(current)).toEqual({matched:0,missed:[],withoutResult:3});
  expect(review({...old,revisionQuestions:[b,c]})).toEqual({matched:0,missed:[],withoutResult:2});
 });
 it('refuses malformed/duplicate results and question IDs, does not infer future outcomes',()=>{
  const saved=record(card,'one',[{question:a,recalled:false}]);
  expect(review({...saved,progress:[saved.progress[0],saved.progress[0]]})).toBeNull();
  expect(review({...saved,progress:[{...saved.progress[0],id:'foreign'}]})).toBeNull();
  expect(review({...saved,revisionQuestions:[a,a]})).toBeNull();
  expect(review(saved,'2026-12-22')).toEqual({matched:0,missed:[],withoutResult:3});
  expect(review(saved,'bad')).toBeNull();
 });
 it('recognizes only verified MCQ grading, never infers missed from an unattempted question',()=>{
  const quiz={...a,choices:['Wrong',a.answer],correctChoice:1};
  const base={...card,revisionQuestions:[quiz,b]};
  const saved=record(base,'mixed',[{question:quiz,recalled:false,selectedChoice:0}]);
  expect(review(saved)?.missed).toEqual([saved.revisionQuestions![0]]);
  const bad={...saved.progress[0],revisionRound:{...saved.progress[0].revisionRound!,answers:[{question:quiz,recalled:false,selectedChoice:1}]}};
  expect(review({...saved,progress:[bad]})).toBeNull();
 });
});

describe('cross-card saved missed recall navigation',()=>{
 it('matches explicit revision read intent, not unrelated task or future questions',()=>{
  for(const msg of ['Which recall questions did I miss?','Show missed recall questions','What questions did I get wrong?','Revisit missed quiz questions'])expect(interpretPlannerMessage(msg).kind).toBe('revision_missed');
  for(const msg of ['Did I miss my class?','Add missed recall questions to class','What should I revise this week?'])expect(interpretPlannerMessage(msg).kind).not.toBe('revision_missed');
 });
 it('counts actual active current card misses, sorts by deadline and verifies route identity',()=>{
  const one=record(card,'r1',[{question:a,recalled:false}]);
  const two=record({...card,id:'project',kind:'project',title:'Kotlin',dueDate:'2027-01-03'},'r2',[{question:b,recalled:false},{question:c,recalled:false}]);
  const closed={...one,id:'closed',completed:true};
  const cards=[one,two,closed];
  expect(missedRecallQueue(cards,day)).toMatchObject({rows:[{id:'project',missed:2},{id:'exam',missed:1}],matched:3,unverified:0});
  const seed=makeMissedRecallSeed(cards,'owner',day,zone)!;
  expect(verifyRecallNavigationSeed(seed,'owner',day,zone,cards)).toBe(true);
  expect(verifyRecallNavigationSeed(seed,'other',day,zone,cards)).toBe(false);
  expect(verifyRecallNavigationSeed(seed,'owner','2026-12-24',zone,cards)).toBe(false);
  expect(verifyRecallNavigationSeed(seed,'owner',day,'UTC',cards)).toBe(false);
  expect(verifyRecallNavigationSeed(seed,'owner',day,zone,[{...one,nextStep:'Changed'},two,closed])).toBe(false);
  expect(missedRecallQueue([one,{...one}],day)).toMatchObject({rows:[],matched:0,unverified:2});
  expect(missedRecallQueue([one,{...two,progress:[...two.progress,...two.progress]}],day)).toMatchObject({rows:[{id:'exam',missed:1}],matched:1,unverified:1});
 });
});
