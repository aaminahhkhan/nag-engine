import { describe, expect, it } from 'vitest';
import { chooseFreeTimeActivity, chooseFreeTimeTask } from '../src/planner/freeTime';

import type {StudySession} from '../src/planner/studyWeek';
import type {ProjectCard} from '../src/planner/projects';
const now = new Date('2026-12-08T12:00:00Z');
const later = (min: number) => new Date(now.getTime() + min * 60_000);
const make = (id: string, duration_min: number | null, extra = {}) => ({
  id, title: id, duration_min, important: false, status: 'pending' as const, ...extra,
});

describe('free-time planner', () => {
  it('prioritizes important work that actually fits', () => {
    const result = chooseFreeTimeTask([
      make('short', 8), make('important', 20, { important: true }), make('too-long', 24, { important: true }),
    ], now, later(25));
    expect(result).toMatchObject({ kind: 'task', task: { id: 'important' } });
  });
  it('keeps a buffer and protects the next scheduled task', () => {
    const result = chooseFreeTimeTask([
      make('long', 20), make('fit', 12),
      make('upcoming', 5, { scheduled_at: later(15).toISOString() }),
    ], now, later(40));
    expect(result).toMatchObject({ kind: 'task', task: { id: 'fit' }, minutesAvailable: 15 });
  });
  it('does not guess a duration, select a completed task, or ignore rest', () => {
    const tasks = [make('unknown', null), { ...make('done', 5), status: 'done' as const }];
    expect(chooseFreeTimeTask(tasks, now, later(15))).toMatchObject({ kind: 'missing_duration' });
    expect(chooseFreeTimeTask(tasks, now, later(15), { rest: true })).toMatchObject({ kind: 'rest' });
    expect(chooseFreeTimeTask(tasks, now, later(0))).toEqual({ kind: 'no_fit', minutesAvailable: 0 });
  });
  it('does not offer excluded tasks', () => {
    expect(chooseFreeTimeTask([make('excluded', 5)], now, later(15), {
      excludedIds: new Set(['excluded']),
    })).toMatchObject({ kind: 'no_fit' });
  });
});

describe('rest-aware suggestions',()=>{
  it('reserves explicitly requested rest and only offers shorter eligible tasks in the remaining time',()=>{
    const tasks=[make('draft',20,{important:true}),make('short',8)];
    expect(chooseFreeTimeTask(tasks,now,later(25),{reserveFirstMinutes:15})).toMatchObject({
      kind:'task',task:{id:'short'},minutesAvailable:10,reservedRestMinutes:15,
    });
    expect(chooseFreeTimeTask(tasks,now,later(25),{reserveFirstMinutes:25})).toEqual({
      kind:'rest_buffer',minutesAvailable:0,reservedRestMinutes:25,
    });
    expect(chooseFreeTimeTask(tasks,now,later(25))).toMatchObject({kind:'task',task:{id:'draft'}});
  });
  it('does not offer work over an in-progress scheduled task or consume the rest buffer before a future commitment',()=>{
    const busy=[make('scheduled',20,{scheduled_at:later(-5).toISOString()}),make('other',5)];
    expect(chooseFreeTimeTask(busy,now,later(45),{reserveFirstMinutes:5})).toEqual({kind:'next_commitment',minutesAvailable:0});
    const next=[make('later',15,{scheduled_at:later(8).toISOString()}),make('other',5)];
    expect(chooseFreeTimeTask(next,now,later(45),{reserveFirstMinutes:15})).toEqual({
      kind:'rest_buffer',reservedRestMinutes:8,minutesAvailable:0,
    });
  });
});

describe('protect uncertain commitments and profile midnight',()=>{
  it('does not offer a task while an earlier meeting with no estimate may still be running',()=>{
    const fixed=make('Tuition class',null,{scheduled_at:later(-10).toISOString()});
    expect(chooseFreeTimeTask([fixed,make('Draft test',5)],now,later(30))).toMatchObject({kind:'unknown_commitment',task:fixed,reason:'duration'});
    expect(chooseFreeTimeTask([fixed,make('Draft test',5)],now,later(30),{rest:true})).toEqual({kind:'rest',minutesAvailable:0});
  });
  it('does not treat a missing timestamp or expired fixed task as flexible',()=>{
    const broken=make('Appointment',10,{scheduled_at:null,schedule_time:'17:00'});
    expect(chooseFreeTimeTask([broken,make('Draft test',5)],now,later(30))).toMatchObject({kind:'unknown_commitment',reason:'time'});
    const expired=make('Past class',10,{scheduled_at:later(-30).toISOString(),important:true});
    expect(chooseFreeTimeTask([expired],now,later(30))).toMatchObject({kind:'no_fit'});
    expect(chooseFreeTimeTask([expired,make('Read notes',5)],now,later(30))).toMatchObject({kind:'task',task:{id:'Read notes'}});
  });
  it('uses profile midnight and only the selected day rather than stale or future work',()=>{
    const late=new Date('2026-12-08T18:55:00Z');
    const end=new Date('2026-12-08T19:30:00Z');
    const options={timeZone:'Asia/Karachi'};
    expect(chooseFreeTimeTask([make('Today',5,{occurrence_date:'2026-12-08'})],late,end,options)).toMatchObject({kind:'no_fit',minutesAvailable:5});
    expect(chooseFreeTimeTask([make('Yesterday',1,{occurrence_date:'2026-12-07'}),make('Tomorrow',1,{occurrence_date:'2026-12-09'})],late,end,options)).toMatchObject({kind:'no_fit',minutesAvailable:5});
    expect(chooseFreeTimeTask([make('Small thing',3,{occurrence_date:'2026-12-08'})],late,end,options)).toMatchObject({kind:'task',task:{id:'Small thing'},minutesAvailable:5});
  });
});

describe('one free-time activity across Agenda and study',()=>{
 const zone='Asia/Karachi',today='2026-12-08';
 const study=(id:string,minutes:number,extra:Partial<StudySession>={}):StudySession=>({id,day:today,minutes,topic:id,complete:false,onAgenda:true,...extra});
 const exam=(id:string,dueDate:string,sessions:StudySession[]):ProjectCard=>({id,title:id,kind:'exam',dueDate,nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions}});
 const choose=(tasks:Parameters<typeof chooseFreeTimeActivity>[0],cards:ProjectCard[],minutes:number,extra:Partial<Parameters<typeof chooseFreeTimeActivity>[4]>={})=>chooseFreeTimeActivity(tasks,cards,now,later(minutes),{timeZone:zone,...extra});
 it('uses the nearest saved exam inside three days over ordinary work, but respects explicit priorities',()=>{
  const cards=[exam('Later','2026-12-11',[study('review later',8)]),exam('Soon','2026-12-09',[study('review soon',20)])];
  expect(choose([make('ordinary',5)],cards,25)).toMatchObject({kind:'study',cardId:'Soon',nearDeadline:true,session:{id:'review soon'}});
  expect(choose([make('important',10,{important:true})],cards,25)).toMatchObject({kind:'task',task:{id:'important'}});
  expect(choose([make('ordinary',5)],cards,15)).toMatchObject({kind:'study',cardId:'Later',session:{id:'review later'}});
 });
 it('does not recommend fresh work while an actual saved local focus timer is running',()=>{
  const card=exam('Active exam','2026-12-09',[study('other study',10)]);
  const timer={id:'local-focus',minutes:15,remainingMs:15*60000,endAtMs:later(5).getTime(),zone};
  const tasks=[make('important',5,{important:true})];
  const running=[{...card,focusSession:timer}];
  expect(choose(tasks,running,25)).toMatchObject({kind:'focus_in_progress',cardId:card.id,title:card.title,minutesAvailable:0});
  expect(choose(tasks,running,25,{rest:true})).toMatchObject({kind:'rest'});
  expect(choose(tasks,[{...card,focusSession:{...timer,endAtMs:null,pausedAtMs:now.getTime()}}],25)).toMatchObject({kind:'task',task:{id:'important'}});
  expect(choose(tasks,[{...card,focusSession:{...timer,endAtMs:now.getTime()}}],25)).toMatchObject({kind:'task',task:{id:'important'}});
  expect(choose(tasks,[{...card,focusSession:{...timer,endAtMs:null,earlyEndAtMs:now.getTime(),remainingMs:14*60000}}],25)).toMatchObject({kind:'task',task:{id:'important'}});
 });
 it('offers a later exam only when no known task fits',()=>{
  const cards=[exam('Later','2026-12-18',[study('quiet study',12)])];
  expect(choose([make('ordinary',5)],cards,25)).toMatchObject({kind:'task'});
  expect(choose([make('unknown',null)],cards,25)).toMatchObject({kind:'study',nearDeadline:false});
 });
 it('respects rest, fixed commitments, the two minute buffer and explicit rest',()=>{
  const cards=[exam('Soon','2026-12-09',[study('only block',20)])];
  expect(choose([],cards,25,{reserveFirstMinutes:5})).toMatchObject({kind:'no_fit',minutesAvailable:20,reservedRestMinutes:5});
  expect(choose([],cards,25,{reserveFirstMinutes:3})).toMatchObject({kind:'study',minutesAvailable:22,reservedRestMinutes:3});
  expect(choose([],cards,25,{reserveFirstMinutes:25})).toMatchObject({kind:'rest_buffer'});
  expect(choose([],cards,25,{rest:true})).toMatchObject({kind:'rest'});
  expect(choose([],cards,45,{commitments:[{starts_at:later(15).toISOString(),ends_at:later(30).toISOString()}]})).toMatchObject({kind:'next_commitment',minutesAvailable:15});
  expect(choose([make('fixed',null,{schedule_time:'17:00',scheduled_at:null})],cards,25)).toMatchObject({kind:'unknown_commitment'});
 });
 it('never treats future, missed, checked, unlinked, scheduled or closed blocks as quick work',()=>{
  const cards=[exam('Soon','2026-12-09',[study('future',5,{day:'2026-12-09'}),study('missed',5,{day:'2026-12-07'}),study('done',5,{complete:true}),study('unlinked',5,{onAgenda:false}),study('clocked',5,{plannedTime:'18:00'}),study('large',40)]),{...exam('closed','2026-12-09',[study('closed',5)]),completed:true},exam('Expired','2026-12-07',[study('expired',5)])];
  expect(choose([],cards,25)).toMatchObject({kind:'no_fit'});
 });
 it('blocks a clock conflict, does not offer study during fixed study, and clips at profile midnight',()=>{
  const cards=[exam('Soon','2026-12-09',[study('untimed',5),study('clock conflict',10,{plannedTime:'17:10',reminderTime:'17:20'})])];
  expect(choose([],cards,25)).toMatchObject({kind:'study_clock_review'});
  const busy=[exam('Soon','2026-12-09',[study('untimed',5),study('clocked',10,{plannedTime:'16:55'})])];
  expect(choose([],busy,25)).toMatchObject({kind:'next_commitment',minutesAvailable:0});
  expect(chooseFreeTimeActivity([],cards.map(c=>({...c,studyPlan:{targetMinutes:5,sessions:[study('untimed',5)]}})),new Date(today+'T18:55Z'),new Date(today+'T19:30Z'),{timeZone:zone})).toMatchObject({kind:'no_fit',minutesAvailable:5});
 });
});

describe('authored project learning fallback',()=>{
 const zone='Asia/Karachi',today='2026-12-08';
 const step=(id:string,minutes:number|null,extra:Partial<import('../src/planner/learningPath').LearningStep>={}):import('../src/planner/learningPath').LearningStep=>({id,title:id,kind:'practice',minutes,prerequisites:[],...extra});
 const course=(id:string,path:import('../src/planner/learningPath').LearningStep[],extra:Partial<ProjectCard>={}):ProjectCard=>({id,title:id,kind:'project',dueDate:'2026-12-20',nextStep:'',progress:[],learningPath:path,...extra});
 const choose=(tasks:Parameters<typeof chooseFreeTimeActivity>[0],cards:ProjectCard[],minutes=25,extra:Partial<Parameters<typeof chooseFreeTimeActivity>[4]>={})=>chooseFreeTimeActivity(tasks,cards,now,later(minutes),{timeZone:zone,...extra});
 const cards=[course('course',[step('Arrays',10),step('Lists',3,{prerequisites:['Arrays']}),step('Unknown',null)])];
 it('offers only a fitting ready authored step after actual Agenda and study',()=>{
  expect(choose([make('unknown',null)],cards)).toMatchObject({kind:'learning',cardId:'course',step:{id:'Arrays',minutes:10}});
  expect(choose([make('task',5)],cards)).toMatchObject({kind:'task',task:{id:'task'}});
  const exam:ProjectCard={kind:'exam',id:'exam',title:'Exam',dueDate:'2026-12-20',nextStep:'',progress:[],studyPlan:{targetMinutes:5,sessions:[{id:'review',topic:'Review',day:today,minutes:5,complete:false,onAgenda:true}]}};
  expect(choose([],[...cards,exam])).toMatchObject({kind:'study',cardId:'exam'});
 });
 it('preserves rest, commitments, safety buffer and timer protection',()=>{
  expect(choose([],cards,25,{rest:true})).toMatchObject({kind:'rest'});
  expect(choose([],cards,25,{reserveFirstMinutes:14})).toMatchObject({kind:'no_fit',minutesAvailable:11});
  expect(choose([],cards,25,{reserveFirstMinutes:13})).toMatchObject({kind:'learning',minutesAvailable:12,reservedRestMinutes:13});
  expect(choose([],cards,25,{commitments:[{starts_at:later(10).toISOString(),ends_at:later(30).toISOString()}]})).toMatchObject({kind:'next_commitment'});
  expect(choose([make('unknown fixed',null,{schedule_time:'17:00'})],cards)).toMatchObject({kind:'unknown_commitment'});
  expect(choose([],[{...cards[0],focusSession:{id:'timer',minutes:15,remainingMs:300000,endAtMs:later(5).getTime(),zone}}])).toMatchObject({kind:'focus_in_progress'});
 });
 it('refuses duplicates, checked steps, missing estimates, future prerequisites, invalid paths and expired projects',()=>{
  const p=course('future',[step('Future',5,{completedOn:'2026-12-09'}),step('Prerequisite dependent',3,{prerequisites:['Future']})]);
  expect(choose([make('  ARRAYS ',null,{occurrence_date:today})],cards)).toMatchObject({kind:'missing_duration'});
  expect(choose([make('Arrays',10,{status:'done',occurrence_date:today})],cards)).toMatchObject({kind:'no_fit'});
  expect(choose([make('Arrays',5,{occurrence_date:'2026-12-09'})],cards)).toMatchObject({kind:'learning'});
  expect(choose([],[p,course('expired',[step('Expired',5)],{dueDate:'2026-12-07'}),course('archived',[step('Archived',5)],{archived:{day:today,zone}}),course('invalid',[step('Invalid',5,{targetDate:'2026-12-21'})]),course('dup',[step('A',5)]),course('dup',[step('B',5)]),course('checked',[step('Checked',5,{completedOn:today})]),course('cycle',[step('cycle',5,{prerequisites:['cycle']})])])).toMatchObject({kind:'no_fit'});
 });
 it('clips a ready learning step at the saved profile midnight rather than device time',()=>{
  const cards=[course('course',[step('Short',3),step('Long',10)])];
  const start=new Date(today+'T18:55:00Z'),end=new Date(today+'T19:30:00Z');
  expect(chooseFreeTimeActivity([],cards,start,end,{timeZone:zone})).toMatchObject({kind:'learning',step:{id:'Short'},minutesAvailable:5});
  expect(chooseFreeTimeActivity([],[course('long',[step('Long',10)])],start,end,{timeZone:zone})).toMatchObject({kind:'no_fit',minutesAvailable:5});
 });
 it('uses explicit earliest target and stable per-step exclusion without duplicate recommendation',()=>{
  const c=[course('long',[step('later',3,{targetDate:'2026-12-19'})]),course('soon',[step('near',10,{targetDate:'2026-12-10'})])];
  expect(choose([],c)).toMatchObject({kind:'learning',cardId:'soon',step:{id:'near'}});
  expect(choose([],c,25,{excludedIds:new Set(['learning:'+JSON.stringify(['soon','near'])])})).toMatchObject({kind:'learning',cardId:'long'});
 });
});
