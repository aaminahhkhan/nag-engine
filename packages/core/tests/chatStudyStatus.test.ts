import {describe,it,expect} from 'vitest';
import {parseChatStudyStatus,makeStudyStatusReview,applyStudyStatusReview,studyStatusChoices} from '../src/planner/chatStudyStatus';
import type {ProjectCard} from '../src/planner/projects';
const day='2026-12-23',owner='ada',zone='Asia/Karachi';
const session={id:'one',day,topic:'Testing: Short review',minutes:20,onAgenda:true,complete:false,plannedTime:'15:00'};
const card:ProjectCard={kind:'exam',id:'exam',title:'Networks',dueDate:'2027-01-04',nextStep:'Notes',progress:[],studyPlan:{targetMinutes:60,sessions:[session]}};
const other={...card,id:'other',title:'Other',studyPlan:{targetMinutes:60,sessions:[{...session,id:'two',minutes:40}]}};
const request={topic:session.topic,scheduledDay:day,complete:true};
describe('explicit reviewed study status',()=>{
 it('parses only a scoped authored study-session command',()=>{
   expect(parseChatStudyStatus('Mark study session: Testing: Short review',day)).toEqual(request);
   expect(parseChatStudyStatus('I finished my study session for Testing: Short review | Networks | yesterday',day)).toEqual({...request,exam:'Networks',scheduledDay:'2026-12-22'});
   expect(parseChatStudyStatus('Undo study session: Testing: Short review | Networks | today',day)).toEqual({...request,exam:'Networks',complete:false});
   for(const t of ['Mark study session','Mark study session: X | Exam | tomorrow','Undo study session: X | Exam | 2026-02-30','Mark study session: A; B','Mark study session: A | | today'])expect(parseChatStudyStatus(t,day)).toBe('clarify');
   expect(parseChatStudyStatus('I studied hard today',day)).toBeNull();
 });
 it('requires exact title and date, exposes duplicates rather than guessing',()=>{
  expect(studyStatusChoices([card,other],request,day)).toHaveLength(2);
  expect(studyStatusChoices([card,other],{...request,exam:' networks '},day)).toHaveLength(1);
  expect(studyStatusChoices([card],{...request,topic:'Testing'},day)).toEqual([]);
  expect(studyStatusChoices([card],{...request,scheduledDay:'2026-12-22'},day)).toEqual([]);
  expect(studyStatusChoices([{...card,archived:{day,zone}},other],request,day)).toHaveLength(1);
 });
 it('changes only chosen exact canonical session and can undo today without reward',()=>{
  const cards=[card,other],draft=makeStudyStatusReview(cards,request,owner,day,zone)!;
  const marked=applyStudyStatusReview(draft,draft.choices[0],cards,owner,day,zone);
  if('error'in marked)throw Error(marked.error);
  expect(marked.session).toEqual({...session,complete:true,completedOn:day});
  expect(marked.cards[1]).toBe(other);
  expect(marked.cards[0].progress).toEqual([]);
  expect(card.studyPlan!.sessions[0].complete).toBe(false);
  const undo=makeStudyStatusReview(marked.cards,{...request,complete:false},owner,day,zone)!;
  const result=applyStudyStatusReview(undo,undo.choices[0],marked.cards,owner,day,zone);
  expect(result).toMatchObject({session:{complete:false,completedOn:undefined}});
  expect(studyStatusChoices(marked.cards,{...request,complete:false},'2026-12-24')).toHaveLength(0);
 });
 it('rejects altered choices, stale matching set, foreign scope, future and repeated confirmations',()=>{
  const cards=[card,other],draft=makeStudyStatusReview(cards,request,owner,day,zone)!;
  const changed=[{...card,studyPlan:{targetMinutes:60,sessions:[{...session,minutes:50}]}},other];
  expect(applyStudyStatusReview(draft,draft.choices[0],changed,owner,day,zone)).toHaveProperty('error');
  expect(applyStudyStatusReview(draft,draft.choices[0],[card],owner,day,zone)).toHaveProperty('error');
  expect(applyStudyStatusReview(draft,{...draft.choices[0],cardId:'foreign'},cards,owner,day,zone)).toHaveProperty('error');
  for(const [o,d,z] of [['other',day,zone],[owner,'2026-12-24',zone],[owner,day,'UTC']])expect(applyStudyStatusReview(draft,draft.choices[0],cards,o,d,z)).toHaveProperty('error');
  const marked=applyStudyStatusReview(draft,draft.choices[0],cards,owner,day,zone);if('error'in marked)throw Error(marked.error);
  expect(applyStudyStatusReview(draft,draft.choices[0],marked.cards,owner,day,zone)).toHaveProperty('error');
 });
});
