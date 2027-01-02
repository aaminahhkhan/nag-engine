import {describe,it,expect} from 'vitest';
import {applyFocusLogReview,focusLogReview,matchingFocusStudy,updateCardFocus,focusMayCreditStudy,validFocusLogRecord,matchingFocusLearningSteps,learningFocusMinutes} from '../src/planner/focusSession';
import type {ProjectCard} from '../src/planner/projects';
import type {LearningStep} from '../src/planner/learningPath';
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

describe('link explicit focus evidence to a saved learning step',()=>{
 const first:LearningStep={id:'basics',kind:'skill',title:'Basics',minutes:15,prerequisites:[],completedOn:'2026-12-22'};
 const step:LearningStep={id:'practice',kind:'practice',title:'Build a list',minutes:25,prerequisites:['basics']};
 const blocked:LearningStep={id:'ship',kind:'milestone',title:'Ship',minutes:30,prerequisites:['practice']};
 const project:ProjectCard={id:'project',kind:'project',title:'Kotlin',nextStep:'Practice',dueDate:'2027-01-10',progress:[],learningPath:[first,step,blocked]};
 const begin=()=>updateCardFocus([project],'project',{kind:'start',id:'learning-run',minutes:15,zone},today,now);
 it('requires deliberate ready-step selection and records immutable focus evidence without completing it',()=>{
  const cards=begin(),review=focusLogReview(cards[0],today,zone,end)!;
  expect(review.credit).toEqual({kind:'note'});
  const targets=matchingFocusLearningSteps(cards[0],review);expect(targets).toEqual([{step,prerequisites:[{id:'basics',completedOn:'2026-12-22'}]}]);
  review.credit={kind:'learning',target:targets[0]};
  const result=applyFocusLogReview(cards,review,today,zone,end);if('error'in result)throw Error(result.error);
  const saved=result.cards[0];expect(saved.learningPath).toBe(project.learningPath);expect(saved.studyPlan).toBeUndefined();expect(saved.progress[0].focusLog?.learningTarget).toEqual(targets[0]);
  expect(validFocusLogRecord(JSON.parse(JSON.stringify(saved.progress[0].focusLog)))).toBe(true);
  expect(learningFocusMinutes(saved,'practice')).toBe(15);expect(learningFocusMinutes(saved,'ship')).toBe(0);
  expect(applyFocusLogReview(result.cards,review,today,zone,end)).toHaveProperty('error');
  const afterRename={...saved,learningPath:saved.learningPath!.map(s=>s.id==='practice'?{...s,title:'New title'}:s)};
  expect(afterRename.progress[0].focusLog?.learningTarget?.step.title).toBe('Build a list');
  expect(learningFocusMinutes(afterRename,'practice')).toBe(15);
 });
 it('rejects changed, blocked, completed, stale, wrong-calendar, duplicate and mixed credits without any writes',()=>{
  const cards=begin(),review=focusLogReview(cards[0],today,zone,end)!;const target=matchingFocusLearningSteps(cards[0],review)[0];
  review.credit={kind:'learning',target};
  const updatePath=(path:LearningStep[])=>[{...cards[0],learningPath:path}];
  for(const path of [[first,{...step,title:'Renamed'},blocked],[{...first,completedOn:undefined},step,blocked],[{...first,completedOn:'2026-12-23'},step,blocked],[first,{...step,completedOn:today},blocked],[first,blocked]]){
   expect(applyFocusLogReview(updatePath(path),review,today,zone,end)).toHaveProperty('error');
  }
  expect(applyFocusLogReview(cards,{...review,credit:{kind:'learning',target:{step:blocked,prerequisites:[{id:'practice',completedOn:today}]}}},today,zone,end)).toHaveProperty('error');
  expect(applyFocusLogReview(cards,review,today,'UTC',end)).toHaveProperty('error');
  expect(applyFocusLogReview([...cards,...cards],review,today,zone,end)).toHaveProperty('error');
  const delayedAt=Date.parse('2026-12-24T08:00:00+05:00'),delayed=focusLogReview(cards[0],'2026-12-24',zone,delayedAt)!;
  expect(matchingFocusLearningSteps(cards[0],delayed)).toEqual([target]);
  const foreign=focusLogReview(cards[0],today,'UTC',end)!;expect(matchingFocusLearningSteps(cards[0],foreign)).toEqual([]);
  const futurePrereq=updatePath([{...first,completedOn:'2026-12-24'},step,blocked]);
  expect(matchingFocusLearningSteps(futurePrereq[0],delayed)).toEqual([]);
  expect(validFocusLogRecord({minutes:15,finishedAtMs:end,finishedZone:zone,studySessionId:'x',studyTopic:'x',learningTarget:target})).toBe(false);
  expect(validFocusLogRecord({minutes:15,finishedAtMs:end,finishedZone:zone,learningTarget:{...target,prerequisites:[{id:'basics',completedOn:'2026-12-24'}]}})).toBe(false);
  expect(cards[0].progress).toEqual([]);
 });
});

describe('ending a focus timer early',()=>{
 it('retains only actual active whole minutes, never checks a planned block, and survives a cold reload',()=>{
  const cards=updateCardFocus([card],'exam',{kind:'start-study',id:'partial',target,zone},today,now);
  const paused=updateCardFocus(cards,'exam',{kind:'pause',id:'partial'},today,now+4*60000+30000);
  const resumed=updateCardFocus(paused,'exam',{kind:'resume',id:'partial'},today,now+20*60000);
  const endedAt=now+23*60000+10000;
  const ended=updateCardFocus(resumed,'exam',{kind:'finish-early',id:'partial',zone,day:today,expected:resumed[0].focusSession!},today,endedAt);
  expect(ended).not.toBe(resumed);
  expect(ended[0].progress).toEqual([]);
  expect(ended[0].studyPlan).toBe(card.studyPlan);
  const restored=JSON.parse(JSON.stringify(ended)) as ProjectCard[];
  const review=focusLogReview(restored[0],today,zone,endedAt+60000)!;
  expect(review.credit).toEqual({kind:'note'});
  expect(review.creditedMinutes).toBe(7);
  expect(matchingFocusStudy(restored[0],review)).toEqual([]);
  expect(updateCardFocus(restored,'exam',{kind:'resume',id:'partial'},today,endedAt+60000)).toBe(restored);
  expect(applyFocusLogReview(restored,{...review,creditedMinutes:15},today,zone,endedAt+60000)).toHaveProperty('error');
  expect(applyFocusLogReview(restored,{...review,credit:{kind:'planned',session:target}},today,zone,endedAt+60000)).toHaveProperty('error');
  const saved=applyFocusLogReview(restored,{...review,credit:{kind:'new'}},today,zone,endedAt+60000);
  if('error'in saved)throw Error(saved.error);
  expect(saved.cards[0].studyPlan!.sessions.slice(0,3)).toEqual(card.studyPlan!.sessions);
  expect(saved.cards[0].studyPlan!.sessions[3]).toMatchObject({minutes:7,complete:true,onAgenda:false,reminderTime:null});
  expect(saved.cards[0].progress[0].focusLog).toMatchObject({minutes:7,plannedMinutes:15,finishedAtMs:endedAt,finishedZone:zone,plannedTargetId:target.id});
  expect(validFocusLogRecord(saved.cards[0].progress[0].focusLog)).toBe(true);
  expect(applyFocusLogReview(saved.cards,review,today,zone,endedAt+60000)).toHaveProperty('error');
 });
 it('rejects sub-minute, stale, expired and wrong-calendar stops; paused waiting does not earn time',()=>{
  const cards=start();
  for(const at of [now-1,now+59999,end])expect(updateCardFocus(cards,'exam',{kind:'finish-early',id:'run',zone,day:today,expected:cards[0].focusSession!},today,at)).toBe(cards);
  expect(updateCardFocus(cards,'exam',{kind:'finish-early',id:'other',zone,day:today,expected:cards[0].focusSession!},today,now+120000)).toBe(cards);
  expect(updateCardFocus(cards,'exam',{kind:'finish-early',id:'run',zone,day:today,expected:cards[0].focusSession!},'2026-12-24',now+120000)).toBe(cards);
  const paused=updateCardFocus(cards,'exam',{kind:'pause',id:'run'},today,now+120000);
  expect(updateCardFocus(paused,'exam',{kind:'finish-early',id:'run',zone,day:today,expected:cards[0].focusSession!},today,now+3600000)).toBe(paused);
  const ended=updateCardFocus(paused,'exam',{kind:'finish-early',id:'run',zone,day:today,expected:paused[0].focusSession!},today,now+3600000);
  const review=focusLogReview(ended[0],today,zone,now+3600000)!;
  expect(review.creditedMinutes).toBe(2);
  expect(review.session.earlyEndAtMs).toBe(now+120000);
  const tomorrow='2026-12-24',tomorrowAt=Date.parse('2026-12-24T08:00:00+05:00');
  const lateEnd=updateCardFocus(paused,'exam',{kind:'finish-early',id:'run',zone,day:tomorrow,expected:paused[0].focusSession!},tomorrow,tomorrowAt);
  const lateReview=focusLogReview(lateEnd[0],tomorrow,zone,tomorrowAt)!;
  expect(lateReview.finishDay).toBe(today);expect(lateReview.creditedMinutes).toBe(2);
  const legacy=[{...paused[0],focusSession:{...paused[0].focusSession!,pausedAtMs:undefined}}];
  expect(updateCardFocus(legacy,'exam',{kind:'finish-early',id:'run',zone,day:today,expected:legacy[0].focusSession},today,now+3600000)).toBe(legacy);
  expect(validFocusLogRecord({minutes:15,plannedMinutes:15,finishedAtMs:end,finishedZone:zone})).toBe(false);
  expect(validFocusLogRecord({minutes:0,plannedMinutes:15,finishedAtMs:end,finishedZone:zone})).toBe(false);
  const changed=focusLogReview(ended[0],today,'UTC',now+3600000)!;
  expect(focusMayCreditStudy(ended[0],changed)).toBe(false);
  expect(applyFocusLogReview(ended,{...changed,credit:{kind:'new'}},today,'UTC',now+3600000)).toHaveProperty('error');
  const note=applyFocusLogReview(ended,changed,today,'UTC',now+3600000);
  if('error'in note)throw Error(note.error);
  expect(note.cards[0].progress[0].focusLog).toMatchObject({minutes:2,plannedMinutes:15,finishedZone:zone});
  expect(note.cards[0].studyPlan).toBe(card.studyPlan);
 });
});
