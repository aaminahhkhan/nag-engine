import {describe,it,expect} from 'vitest';
import {chapterPracticeEvidence,parseChapterPracticeRequest,makeNamedRecallSeedForChapter,latestRevisionAttempts,latestRevisionEvidence,type ProjectCard,type RevisionQuestion,type ExamChapter} from '../src';
const day='2026-12-23',zone='Asia/Karachi',due='2026-12-24';
const chapter=(id:string,subject:string,title:string,extra:Partial<ExamChapter>={}):ExamChapter=>({id,subject,title,estimatedMinutes:20,difficulty:'medium',status:'not-started',...extra});
const q=(id:string,chapterId?:string,scheduled=false):RevisionQuestion=>({id,chapterId,prompt:'Prompt '+id,answer:'Answer '+id,...(scheduled?{schedule:{stage:1,lastReviewedOn:day,dueOn:due}}:{})});
const missed=q('missed','first',true),correct=q('correct','first',true),fresh=q('fresh','second'),edited=q('edited','third',true);
const card:ProjectCard={id:'one',title:'Exam',kind:'exam',dueDate:'2027-01-04',nextStep:'',chapters:[chapter('first','Networks','Chapter 3'),chapter('second','Networks','Chapter 4'),chapter('third','Other','Chapter 3',{confidence:'low'}),chapter('fourth','Other','Empty',{status:'reviewed'})],revisionQuestions:[missed,correct,fresh,edited,q('unlinked')],progress:[{id:'r',date:day,note:'Actual practice',revisionRound:{id:'r',day,timeZone:zone,answers:[{question:{...missed,schedule:undefined},recalled:false},{question:{...correct,schedule:undefined},recalled:true},{question:{...edited,answer:'Old answer',schedule:undefined},recalled:true}]}}]};
describe('chapter practice evidence',()=>{
 it('recognizes explicit evidence review and exact optional exam, not generic chat or AI',()=>{
  expect(parseChapterPracticeRequest('Which topics should I practise?')).toEqual({});
  expect(parseChapterPracticeRequest('Which chapters need practice for exam Exam?')).toEqual({exam:'Exam'});
  expect(parseChapterPracticeRequest('Show my chapter practice evidence')).toEqual({});
  expect(parseChapterPracticeRequest('Quiz me on chapters 3–4')).toBeNull();
  expect(parseChapterPracticeRequest('Explain with local AI: which topics should I practise?')).toBeNull();
 });
 it('separates matching results, new/edited unknown, due and confidence, not inferred mastery',()=>{
  const review=chapterPracticeEvidence([card],{},day)!;expect(review.rows).toHaveLength(4);expect(review.signals).toBe(3);
  expect(review.rows[0]).toMatchObject({due:0,questions:2,results:{recalled:1,missed:1,withoutMatch:0},confidence:undefined,signal:true});
  expect(review.rows[1]).toMatchObject({due:1,questions:1,results:{recalled:0,missed:0,withoutMatch:1},signal:true});
  expect(review.rows[2]).toMatchObject({due:0,questions:1,results:{recalled:0,missed:0,withoutMatch:1},confidence:'low',signal:true});
  expect(review.rows[3]).toMatchObject({questions:0,results:{recalled:0,missed:0,withoutMatch:0},reviewed:true,remaining:0,signal:false});
  expect(latestRevisionAttempts(card.revisionQuestions!,card.progress,day)).toEqual({matched:2,missed:[missed],withoutResult:3});
  expect([...latestRevisionEvidence(card.revisionQuestions!,card.progress,day)!]).toEqual([['missed',false],['correct',true]]);
 });
 it('shows exact duplicate titles and excludes completed/archive/duplicate IDs, invalid result histories',()=>{
  const duplicate={...card,id:'two'};expect(chapterPracticeEvidence([card,duplicate],{exam:'Exam'},day)?.rows.map(r=>r.ordinal)).toEqual([1,2,3,4,5,6,7,8]);
  expect(chapterPracticeEvidence([card,duplicate],{exam:'Other'},day)?.rows).toEqual([]);
  expect(chapterPracticeEvidence([card,card],{},day)).toMatchObject({rows:[],unverifiedCards:2});
  expect(chapterPracticeEvidence([{...card,completed:true}],{},day)?.rows).toEqual([]);
  const broken={...card,progress:[...card.progress,...card.progress]};expect(chapterPracticeEvidence([broken],{},day)?.rows[0]).toMatchObject({results:null,due:0,signal:false});
  const invalid={...card,revisionQuestions:[missed,missed]};expect(chapterPracticeEvidence([invalid],{},day)?.rows[0]).toMatchObject({results:null,due:null,questions:null});
  const exact=makeNamedRecallSeedForChapter([card,duplicate],'two','first','alice',day,zone)!;expect(exact.original.id).toBe('two');expect(exact.questions.map(q=>q.id)).toEqual(['missed','correct']);
  expect(makeNamedRecallSeedForChapter([card,card],'one','first','alice',day,zone)).toBeNull();
 });
});
