import {describe,it,expect} from 'vitest';
import {parseChatLearningStatus,makeLearningStatusReview,applyLearningStatusReview,learningStatusBlocker,learningStatusChoices} from '../src/planner/chatLearningStatus';
import type {ProjectCard} from '../src/planner/projects';
import type {LearningStep} from '../src/planner/learningPath';
const today='2026-12-23',owner='ada',zone='Asia/Karachi';
const one:LearningStep={id:'one',kind:'lesson',title:'Arrays',minutes:25,prerequisites:[]};
const two:LearningStep={id:'two',kind:'practice',title:'Build a list',minutes:40,prerequisites:['one']};
const card:ProjectCard={kind:'project',id:'course',title:'Kotlin course',dueDate:'2027-01-04',nextStep:'Practice',progress:[],learningPath:[one,two]};
const other:ProjectCard={...card,id:'other',title:'Other'};
const req={step:'Arrays',complete:true};
describe('explicit reviewed learning status',()=>{
 it('only accepts exact authored commands and keeps ambiguous input out of generic saves',()=>{
  expect(parseChatLearningStatus('I finished my learning step for Arrays | Kotlin course')).toEqual({...req,project:'Kotlin course'});
  expect(parseChatLearningStatus('Undo learning step: Arrays')).toEqual({...req,complete:false});
  for(const t of ['Mark learning step','Mark learning step: A; B','Mark learning step: A |','Mark learning step: A | P | today'])expect(parseChatLearningStatus(t)).toBe('clarify');
  expect(parseChatLearningStatus('I learned arrays')).toBeNull();
 });
 it('lists blocked duplicates instead of silently selecting another project',()=>{
  const blocked={...card,learningPath:[{...one,completedOn:today},two]};
  const r=makeLearningStatusReview([blocked,other],req,owner,today,zone)!;
  expect(r.choices).toHaveLength(2);
  expect(learningStatusBlocker(r.choices[0],req,today)).toBe('Already completed.');
  expect(learningStatusBlocker(r.choices[1],req,today)).toBeNull();
  expect(learningStatusChoices([card,other],{...req,project:'Kotlin course'},today)).toHaveLength(1);
  expect(learningStatusChoices([card],{...req,step:'Array'},today)).toEqual([]);
  expect(learningStatusChoices([{...card,completed:true}],req,today)).toEqual([]);
  expect(learningStatusChoices([{...card,archived:{day:today,zone}}],req,today)).toEqual([]);
 });
 it('enforces prerequisites and dependent history via the canonical learning change',()=>{
  const cards=[card,other],pending=makeLearningStatusReview(cards,{step:two.title,project:card.title,complete:true},owner,today,zone)!;
  expect(learningStatusBlocker(pending.choices[0],pending.request,today)).toBe('Finish Arrays first.');
  expect(applyLearningStatusReview(pending,pending.choices[0],cards,owner,today,zone)).toHaveProperty('error');
  const draft=makeLearningStatusReview(cards,{...req,project:card.title},owner,today,zone)!;
  const marked=applyLearningStatusReview(draft,draft.choices[0],cards,owner,today,zone);
  if('error'in marked)throw Error(marked.error);
  expect(marked.cards[0]).toEqual({...card,learningPath:[{...one,completedOn:today},two]});expect(marked.cards[1]).toBe(other);
  const next=makeLearningStatusReview(marked.cards,pending.request,owner,today,zone)!;
  const done=applyLearningStatusReview(next,next.choices[0],marked.cards,owner,today,zone);
  if('error'in done)throw Error(done.error);
  const undo=makeLearningStatusReview(done.cards,{...req,project:card.title,complete:false},owner,today,zone)!;
  expect(learningStatusBlocker(undo.choices[0],undo.request,today)).toBe('Undo Build a list first.');
  expect(applyLearningStatusReview(undo,undo.choices[0],done.cards,owner,today,zone)).toHaveProperty('error');
  const undoTwo=makeLearningStatusReview(done.cards,{...pending.request,complete:false},owner,today,zone)!;
  const undone=applyLearningStatusReview(undoTwo,undoTwo.choices[0],done.cards,owner,today,zone);
  if('error'in undone)throw Error(undone.error);
  const undoOne=makeLearningStatusReview(undone.cards,undo.request,owner,today,zone)!;
  expect(applyLearningStatusReview(undoOne,undoOne.choices[0],undone.cards,owner,today,zone)).toEqual({cards,complete:false});
 });
 it('refuses exact path, choice, duplicate set, owner and calendar mutations',()=>{
  const cards=[card,other],draft=makeLearningStatusReview(cards,req,owner,today,zone)!;
  const changed=[{...card,learningPath:[one,{...two,minutes:45}]},other];
  for(const c of [changed,[card],[{...card,dueDate:'2027-01-05'},other]])expect(applyLearningStatusReview(draft,draft.choices[0],c,owner,today,zone)).toHaveProperty('error');
  for(const [o,d,z] of [['foreign',today,zone],[owner,'2026-12-24',zone],[owner,today,'UTC']])expect(applyLearningStatusReview(draft,draft.choices[0],cards,o,d,z)).toHaveProperty('error');
  expect(applyLearningStatusReview(draft,{...draft.choices[0],cardId:'foreign'},cards,owner,today,zone)).toHaveProperty('error');
  expect(learningStatusChoices([card,card],req,today)).toEqual([]);
  const marked=applyLearningStatusReview(draft,draft.choices[0],cards,owner,today,zone);if('error'in marked)throw Error(marked.error);
  expect(applyLearningStatusReview(draft,draft.choices[0],marked.cards,owner,today,zone)).toHaveProperty('error');
 });
});
