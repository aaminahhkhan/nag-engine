import { describe,it,expect } from 'vitest';
import { addChapterSession, applyRevisionRound, applyRevisionQuestionChange, reviewedRevisionSet, canRemoveChapter, chapterStudySummary, checkProjectEdit, nextRevisionSchedule, revisionDue, revisionLibraryCards, updateStudySession, validateExamChapter, validRevisionRound, validRevisionSchedule, type ExamChapter, type ProjectCard, type RevisionQuestion, type RevisionRound } from '../src';
const today='2026-12-23', zone='Asia/Karachi';
const chapter:ExamChapter={id:'c1',subject:'Software quality',title:'Regression',estimatedMinutes:90,difficulty:'hard',status:'learning'};
const a:RevisionQuestion={id:'a',prompt:'What regression tests check?',answer:'Existing behavior',chapterId:'c1'};
const b:RevisionQuestion={id:'b',prompt:'What is severity?',answer:'Impact'};
const card:ProjectCard={id:'exam',kind:'exam',title:'January exam',dueDate:'2027-01-29',nextStep:'Review',chapters:[chapter],revisionQuestions:[a,b],progress:[]};
const round:RevisionRound={id:'result',day:today,timeZone:zone,answers:[{question:a,recalled:true},{question:b,recalled:false}]};
function saved<T>(result:{card:T}|{error:string}):T { if('error'in result)throw Error(result.error);return result.card; }
describe('exam syllabus and spaced recall',()=>{
 it('validates realistic manual chapter fields and preserves legacy cards',()=>{
  expect(validateExamChapter({...chapter,minutes:'90'})).toEqual({value:chapter});
  expect(validateExamChapter({...chapter,subject:' ',minutes:'99'})).toHaveProperty('error');
  expect(validateExamChapter({...chapter,minutes:'1.5'})).toHaveProperty('error');
  expect(validateExamChapter({...chapter,minutes:'1441'})).toHaveProperty('error');
  expect(checkProjectEdit(card,{...card,kind:'project'})).toBeTruthy();
 });
 it('uses stable chapter identity and exact Agenda study session, without automatically setting reminders',()=>{
  const withStudy=saved(addChapterSession(card,'c1','s1',today,'45',today));
  expect(withStudy.studyPlan?.sessions[0]).toMatchObject({id:'s1',chapterId:'c1',onAgenda:true,reminderTime:null,complete:false});
  expect(chapterStudySummary(withStudy,chapter,today)).toEqual({studied:0,planned:45,missed:0,remaining:45,due:1,questions:1});
  expect(saved(addChapterSession(withStudy,'c1','s1',today,'45',today))).toBe(withStudy);
  expect(addChapterSession(withStudy,'c1','s1',today,'30',today)).toHaveProperty('error');
  expect(addChapterSession(card,'c1','s2','2027-01-30','45',today)).toHaveProperty('error');
  expect(addChapterSession(card,'bad','s2',today,'45',today)).toHaveProperty('error');
  expect(addChapterSession({...card,completed:true},'c1','s2',today,'45',today)).toHaveProperty('error');
  const existing=[withStudy];
  expect(updateStudySession(existing,{cardId:card.id,sessionId:'s1'},{kind:'edit',fields:{day:today,minutes:40,topic:'Unrelated topic',onAgenda:true}},today,zone)).toBe(existing);
  expect(updateStudySession(existing,{cardId:card.id,sessionId:'s1'},{kind:'edit',fields:{day:today,minutes:40,topic:'Software quality: Regression',onAgenda:true}},today,zone)[0].studyPlan!.sessions[0].chapterId).toBe('c1');
  const [completed]=updateStudySession([withStudy],{cardId:card.id,sessionId:'s1'},{kind:'complete',complete:true},today,zone);
  expect(chapterStudySummary(completed,chapter,today)).toMatchObject({studied:45,planned:0,remaining:45});
  expect(chapterStudySummary(withStudy,chapter,'2026-12-24')).toMatchObject({studied:0,planned:0,missed:45,remaining:90});
  expect(canRemoveChapter(completed,'c1')).toBe(false);
  expect(canRemoveChapter({...card,revisionQuestions:[]},'c1')).toBe(true);
 });
 it('filters saved recall prompts, chapter and due date without revealing answers or changing order',()=>{
  const scheduled={...a,id:'later',prompt:'Regression review timing',schedule:{stage:2,lastReviewedOn:'2026-12-22',dueOn:'2027-01-10'}};
  const questions=[a,b,scheduled];
  const original=JSON.stringify(questions);
  expect(revisionLibraryCards(questions,today,{query:' tests   REGRESSION '})).toEqual([a]);
  expect(revisionLibraryCards(questions,today,{query:'Existing behavior'})).toEqual([]);
  expect(revisionLibraryCards(questions,today,{chapterId:'c1',filter:'due'})).toEqual([a]);
  expect(revisionLibraryCards(questions,today,{chapterId:'c1',filter:'scheduled'})).toEqual([scheduled]);
  expect(revisionLibraryCards(questions,'2027-01-10',{filter:'due'})).toEqual(questions);
  expect(revisionLibraryCards(questions,'invalid',{filter:'scheduled'})).toEqual([]);
  expect(revisionLibraryCards(questions,today,{chapterId:'missing'})).toEqual([]);
  expect(JSON.stringify(questions)).toBe(original);
 });
 it('updates only due cards, uses calendar dates across month and year, and caps the interval',()=>{
  let q=a,day='2026-12-31';
  for(const [i,due] of ['2027-01-01','2027-01-04','2027-01-11','2027-01-25','2027-02-24','2027-03-26'].entries()){
    const schedule=nextRevisionSchedule(q,true,day)!;
    expect(schedule).toEqual({stage:Math.min(i+1,5),lastReviewedOn:day,dueOn:due});
    q={...q,schedule};expect(revisionDue(q,day)).toBe(false);
    expect(nextRevisionSchedule(q,true,day)).toEqual(schedule);
    expect(nextRevisionSchedule(q,false,day)).toEqual(schedule);
    day=due;
  }
  expect(nextRevisionSchedule(q,false,day)).toEqual({stage:0,lastReviewedOn:day,dueOn:'2027-03-27'});
 });
 it('atomically records the exact answer evidence, scheduling, and an idempotent round receipt',()=>{
  const result=saved(applyRevisionRound(card,round,today,zone));
  expect(result.revisionQuestions?.map(q=>q.schedule)).toEqual([{stage:1,lastReviewedOn:today,dueOn:'2026-12-24'},{stage:0,lastReviewedOn:today,dueOn:'2026-12-24'}]);
  expect(result.progress).toEqual([{id:'result',date:today,note:'Revision practice: 1 of 2 recalled.',revisionRound:round}]);
  expect(saved(applyRevisionRound(JSON.parse(JSON.stringify(result)),round,today,zone))).toEqual(result);
  expect(applyRevisionRound(result,{...round,answers:[{question:a,recalled:false},{question:b,recalled:true}]},today,zone)).toHaveProperty('error');
  expect(applyRevisionRound(result,{...round,id:'new'},today,zone)).toHaveProperty('error'); // stale snapshots
  const retry={...round,id:'retry',answers:[{question:result.revisionQuestions![1],recalled:true}]};
  const early=saved(applyRevisionRound(result,retry,today,zone));
  expect(early.revisionQuestions).toEqual(result.revisionQuestions);
  expect(early.progress).toHaveLength(2);
 });
 it('never saves stale calendar, changed questions, duplicate grades or malformed snapshots',()=>{
  expect(applyRevisionRound(card,round,'2026-12-24',zone)).toHaveProperty('error');
  expect(applyRevisionRound(card,round,today,'UTC')).toHaveProperty('error');
  expect(applyRevisionRound({...card,revisionQuestions:[{...a,answer:'Changed'},b]},round,today,zone)).toHaveProperty('error');
  expect(applyRevisionRound(card,{...round,answers:[round.answers[0],round.answers[0]]},today,zone)).toHaveProperty('error');
  expect(validRevisionRound({...round,answers:[{question:{...a,schedule:{stage:9,lastReviewedOn:today,dueOn:'2026-12-24'}},recalled:true}]})).toBe(false);
  expect(validRevisionSchedule({stage:1,lastReviewedOn:today,dueOn:'2026-12-22'})).toBe(false);
 });
});

import { applySyllabusReview, proposeSyllabusPlan, type SyllabusAvailability } from '../src';
describe('reviewed multi-week syllabus planning',()=>{
 const availability:SyllabusAvailability={weekdays:[1,3,5],minutes:60,horizon:28,excludedDays:[]};
 const other:ExamChapter={...chapter,id:'c2',title:'Acceptance testing',estimatedMinutes:60,difficulty:'medium'};
 const done:ExamChapter={...chapter,id:'c3',estimatedMinutes:300,status:'reviewed'};
 const exam={...card,chapters:[chapter,other,done]};
 const blocker:ProjectCard={...card,id:'other',chapters:undefined,revisionQuestions:[],studyPlan:{targetMinutes:0,sessions:[{id:'existing',day:today,minutes:30,topic:'Other exam',complete:false,onAgenda:true}]}};
 const cards=[exam,blocker];
 it('deducts other exam sessions, spaces blocks, honors review status, weekday, exclusion, and deadline',()=>{
  const plan=proposeSyllabusPlan(cards,'exam',today,availability);
  expect(plan.rows[0]).toMatchObject({chapterId:'c1',day:today,minutes:20});
  expect(plan.rows.some(r=>r.chapterId==='c3')).toBe(false);
  expect(plan.rows.reduce((sum,r)=>sum+r.minutes,0)).toBe(150);
  expect(plan.unplannedMinutes).toBe(0);
  for(const day of new Set(plan.rows.map(r=>r.day))){
    const rows=plan.rows.filter(r=>r.day===day), existing=day===today?35:0;
    expect(rows.reduce((n,r)=>n+r.minutes+5,existing)).toBeLessThanOrEqual(60);
  }
  const skipped=proposeSyllabusPlan(cards,'exam',today,{...availability,excludedDays:[today]});
  expect(skipped.rows[0].day).toBe('2026-12-25');
  const short=proposeSyllabusPlan([{...exam,dueDate:'2026-12-24'},blocker],'exam',today,availability);
  expect(short.rows).toHaveLength(1);expect(short.unplannedMinutes).toBe(130);
 });
 it('requires an exact review and applies all stable sessions atomically without rewriting other cards',()=>{
  const draft=proposeSyllabusPlan(cards,'exam',today,availability);
  const review={day:today,zone,deadline:exam.dueDate,availability,draft,ids:draft.rows.map((_,i)=>'new-'+i)};
  const result=applySyllabusReview(cards,'exam',review,today,zone);
  if('error'in result)throw Error(result.error);
  expect(result.cards[0].studyPlan?.sessions).toHaveLength(draft.rows.length);
  expect(result.cards[0].studyPlan?.sessions.every(s=>s.onAgenda&&!s.reminderTime&&!s.complete)).toBe(true);
  expect(result.cards[1]).toBe(blocker);
  expect(applySyllabusReview(result.cards,'exam',review,today,zone)).toEqual({cards:result.cards});
  expect(applySyllabusReview(cards,'exam',review,'2026-12-24',zone)).toHaveProperty('error');
  expect(applySyllabusReview([{...exam,chapters:[{...chapter,estimatedMinutes:1},other,done]},blocker],'exam',review,today,zone)).toHaveProperty('error');
  expect(applySyllabusReview([{...exam,dueDate:'2026-12-24'},blocker],'exam',review,today,zone)).toHaveProperty('error');
  expect(applySyllabusReview([exam,{...blocker,studyPlan:{targetMinutes:0,sessions:[{...blocker.studyPlan!.sessions[0],minutes:60}]}}],'exam',review,today,zone)).toHaveProperty('error');
 });
});

import { dueRevisionCards, interpretPlannerMessage } from '../src';
it('recognizes clear read-only revision questions and uses only active saved due records',()=>{
 expect(interpretPlannerMessage('What should I revise today?')).toEqual({kind:'revision_due'});
 expect(interpretPlannerMessage('What should I revise this week?')).toEqual({kind:'revision_week'});
 expect(interpretPlannerMessage('Show my recall forecast')).toEqual({kind:'revision_week'});
 expect(interpretPlannerMessage('Do I have any flashcards due?')).toEqual({kind:'revision_due'});
 expect(interpretPlannerMessage('What should I study next?')).toEqual({kind:'study_next'});
 expect(dueRevisionCards([card,{...card,id:'closed',completed:true},{...card,id:'later',dueDate:'2027-02-01',revisionQuestions:[{...a,schedule:{stage:1,dueOn:'2026-12-24',lastReviewedOn:today}}]}],today))
  .toEqual([{id:card.id,title:card.title,deadline:card.dueDate,due:2}]);
});

import {validRevisionChoices,validRevisionQuestion,validRevisionAnswer,revisionChoiceOrder} from '../src';
it('grades authored multiple-choice questions by stable original option index, never by display order or self-reported recall',()=>{
 const q:RevisionQuestion={...a,answer:'B',choices:['A','B','C','D'],correctChoice:1};
 expect(validRevisionQuestion(q)).toBe(true);
 expect(validRevisionChoices(['A','a','C','D'],0,'A')).toBe(false);
 expect(validRevisionChoices(q.choices,9,'B')).toBe(false);
 expect(validRevisionChoices(q.choices,1,'C')).toBe(false);
 expect(revisionChoiceOrder(q,()=>0)).toEqual([1,2,3,0]);
 expect(validRevisionAnswer({question:q,selectedChoice:1,recalled:true})).toBe(true);
 expect(validRevisionAnswer({question:q,selectedChoice:0,recalled:true})).toBe(false);
 expect(validRevisionAnswer({question:q,recalled:true})).toBe(false);
 expect(validRevisionAnswer({question:q,selectedChoice:0,recalled:false})).toBe(true);
 const mixed={...card,revisionQuestions:[q,b]};
 const correct={...round,answers:[{question:q,selectedChoice:1,recalled:true},{question:b,recalled:false}]};
 expect(saved(applyRevisionRound(mixed,correct,today,zone)).progress[0].revisionRound).toEqual(correct);
 expect(applyRevisionRound(mixed,{...correct,answers:[{question:q,selectedChoice:0,recalled:true}]},today,zone)).toHaveProperty('error');
 expect(applyRevisionRound({...mixed,revisionQuestions:[{...q,choices:['A','B','X','D']},b]},correct,today,zone)).toHaveProperty('error');
});

it('keeps authored explanation with the review evidence, rejects changed or malformed explanations and preserves legacy cards',()=>{
 const explained={...a,explanation:'Regression checks earlier behavior after a change.'};
 expect(validRevisionQuestion(a)).toBe(true);
 expect(validRevisionQuestion({...a,explanation:' '})).toBe(false);
 expect(validRevisionQuestion({...a,explanation:'x'.repeat(801)})).toBe(false);
 const input={...card,revisionQuestions:[explained,b]};
 const submitted={...round,answers:[{question:explained,recalled:true},{question:b,recalled:false}]};
 const output=saved(applyRevisionRound(input,submitted,today,zone));
 expect(output.progress[0].revisionRound?.answers[0].question.explanation).toBe(explained.explanation);
 expect(applyRevisionRound({...input,revisionQuestions:[{...explained,explanation:'Changed reason'},b]},submitted,today,zone)).toHaveProperty('error');
 expect(saved(applyRevisionRound(JSON.parse(JSON.stringify(output)),submitted,today,zone))).toEqual(output);
});

describe('exact single question authoring and selected recall',()=>{
 it('uses the same duplicate prompt rule as batch and refuses stale sources or chapters',()=>{
  const duplicate={...a,id:'new',prompt:'  WHAT  regression tests check? ',answer:'Another answer'};
  expect(applyRevisionQuestionChange(card,{kind:'add',draft:duplicate})).toHaveProperty('error');
  expect(applyRevisionQuestionChange(card,{kind:'edit',original:b,draft:{...b,prompt:a.prompt}})).toHaveProperty('error');
  expect(applyRevisionQuestionChange(card,{kind:'add',draft:{...duplicate,prompt:'New distinct',chapterId:'missing'}})).toHaveProperty('error');
  const changed={...card,revisionQuestions:[{...a,answer:'Peer answer'},b]};
  expect(applyRevisionQuestionChange(changed,{kind:'edit',original:a,draft:{...a,prompt:'New'}})).toHaveProperty('error');
  expect(applyRevisionQuestionChange(changed,{kind:'remove',original:a})).toHaveProperty('error');
  expect(applyRevisionQuestionChange({...card,revisionQuestions:[b]},{kind:'edit',original:a,draft:a})).toHaveProperty('error');
  expect(applyRevisionQuestionChange(card,{kind:'add',draft:a})).toHaveProperty('error');
  expect(card.revisionQuestions).toEqual([a,b]);
 });
 it('retains history and exact schedule for explanation edits; real prompt or answer changes reset only the edited schedule',()=>{
  const q={...a,schedule:{stage:1,dueOn:'2026-12-24',lastReviewedOn:today}},prior={...card,revisionQuestions:[q,b]};
  const updated=saved(applyRevisionQuestionChange(prior,{kind:'edit',original:q,draft:{...q,explanation:' New explanation '}}));
  expect(updated.revisionQuestions?.[0]).toMatchObject({explanation:'New explanation',schedule:q.schedule});
  expect(updated.progress).toEqual(prior.progress);expect(updated.revisionQuestions?.[1]).toEqual(b);
  const edited=saved(applyRevisionQuestionChange(updated,{kind:'edit',original:updated.revisionQuestions![0],draft:{...updated.revisionQuestions![0],answer:'New answer'}}));
  expect(edited.revisionQuestions?.[0].schedule).toBeUndefined();
  expect(edited.revisionQuestions?.[1]).toEqual(b);expect(edited.progress).toEqual(prior.progress);
  const removed=saved(applyRevisionQuestionChange(edited,{kind:'remove',original:edited.revisionQuestions![0]}));
  expect(removed.revisionQuestions).toEqual([b]);expect(removed.progress).toEqual(prior.progress);
 });
 it('validates the exact chosen set in selection order, never substitutes, truncates or reveals another card',()=>{
  const c={...b,id:'c',prompt:'Another question'};
  expect(reviewedRevisionSet([a,b,c],[c,a])).toEqual([c,a]);
  for(const selection of [[],[b,b],[{...a,answer:'Changed'}],[{...b,id:'missing'}]])expect(reviewedRevisionSet([a,b,c],selection)).toBeNull();
  expect(reviewedRevisionSet([a,b,b],[b])).toBeNull();
  const many=Array.from({length:501},(_,i)=>({...a,id:'q'+i}));
  expect(reviewedRevisionSet(many,many)).toBeNull();
  expect(reviewedRevisionSet(many,many.slice(0,500))).toHaveLength(500);
 });
});
