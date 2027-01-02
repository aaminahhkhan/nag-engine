import {describe,it,expect} from 'vitest';
import {chapterUpdateChoices,chapterUpdateUnchanged,parseChatChapterUpdate,makeChapterUpdateReview,applyChapterUpdateReview} from '../src/planner/chatChapterUpdate';
import type {ExamChapter} from '../src/planner/revisionPlan';
import type {ProjectCard} from '../src/planner/projects';
const day='2026-12-23',owner='ada',zone='Asia/Karachi';
const chapter:ExamChapter={id:'first',subject:'Testing',title:'Coverage',estimatedMinutes:40,difficulty:'hard',status:'learning',studyMethod:'read'};
const other:ExamChapter={...chapter,id:'second',subject:'Networks',confidence:'low'};
const card:ProjectCard={id:'exam',kind:'exam',title:'Final exam',dueDate:'2027-01-04',nextStep:'Review',progress:[],chapters:[chapter,other],studyPlan:{targetMinutes:80,sessions:[{id:'session',day,topic:'My private topic label',minutes:20,onAgenda:true,complete:false,chapterId:chapter.id,studyMethod:'read'}]}};
const second:ProjectCard={...card,id:'second-exam',title:'Second exam',chapters:[{...chapter,id:'third'}]};
const req={chapter:'Coverage',change:{field:'confidence',value:'low'}} as const;
describe('reviewed personal chapter changes',()=>{
 it('parses bounded exact fields and rejects ambiguous values',()=>{
  expect(parseChatChapterUpdate('Set chapter confidence: Needs practice | Coverage | Final exam | Testing')).toEqual({...req,exam:'Final exam',subject:'Testing'});
  expect(parseChatChapterUpdate('Set chapter status: Reviewed | Coverage')).toEqual({chapter:'Coverage',change:{field:'status',value:'reviewed'}});
  expect(parseChatChapterUpdate('Set chapter method: Active recall | Coverage')).toEqual({chapter:'Coverage',change:{field:'studyMethod',value:'recall'}});
  expect(parseChatChapterUpdate('Set chapter confidence: clear | Coverage')).toEqual({chapter:'Coverage',change:{field:'confidence',value:null}});
  for(const input of ['Set chapter confidence','Set chapter confidence: 70% | Coverage','Set chapter status: done | Coverage','Set chapter method: Active recall | Coverage | | Testing','Set chapter status: Reviewed | A; B'])expect(parseChatChapterUpdate(input)).toBe('clarify');
  expect(parseChatChapterUpdate('I feel confident')).toBeNull();
 });
 it('retains duplicate candidates including those already set and exact optional exam/subject',()=>{
  const rows=chapterUpdateChoices([card,second],req);expect(rows).toHaveLength(3);
  expect(rows.some(r=>chapterUpdateUnchanged(r,req))).toBe(true);
  expect(chapterUpdateChoices([card,second],{...req,exam:'Final exam',subject:'testing'})).toHaveLength(1);
  expect(chapterUpdateChoices([card],{...req,chapter:'Cover'})).toEqual([]);
  expect(chapterUpdateChoices([{...card,completed:true},{...second,archived:{day,zone}}],req)).toEqual([]);
 });
 it('updates only one declared field without changing actual study, method snapshot, or other card',()=>{
  const cards=[card,second],request={...req,exam:card.title,subject:chapter.subject},review=makeChapterUpdateReview(cards,request,owner,day,zone)!;
  const result=applyChapterUpdateReview(review,review.choices[0],cards,owner,day,zone);
  if('error'in result)throw Error(result.error);
  expect(result.cards[0]).toEqual({...card,chapters:[{...chapter,confidence:'low'},other]});expect(result.cards[0].studyPlan).toBe(card.studyPlan);expect(result.cards[1]).toBe(second);
  const clear={...request,change:{field:'studyMethod',value:null}} as const,next=makeChapterUpdateReview(result.cards,clear,owner,day,zone)!;
  const cleared=applyChapterUpdateReview(next,next.choices[0],result.cards,owner,day,zone);
  if('error'in cleared)throw Error(cleared.error);expect(cleared.cards[0].chapters![0].studyMethod).toBeUndefined();expect(cleared.cards[0].studyPlan).toBe(card.studyPlan);
  const status={...request,change:{field:'status',value:'reviewed'}} as const,progress=makeChapterUpdateReview(cleared.cards,status,owner,day,zone)!;
  const reviewed=applyChapterUpdateReview(progress,progress.choices[0],cleared.cards,owner,day,zone);if('error'in reviewed)throw Error(reviewed.error);
  expect(reviewed.cards[0].chapters![0].status).toBe('reviewed');expect(reviewed.cards[0].studyPlan).toBe(card.studyPlan);expect(reviewed.cards[0].progress).toBe(card.progress);
 });
 it('rejects stale candidates, selected forgery, repeat and foreign owner/day/zone',()=>{
  const cards=[card,second],review=makeChapterUpdateReview(cards,req,owner,day,zone)!,choice=review.choices.find(c=>c.chapter.id==='first')!;
  for(const changed of [[card],[{...card,chapters:[{...chapter,estimatedMinutes:45},other]},second]])expect(applyChapterUpdateReview(review,choice,changed,owner,day,zone)).toHaveProperty('error');
  for(const [o,d,z] of [['other',day,zone],[owner,'2026-12-24',zone],[owner,day,'UTC']])expect(applyChapterUpdateReview(review,choice,cards,o,d,z)).toHaveProperty('error');
  expect(applyChapterUpdateReview(review,{...choice,cardId:'foreign'},cards,owner,day,zone)).toHaveProperty('error');
  expect(applyChapterUpdateReview(review,review.choices.find(c=>c.chapter.id==='second')!,cards,owner,day,zone)).toHaveProperty('error');
  const result=applyChapterUpdateReview(review,choice,cards,owner,day,zone);if('error'in result)throw Error(result.error);
  expect(applyChapterUpdateReview(review,choice,result.cards,owner,day,zone)).toHaveProperty('error');
 });
});
