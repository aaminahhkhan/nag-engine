import {describe,it,expect} from 'vitest';
import {applyFocusLogReview,focusLogReview,matchingFocusStudy,updateCardFocus,focusMayCreditStudy,validFocusLogRecord} from '../src/planner/focusSession';
import type {ProjectCard} from '../src/planner/projects';
import type {StudySession} from '../src/planner/studyWeek';
import {studyWeekSummary} from '../src/planner/studyWeek';
const zone='Asia/Karachi',today='2026-12-23',now=Date.parse('2026-12-23T12:00:00+05:00'),end=now+15*60000;
const target:StudySession={id:'today',day:today,minutes:15,topic:'Regression',complete:false,onAgenda:true,reminderTime:'17:00'};
const card:ProjectCard={id:'exam',title:'Exam',kind:'exam',nextStep:'',dueDate:'2026-12-24',progress:[],studyPlan:{targetMinutes:60,sessions:[target,{...target,id:'different-duration',minutes:25},{...target,id:'future',day:'2026-12-24'}]}};
const start=(at=now)=>updateCardFocus([card],'exam',{kind:'start',id:'run',minutes:15,zone},today,at);
describe('reviewed focus log and optional study credit',()=>{
 it('requires an actual ended timer and explicit exact study choice; never auto-credits',()=>{
  const cards=start();expect(focusLogReview(cards[0],today,zone,end-1)).toBeNull();
  const review=focusLogReview(cards[0],today,zone,end)!;
  expect(matchingFocusStudy(cards[0],review).map(x=>x.id)).toEqual(['today']);
  const result=applyFocusLogReview(cards,review,today,zone,end);
  if('error'in result)throw Error(result.error);
  expect(result.cards[0].studyPlan).toBe(cards[0].studyPlan);expect(result.cards[0].progress[0].date).toBe(today);
  expect(result.cards[0].progress[0].focusLog).toMatchObject({minutes:15,finishedAtMs:end,finishedZone:zone});
  expect(validFocusLogRecord(result.cards[0].progress[0].focusLog)).toBe(true);
  expect(applyFocusLogReview(result.cards,review,today,zone,end)).toHaveProperty('error');
 });
 it('credits only the exact matching saved session and no other time; rejects moved or changed data',()=>{
  const cards=start();const review=focusLogReview(cards[0],today,zone,end)!;review.credit={kind:'planned',session:{...target}};
  const changed=[{...cards[0],studyPlan:{...cards[0].studyPlan!,sessions:cards[0].studyPlan!.sessions.map(s=>s.id===target.id?{...s,minutes:25}:s)}}];
  expect(applyFocusLogReview(changed,review,today,zone,end)).toHaveProperty('error');
  const result=applyFocusLogReview(cards,review,today,zone,end);if('error'in result)throw Error(result.error);
  expect(result.cards[0].studyPlan!.sessions[0]).toEqual({...target,complete:true,completedOn:today});
  expect(result.cards[0].studyPlan!.sessions.slice(1)).toEqual(cards[0].studyPlan!.sessions.slice(1));
  expect(studyWeekSummary(result.cards[0].studyPlan!,today).done).toBe(15);
  expect(result.cards[0].progress[0].focusLog?.studySessionId).toBe('today');
 });
 it('logs independent completed study explicitly without inventing a planned alarm or chapter',()=>{
  const cards=start();const review=focusLogReview(cards[0],today,zone,end)!;review.credit={kind:'new'};
  const result=applyFocusLogReview(cards,review,today,zone,end);if('error'in result)throw Error(result.error);
  expect(result.cards[0].studyPlan!.sessions.slice(0,3)).toEqual(card.studyPlan!.sessions);
  expect(result.cards[0].studyPlan!.sessions[3]).toEqual({id:'focus:run',day:today,completedOn:today,minutes:15,topic:'Focus study',complete:true,onAgenda:false,reminderTime:null});
  expect(applyFocusLogReview(result.cards,review,today,zone,end)).toHaveProperty('error');
  const bad={...review,credit:{kind:'new' as const,chapter:{id:'missing',subject:'A',title:'B'}}};expect(applyFocusLogReview(cards,bad,today,zone,end)).toHaveProperty('error');
 });
 it('keeps the finished profile day on later logging, never credits a moved calendar or stale review',()=>{
  const cards=start();const tomorrow='2026-12-24',late=Date.parse('2026-12-24T00:01:00+05:00');
  const review=focusLogReview(cards[0],today,zone,end)!;
  expect(applyFocusLogReview(cards,review,tomorrow,zone,late)).toHaveProperty('error');
  const delayed=focusLogReview(cards[0],tomorrow,zone,late)!;expect(delayed.finishDay).toBe(today);
  const changed=focusLogReview(cards[0],today,'UTC',end)!;expect(focusMayCreditStudy(cards[0],changed)).toBe(false);
  const result=applyFocusLogReview(cards,delayed,tomorrow,zone,late);if('error'in result)throw Error(result.error);expect(result.cards[0].progress[0].date).toBe(today);
 });
});
