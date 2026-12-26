import {describe,it,expect} from 'vitest';
import {applyFocusLogReview,focusLogReview,isFocusSession,makeStudyFocusSeed,verifyStudyFocusSeed,updateCardFocus,validFocusLogRecord,focusRemainingMs} from '../src/planner/focusSession';
import type {ProjectCard} from '../src/planner/projects';
import type {StudySession} from '../src/planner/studyWeek';
const owner='nora',day='2026-12-23',zone='Asia/Karachi',start=Date.parse(day+'T16:55:00+05:00'),end=start+30*60_000;
const first:StudySession={id:'regression',day,minutes:30,topic:'Testing: Regression',complete:false,onAgenda:true,plannedTime:'16:55',reminderTime:null};
const other:StudySession={...first,id:'boundaries',topic:'Testing: Boundaries',plannedTime:'16:20'};
const exam:ProjectCard={id:'exam',title:'Software exam',kind:'exam',dueDate:'2026-12-24',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[first,other]}};
const action={kind:'start-study',id:'timer',target:first,zone} as const;
const startTimer=()=>updateCardFocus([exam],exam.id,action,day,start);

describe('owned exact Agenda study focus',()=>{
 it('validates one explicit linked current study block, not an arbitrary duration/card',()=>{
  const seed=makeStudyFocusSeed(owner,day,zone,exam,first)!;
  expect(verifyStudyFocusSeed(seed,owner,day,zone,[exam])).toBe(exam);
  expect(verifyStudyFocusSeed(seed,'other',day,zone,[exam])).toBeNull();
  expect(verifyStudyFocusSeed(seed,owner,day,'UTC',[exam])).toBeNull();
  expect(verifyStudyFocusSeed(seed,owner,day,zone,[exam,exam])).toBeNull();
  expect(makeStudyFocusSeed(owner,day,zone,exam,{...first,minutes:45})).toBeNull();
  const moved={...first,day:'2026-12-24'};expect(makeStudyFocusSeed(owner,day,zone,{...exam,studyPlan:{targetMinutes:30,sessions:[moved]}},moved)).toBeNull();
  const badClock={...first,reminderTime:'17:30'};expect(makeStudyFocusSeed(owner,day,zone,{...exam,studyPlan:{targetMinutes:30,sessions:[badClock]}},badClock)).toBeNull();
  const complete={...first,complete:true};expect(makeStudyFocusSeed(owner,day,zone,{...exam,studyPlan:{targetMinutes:30,sessions:[complete]}},complete)).toBeNull();
  const cards=[exam];expect(updateCardFocus(cards,exam.id,{...action,target:{...first,minutes:31}},day,start)).toBe(cards);
  expect(updateCardFocus(cards,exam.id,action,day,Date.parse('2026-12-24T00:01:00+05:00'))).toBe(cards);
  expect(isFocusSession({id:'unlinked',minutes:30,remainingMs:1800000,endAtMs:end,zone})).toBe(false);
  expect(validFocusLogRecord({minutes:30,finishedAtMs:end,finishedZone:zone})).toBe(false);
 });
 it('starts exact 30 minutes, restores it, preselects only its own block and commits once after explicit review',()=>{
  const cards=startTimer(),timer=cards[0].focusSession!;expect(timer.minutes).toBe(30);expect(timer.studyTarget).toEqual(first);expect(isFocusSession(JSON.parse(JSON.stringify(timer)))).toBe(true);
  expect(cards[0].studyPlan).toBe(exam.studyPlan);expect(cards[0].progress).toEqual([]);
  expect(focusRemainingMs(timer,start+10*60000)).toBe(20*60000);
  expect(updateCardFocus(cards,exam.id,{kind:'start-study',id:'second',target:other,zone},day,start)).toBe(cards);
  expect(updateCardFocus(cards,exam.id,{kind:'log',id:timer.id},day,end)).toBe(cards);
  const review=focusLogReview(cards[0],day,zone,end)!;expect(review.credit).toEqual({kind:'planned',session:first});
  const saved=applyFocusLogReview(cards,review,day,zone,end);if('error'in saved)throw Error(saved.error);
  expect(saved.cards[0].focusSession).toBeUndefined();expect(saved.cards[0].studyPlan!.sessions).toEqual([{...first,complete:true,completedOn:day},other]);
  const logged=saved.cards[0].progress[0].focusLog!;expect(logged).toMatchObject({minutes:30,plannedTargetId:first.id,studySessionId:first.id});expect(validFocusLogRecord(logged)).toBe(true);
  expect(applyFocusLogReview(saved.cards,review,day,zone,end)).toHaveProperty('error');
 });
 it('refuses stale credit and makes note-only the default after a changed block, without discarding the real timer',()=>{
  const cards=startTimer(),originalReview=focusLogReview(cards[0],day,zone,end)!;
  const edited={...first,topic:'Edited in another tab'};const changed=[{...cards[0],studyPlan:{targetMinutes:60,sessions:[edited,other]}}];
  expect(applyFocusLogReview(changed,originalReview,day,zone,end)).toHaveProperty('error');
  const fresh=focusLogReview(changed[0],day,zone,end)!;expect(fresh.credit).toEqual({kind:'note'});
  const saved=applyFocusLogReview(changed,fresh,day,zone,end);if('error'in saved)throw Error(saved.error);
  expect(saved.cards[0].studyPlan).toEqual(changed[0].studyPlan);expect(saved.cards[0].progress[0].focusLog).toMatchObject({minutes:30,plannedTargetId:first.id});expect(saved.cards[0].progress[0].focusLog).not.toHaveProperty('studySessionId');
  expect(focusLogReview(cards[0],day,'UTC',end)?.credit).toEqual({kind:'note'});
 });
});
