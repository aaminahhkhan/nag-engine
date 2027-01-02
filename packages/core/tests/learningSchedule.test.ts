import {describe,it,expect} from 'vitest';
import {learningScheduleIntent,learningScheduleMatches,makeLearningScheduleSeed,makeSelectedLearningScheduleSeed,selectedReadyLearningStep,selectedLearningTaskReceipt,verifyLearningScheduleSeed,nextReadyLearningStep,parseLearningDayCheck,validReviewedTaskCreation,parseReviewedTaskCreationReceipt,type ProjectCard,type ReviewedTaskCreation} from '../src';
const today='2026-12-23',tomorrow='2026-12-24',owner='00000000-0000-4000-8000-000000000001',zone='UTC';
const project:ProjectCard={id:'kotlin',kind:'project',title:'Kotlin course',dueDate:'2027-01-10',nextStep:'',progress:[],learningPath:[
 {id:'a',kind:'lesson',title:'Basics',minutes:20,prerequisites:[],completedOn:today},
 {id:'b',kind:'practice',title:'Arrays',minutes:25,prerequisites:['a']},
 {id:'c',kind:'milestone',title:'Ship demo',minutes:null,prerequisites:['b']},
]};
describe('named and dated learning task review',()=>{
 it('recognizes explicit named/date commands, keeps legacy simple draft, refuses ambiguous or invalid time/day',()=>{
  expect(learningScheduleIntent('Plan my next learning step for Kotlin course tomorrow',today)).toEqual({kind:'review',request:{name:'Kotlin course',targetDay:tomorrow}});
  expect(learningScheduleIntent('Schedule next learning task for "Friday project" on 15 January 2027',today)).toEqual({kind:'review',request:{name:'Friday project',targetDay:'2027-01-15'}});
  expect(learningScheduleIntent('Add my next learning step to Agenda tomorrow',today)).toEqual({kind:'review',request:{name:null,targetDay:tomorrow}});
  expect(learningScheduleIntent('Plan my next learning step on Friday',today)).toEqual({kind:'review',request:{name:null,targetDay:'2026-12-25'}});
  expect(learningScheduleIntent('Draft my next learning task',today)).toBeNull();
  for(const command of ['Plan my next learning step tomorrow at 3','Plan my next learning step next week','Plan my next learning step on 2028-01-01','Plan my next learning step on 2026-12-22','Plan my next learning step on Wednesday','Plan my next learning step for "Kotlin course" on 31 February 2027','Plan my next learning step for "Kotlin course'])expect(learningScheduleIntent(command,today)).toEqual({kind:'clarify'});
  expect(learningScheduleIntent('Don’t plan my next learning step tomorrow',today)).toBeNull();
 });
 it('exact names and distinct project selection; prerequisites must be complete today, not merely on selected future date',()=>{
  const another={...project,id:'other',learningPath:[]};const archive={...project,id:'archive',completed:true};
  const request={name:'KOTLIN  COURSE',targetDay:'2027-01-15'};
  expect(learningScheduleMatches([project,another,archive],request).map(c=>c.id)).toEqual(['kotlin','other']);
  expect(learningScheduleMatches([project,another],{name:'Kotlin',targetDay:tomorrow})).toEqual([]);
  expect(nextReadyLearningStep(project,today)?.title).toBe('Arrays');
  const future={...project,learningPath:project.learningPath!.map(s=>s.id==='a'?{...s,completedOn:tomorrow}:s)};
  expect(nextReadyLearningStep(future,today)).toBeNull();
  const seed=makeLearningScheduleSeed(project,owner,today,zone,request.targetDay);
  expect(verifyLearningScheduleSeed(seed,owner,today,zone,[project])).toBe(true);
  expect(verifyLearningScheduleSeed(seed,owner,today,zone,[project,project])).toBe(false);
  expect(verifyLearningScheduleSeed(seed,owner,today,zone,[future])).toBe(false);
  expect(verifyLearningScheduleSeed(seed,owner,tomorrow,zone,[project])).toBe(false);
  expect(verifyLearningScheduleSeed(seed,'foreign',today,zone,[project])).toBe(false);
 });
 it('plans the exact deliberately selected ready step, not the first one; targets prefill only within the reviewed calendar',()=>{
  const second={...project,learningPath:[...project.learningPath!,{id:'d',kind:'practice' as const,title:'Lists',minutes:45,prerequisites:[],targetDate:'2027-01-05'}]};
  const seed=makeSelectedLearningScheduleSeed(second,owner,today,zone,'d')!;
  expect(seed.step?.title).toBe('Lists');
  expect(seed.targetDay).toBe('2027-01-05');
  expect(nextReadyLearningStep(second,today)?.title).toBe('Arrays');
  expect(verifyLearningScheduleSeed(seed,owner,today,zone,[second])).toBe(true);
  expect(verifyLearningScheduleSeed({...seed,selectedStepId:'b'},owner,today,zone,[second])).toBe(false);
  expect(verifyLearningScheduleSeed({...seed,targetDay:tomorrow},owner,today,zone,[second])).toBe(false);
  expect(verifyLearningScheduleSeed(seed,owner,today,zone,[{...second,learningPath:second.learningPath.map(s=>s.id==='d'?{...s,minutes:50}:s)}])).toBe(false);
  expect(verifyLearningScheduleSeed(seed,owner,today,zone,[second,second])).toBe(false);
  expect(makeSelectedLearningScheduleSeed(second,owner,today,zone,'c')).toBeNull();
  expect(makeSelectedLearningScheduleSeed(second,owner,today,zone,'a')).toBeNull();
  expect(makeSelectedLearningScheduleSeed({...second,archived:{day:today,zone}},owner,today,zone,'d')).toBeNull();
  expect(selectedReadyLearningStep({...second,learningPath:second.learningPath.map(s=>s.id==='a'?{...s,completedOn:tomorrow}:s)},today,'d')).toBeNull();
  const past={...second,learningPath:second.learningPath.map(s=>s.id==='d'?{...s,targetDate:'2026-12-20'}:s)};
  expect(makeSelectedLearningScheduleSeed(past,owner,today,zone,'d')?.targetDay).toBe(today);
  const request:ReviewedTaskCreation={owner,id:'00000000-0000-4000-8000-000000000009',day:today,zone,task:{title:'Lists',kind:'one_off',effort:2,important:false,duration:45,clock:null,days:null,target_day:tomorrow,distinct_title:true}};
  expect(selectedLearningTaskReceipt(seed,request)).toEqual({owner,day:today,zone,cardId:'kotlin',stepId:'d',title:'Lists',date:tomorrow});
  expect(selectedLearningTaskReceipt(seed,{...request,owner:'foreign'})).toBeNull();
  expect(selectedLearningTaskReceipt(seed,{...request,task:{...request.task,title:'Arrays'}})).toBeNull();
  expect(selectedLearningTaskReceipt(seed,{...request,task:{...request.task,distinct_title:undefined}})).toBeNull();
 });
 it('accepts only an exact owner/calendar/title bounded response and exact marker receipt',()=>{
  const raw={owner_id:owner,today,zone,day:tomorrow,title:'Arrays',saved:0,planned:1,outcome:'duplicate'};
  expect(parseLearningDayCheck(raw,owner,today,zone,tomorrow,'Arrays')).toEqual({saved:0,planned:1,outcome:'duplicate'});
  expect(parseLearningDayCheck({...raw,outcome:'clear'},owner,today,zone,tomorrow,'Arrays')).toBeNull();
  expect(parseLearningDayCheck({...raw,owner_id:'foreign'},owner,today,zone,tomorrow,'Arrays')).toBeNull();
  const req:ReviewedTaskCreation={owner,id:'00000000-0000-4000-8000-000000000002',day:today,zone,task:{title:'Arrays',kind:'one_off',effort:2,important:false,duration:25,clock:null,days:null,target_day:tomorrow,distinct_title:true}};
  expect(validReviewedTaskCreation(req,owner)).toBe(true);
  expect(validReviewedTaskCreation({...req,task:{...req.task,kind:'routine',days:[1]}},owner)).toBe(false);
  const response={owner_id:owner,request_id:req.id,outcome:'duplicate',review:{zone,today,task:req.task}};
  expect(parseReviewedTaskCreationReceipt(response,req)).toBe('duplicate');
  const {distinct_title,...ordinary}=req.task;
  expect(parseReviewedTaskCreationReceipt({...response,review:{zone,today,task:ordinary}},{...req,task:ordinary})).toBeNull();
  expect(parseReviewedTaskCreationReceipt({...response,review:{zone,today,task:ordinary}},req)).toBeNull();
 });
});
