import {describe,it,expect} from 'vitest';
import {parseChatNamedRecall,namedRecallChoices,verifyNamedRecallSeed,applyNamedRecallRound,type ProjectCard,type ExamChapter,type RevisionQuestion,type RevisionRound} from '../src';
const day='2026-12-23',zone='Asia/Karachi';
const ch=(id:string,title:string,subject='Networks'):ExamChapter=>({id,title,subject,estimatedMinutes:15,difficulty:'medium',status:'reviewed'});
const q=(id:string,chapterId:string):RevisionQuestion=>({id,chapterId,prompt:id,answer:'answer'});
const original:ProjectCard={id:'card',kind:'exam',title:'Exam',dueDate:'2026-12-20',nextStep:'',progress:[],chapters:[ch('3','Chapter 3'),ch('4','Chapter 4'),ch('t','Trees'),ch('other','Chapter 3','Other')],revisionQuestions:[{...q('early','3'),schedule:{stage:1,lastReviewedOn:day,dueOn:'2026-12-24'}},q('due','4'),q('other','other'),q('tree','t')]};
const choices=(s:string,cards=[original])=>{const intent=parseChatNamedRecall(s);if(!intent||intent.kind==='clarify')throw Error('expected named recall');return namedRecallChoices(cards,intent,'alice',day,zone);};
describe('exact named authored recall',()=>{
 it('accepts explicit names and numeric range without applying study capacity or deadline filters',()=>{
  expect(choices('Quiz me on chapters 3–4')[0].questions.map(q=>q.id)).toEqual(['early','due']);
  expect(choices('Quiz me on Trees')[0].questions.map(q=>q.id)).toEqual(['tree']);
  expect(choices('Test me on topics "Trees" for exam Exam | Networks')[0].questions.map(q=>q.id)).toEqual(['tree']);
  expect(parseChatNamedRecall('quiz me with local AI: Networks')).toBeNull();
  expect(parseChatNamedRecall('Quiz me on chapters 4-3')).toEqual({kind:'clarify'});
  expect(choices('Quiz me on chapters 3–5')).toEqual([]);
 });
 it('disambiguates distinct cards and subjects, refuses duplicates and unusable records',()=>{
  expect(choices('Quiz me on chapter 3').map(s=>s.syllabusChapters[0].id)).toEqual(['3','other']);
  expect(choices('Quiz me on chapters 3–4',[original,{...original,id:'two'}])).toHaveLength(2);
  expect(choices('Quiz me on chapters 3–4',[original,original])).toEqual([]);
  expect(choices('Quiz me on chapters 3–4',[{...original,completed:true}])).toEqual([]);
  expect(choices('Quiz me on chapters 3–4',[{...original,chapters:[...original.chapters!,ch('duplicate','Chapter 3: Another')]}])).toEqual([]);
  const empty=choices('Quiz me on Trees',[{...original,revisionQuestions:[]}])[0];expect(empty.questions).toEqual([]);
 });
 it('preserves dates and other chapters, refuses changed owner/calendar/question and unrelated grades',()=>{
  const seed=choices('Quiz me on chapters 3–4')[0];
  for(const [owner,date,z] of [['bob',day,zone],['alice','2026-12-24',zone],['alice',day,'UTC']])expect(verifyNamedRecallSeed(seed,owner,date,z,[original])).toBeNull();
  const changed={...original,revisionQuestions:original.revisionQuestions!.map(q=>q.id==='due'?{...q,answer:'changed'}:q)};
  expect(verifyNamedRecallSeed(seed,'alice',day,zone,[changed])).toBeNull();
  const round:RevisionRound={id:'round',day,timeZone:zone,answers:seed.questions.map(question=>({question,recalled:true}))};
  expect(applyNamedRecallRound([changed],seed,round,'alice',day,zone)).toHaveProperty('error');
  expect(applyNamedRecallRound([original],seed,{...round,answers:[{question:original.revisionQuestions![2],recalled:true}]},'alice',day,zone)).toHaveProperty('error');
  const result=applyNamedRecallRound([original],seed,round,'alice',day,zone);if('error'in result)throw Error(result.error);
  expect(result.cards[0].revisionQuestions![0]).toEqual(original.revisionQuestions![0]);
  expect(result.cards[0].revisionQuestions![1].schedule?.dueOn).toEqual('2026-12-24');
  expect(result.cards[0].revisionQuestions!.slice(2)).toEqual(original.revisionQuestions!.slice(2));
  expect(result.cards[0].chapters).toEqual(original.chapters);
  expect(result.cards[0].progress).toHaveLength(1);
  expect(verifyNamedRecallSeed(result.seed,'alice',day,zone,result.cards)).not.toBeNull();
 });
});
