import {describe,expect,it} from 'vitest';
import {planAdviceDrafts,planAdviceTitleKey,reviewTaskPlan,planAdviceLaterRange,planAdviceLaterTasks,type PlanAdviceDraft} from '../src/planner/taskPlanAdvice';
import {progressHistoryDays,type ProgressHistory} from '../src/planner/progressHistory';
import type {SavedTaskResult,SavedTaskRow} from '../src/planner/chatSavedTaskLookup';
import type {ProtectedTime} from '../src/planner/protectedTime';
import type {ProjectCard} from '../src/planner/projects';
import type {HomeTaskItem} from '../src/home/taskOrdering';
const today='2026-12-23',zone='UTC',now=new Date(today+'T20:00:00Z');
const draft:PlanAdviceDraft={title:'Write report',day:today,minutes:540,kind:'one_off'};
const progress:ProgressHistory={owner:'qa',today,zone,window:14,days:progressHistoryDays(today,14).map(day=>({day,closed:day!==today,done:day===today?1:1,pending:day===today?2:0,skipped:0,taskXP:0,taskCoins:0}))};
const previous:SavedTaskRow={id:'a',task_id:'b',day:'2026-12-22',title:draft.title,kind:'one_off',status:'skipped',archived:false,important:false,minutes:90,clock:null,at:null,corrected_status:null,carried_on:null};
const result=(rows:SavedTaskRow[]):SavedTaskResult=>({outcome:'found',rows});
const sleep:ProtectedTime[]=[{id:'one',kind:'sleep',title:'Sleep',day:today,time:'22:00',minutes:480},{id:'two',kind:'sleep',title:'Sleep overlap',day:today,time:'23:00',minutes:480}];
const pending:HomeTaskItem={id:'p',task_id:'p',title:'Read',kind:'one_off',occurrence_date:today,status:'pending',effort:2,important:false,duration_min:30,xp_awarded:0,coins_awarded:0,scheduled_at:null};
describe('reviewable factual plan advice',()=>{
 it('does not treat malformed/oversized time or selected date as a draft',()=>{
  expect(planAdviceDrafts([{...draft,duration:'8e2'}],today)).toBeNull();
  expect(planAdviceDrafts([{...draft,duration:'540',day:'2026-12-22'}],today)).toBeNull();
  expect(planAdviceDrafts([{...draft,duration:'540'}],today)).toEqual([draft]);
  expect(planAdviceDrafts([{...draft,duration:''}],today)?.[0].minutes).toBeNull();
 });
 it('warns for one long task, verified overlapping sleep capacity and actual seven closed days',()=>{
  const output=reviewTaskPlan({drafts:[draft],today,zone,now,tasks:[pending],verifiedPlan:{protectedTimes:sleep,cards:[],privateReminders:[]},progress,past:new Map([[planAdviceTitleKey(draft),result([previous])]])});
  expect(output.notes).toEqual([
   {kind:'long',title:draft.title,minutes:540},
   {kind:'capacity',plannedMinutes:570,availableMinutes:120,reservedMinutes:120,draftMinutes:540,taskMinutes:30,studyMinutes:0,unknownEstimates:0},
   {kind:'heavy',planned:4,recentDone:7},
   {kind:'history',title:draft.title,day:previous.day,minutes:90}
  ]);
  expect(output.weekChecked&&output.capacityChecked).toBe(true);
  expect(output.pastChecked).toBe(1);
 });
 it('does not claim incomplete, zero, or future weekly history; no unverified waking hours',()=>{
  const incomplete={...progress,days:progress.days.map(d=>d.day==='2026-12-20'?{...d,closed:false}:d)};
  const out=reviewTaskPlan({drafts:[{...draft,minutes:15}],today,zone,now,tasks:[],progress:incomplete});
  expect(out.notes).toEqual([]);expect(out.weekChecked||out.capacityChecked).toBe(false);
  expect(reviewTaskPlan({drafts:[{...draft,day:'2026-12-24',minutes:500}],today,zone,now,tasks:[],progress,verifiedPlan:{protectedTimes:sleep,cards:[],privateReminders:[]}}).notes.map(n=>n.kind)).toEqual(['long']);
  expect(reviewTaskPlan({drafts:[draft],today,zone,now:new Date('2026-12-24T00:00Z'),tasks:[],progress}).notes).toEqual([]);
 });
 it('uses the profile zone and refuses ambiguous sleep clocks rather than guessing a DST day',()=>{
  const day='2026-11-01',zone='America/New_York',now=new Date('2026-11-01T04:00:00Z');
  const proposed={...draft,day,minutes:1440};
  const ambiguous:ProtectedTime={id:'dst',kind:'sleep',title:'Sleep',day,time:'01:30',minutes:480};
  const checked=reviewTaskPlan({drafts:[proposed],today:day,zone,now,tasks:[],verifiedPlan:{protectedTimes:[ambiguous],cards:[],privateReminders:[]}});
  expect(checked.capacityChecked).toBe(false);
  expect(checked.notes.map(n=>n.kind)).toEqual(['long']);
  const late=new Date('2026-11-02T03:00:00Z'); // 22:00 in the actual profile zone
  const actual=reviewTaskPlan({drafts:[{...proposed,minutes:180}],today:day,zone,now:late,tasks:[],verifiedPlan:{protectedTimes:[],cards:[],privateReminders:[]}});
  expect(actual.notes).toEqual([{kind:'capacity',plannedMinutes:180,availableMinutes:120,reservedMinutes:0,draftMinutes:180,taskMinutes:0,studyMinutes:0,unknownEstimates:0}]);
 });
 it('treats a closed week with zero checked entries as no usable comparison baseline',()=>{
  const zero={...progress,days:progress.days.map(r=>({...r,done:0}))};
  const out=reviewTaskPlan({drafts:[{...draft,minutes:15}],today,zone,now,tasks:[],progress:zero});
  expect(out.weekChecked).toBe(false);expect(out.notes).toEqual([]);
 });
 it('reports the exact sequence of comparable skipped entries but clears it on newer positive or ambiguous evidence',()=>{
  const earlier={...previous,day:'2026-12-21'},drafts=[{...draft,minutes:120}],key=planAdviceTitleKey(draft);
  const input={drafts,today,zone,now,tasks:[]};
  expect(reviewTaskPlan({...input,past:new Map([[key,result([earlier,previous])]])}).notes)
    .toEqual([{kind:'history',title:draft.title,day:previous.day,minutes:90,consecutiveSkips:2}]);
  for(const newer of [{...previous,day:'2026-12-22',status:'done' as const,minutes:null},{...previous,day:'2026-12-22',minutes:500},{...previous,day:'2026-12-22',status:'pending' as const}]){
   expect(reviewTaskPlan({...input,past:new Map([[key,result([earlier,newer])]])}).notes).toEqual([]);
  }
 });
 it('does not count elapsed timed tasks or fabricate actual duration; no old skip after a correction, carry, later completion or uncertain pending entry',()=>{
  for(const latest of [
   {...previous,corrected_status:'done' as const},
   {...previous,carried_on:today},
   {...previous,status:'done' as const},
   {...previous,status:'pending' as const},
  ]){
   const out=reviewTaskPlan({drafts:[{...draft,minutes:90}],today,zone,now,
    tasks:[{...pending,duration_min:90,schedule_time:'18:00',scheduled_at:today+'T18:00:00Z'}],verifiedPlan:{protectedTimes:sleep,cards:[],privateReminders:[]},
    past:new Map([[planAdviceTitleKey(draft),result([{...previous,day:'2026-12-21'},latest])]])});
   expect(out.notes).toEqual([]);
  }
  expect(reviewTaskPlan({drafts:[{...draft,minutes:90}],today,zone,now,tasks:[],past:new Map([[planAdviceTitleKey(draft),{outcome:'too_many',rows:[]}]])}).pastChecked).toBe(0);
 });
});

describe('whole-life capacity from verified calendar, not just sleep',()=>{
 const daytime=new Date(today+'T14:00:00Z');
 const block=(id:string,time:string,minutes:number,kind:ProtectedTime['kind']='class'):ProtectedTime=>({id,title:id,kind,day:today,time,minutes});
 const fixed=(id:string,time:string,minutes:number|null):HomeTaskItem=>({...pending,id,task_id:id,title:id,schedule_time:time,scheduled_at:today+'T'+time+':00Z',duration_min:minutes});
 const exam:ProjectCard={id:'exam',title:'Exam',kind:'exam',dueDate:'2026-12-25',nextStep:'',progress:[],studyPlan:{targetMinutes:60,sessions:[
  {id:'timed',day:today,topic:'Timed study',minutes:90,plannedTime:'18:30',onAgenda:true,complete:false},
  {id:'open',day:today,topic:'Open study',minutes:30,onAgenda:true,complete:false},
  {id:'unlinked',day:today,topic:'Card only',minutes:500,onAgenda:false,complete:false},
  {id:'done',day:today,topic:'Already checked',minutes:50,onAgenda:true,complete:true}
 ]}};
 const protectedTimes=[block('Class','13:00',180),block('Meal','15:30',60,'meal'),block('Sleep','22:00',480,'sleep')];
 const privateReminders=[{starts_at:today+'T20:00:00Z',ends_at:today+'T20:01:00Z'}];
 const tasks=[pending,fixed('Overlapping appointment','16:00',90),fixed('Later','21:00',30),fixed('Already elapsed','11:00',120),{...pending,id:'unknown',duration_min:null}];
 const plan={protectedTimes,cards:[exam],privateReminders};
 it('unions partial ongoing class, meal, fixed task, study, reminder and sleep; counts unscheduled work separately',()=>{
  // 14:00–17:30 union = 210, 18:30–20:00 = 90, private minute 1,
  // 21:00–21:30 = 30, 22:00–midnight = 120. 600 - 451 = 149.
  const output=reviewTaskPlan({drafts:[{...draft,minutes:100}],today,zone,now:daytime,tasks,verifiedPlan:plan});
  expect(output.capacity).toEqual({plannedMinutes:160,availableMinutes:149,reservedMinutes:451,draftMinutes:100,taskMinutes:30,studyMinutes:30,unknownEstimates:1});
  expect(output.notes).toContainEqual({kind:'capacity',...output.capacity});
 });
 it('does not warn when estimates fit, count archived/completed cards or double count reserved overlap',()=>{
  const output=reviewTaskPlan({drafts:[{...draft,minutes:80}],today,zone,now:daytime,tasks,verifiedPlan:{...plan,cards:[exam,{...exam,id:'completed',completed:true}]}});
  expect(output.capacity).toMatchObject({plannedMinutes:140,availableMinutes:149,studyMinutes:30});
  expect(output.notes.some(n=>n.kind==='capacity')).toBe(false);
 });
 it('protects the remaining part of a started appointment, not its original full estimate',()=>{
  const output=reviewTaskPlan({drafts:[{...draft,minutes:40}],today,zone,now:daytime,tasks:[fixed('Ongoing','13:00',90)],verifiedPlan:{protectedTimes:[],cards:[],privateReminders:[]}});
  expect(output.capacity).toMatchObject({plannedMinutes:40,reservedMinutes:30,availableMinutes:570,taskMinutes:0});
 });
 it('refuses unresolved fixed clocks and missing fixed durations, not guessing a clear day',()=>{
  for(const broken of [fixed('Unknown duration','17:00',null),{...fixed('Broken clock','17:00',30),scheduled_at:null}]){
   const output=reviewTaskPlan({drafts:[draft],today,zone,now:daytime,tasks:[broken],verifiedPlan:plan});
   expect(output.capacityChecked).toBe(false);expect(output.notes.some(n=>n.kind==='capacity')).toBe(false);
  }
 });
});

describe('future saved-date capacity is an upper bound, not free time',()=>{
 const next='2026-12-24',far='2027-01-20';
 const newWork={...draft,day:next,minutes:480};
 const another={...draft,title:'Another task',day:next,minutes:120};
 const nextTask={...pending,id:'next',task_id:'next',occurrence_date:next,duration_min:45};
 const crossing={...pending,id:'cross',task_id:'cross',occurrence_date:today,duration_min:120,schedule_time:'23:00',scheduled_at:today+'T23:00:00Z'};
 const fixed={...nextTask,id:'fixed',task_id:'fixed',duration_min:120,schedule_time:'08:00',scheduled_at:next+'T08:00:00Z'};
 const windows:ProtectedTime[]=[
  {id:'overnight',title:'Sleep',kind:'sleep',day:today,time:'22:00',minutes:480},
  {id:'class',title:'Campus',kind:'class',day:next,time:'09:00',minutes:360},
  {id:'work',title:'Tuition',kind:'work',day:next,time:'14:00',minutes:360},
  {id:'rest',title:'Rest',kind:'rest',day:next,time:'20:00',minutes:60}
 ];
 const card:ProjectCard={id:'exam',title:'Exam',kind:'exam',dueDate:'2026-12-25',nextStep:'',progress:[],studyPlan:{targetMinutes:100,sessions:[
  {id:'timed',day:next,topic:'Timed',minutes:60,plannedTime:'21:00',onAgenda:false,complete:false},
  {id:'untimed',day:next,topic:'Open',minutes:30,onAgenda:true,complete:false},
  {id:'not-on-agenda',day:next,topic:'Not booked',minutes:90,onAgenda:false,complete:false}
 ]}};
 const input={drafts:[newWork,another,{...draft,day:far,minutes:30}],today,zone,now,tasks:[pending,nextTask,crossing,fixed],verifiedPlan:{protectedTimes:windows,cards:[card],privateReminders:[{starts_at:next+'T06:30:00Z',ends_at:next+'T06:31:00Z'}]}};
 it('unions saved actual future intervals and compares all selected estimates on exactly that date',()=>{
  const out=reviewTaskPlan({...input,verifiedWeek:true});
  // 00–06 sleep, private minute, 08–22 fixed/class/work/rest/study = 1201 reserved.
  expect(out.futureRequested).toEqual([next,far]);
  expect(out.futureCapacities).toEqual([{day:next,plannedMinutes:675,availableMinutes:239,reservedMinutes:1201,draftMinutes:600,taskMinutes:45,studyMinutes:30,unknownEstimates:0}]);
  expect(out.notes).toContainEqual({kind:'future_capacity',...out.futureCapacities![0]});
  expect(out.capacityChecked).toBe(false);expect(out.weekChecked).toBe(false);
 });
 it('does not claim a future capacity when the week is incomplete or the clock cannot be resolved',()=>{
  for(const out of [reviewTaskPlan(input),reviewTaskPlan({...input,verifiedWeek:true,tasks:[...input.tasks,{...fixed,id:'bad',scheduled_at:null}]}),reviewTaskPlan({...input,verifiedWeek:true,tasks:[...input.tasks,{...fixed,id:'mismatched',scheduled_at:next+'T09:00:00Z'}]})]){
   expect(out.futureRequested).toEqual([next,far]);expect(out.futureCapacities).toEqual([]);
   expect(out.notes.some(n=>n.kind==='future_capacity')).toBe(false);
  }
 });
 it('honors the shorter actual spring-forward profile day; refuses invalid midnight',()=>{
  const day='2027-03-13',target='2027-03-14';
  const out=reviewTaskPlan({drafts:[{...draft,day:target,minutes:1440}],today:day,zone:'America/New_York',now:new Date(day+'T17:00:00Z'),tasks:[],verifiedPlan:{protectedTimes:[],cards:[],privateReminders:[]},verifiedWeek:true});
  expect(out.futureCapacities?.[0]).toMatchObject({day:target,availableMinutes:1380,reservedMinutes:0});
  const skipped=reviewTaskPlan({drafts:[{...draft,day:'2011-12-30',minutes:30}],today:'2011-12-29',zone:'Pacific/Apia',now:new Date('2011-12-29T22:00:00Z'),tasks:[],verifiedPlan:{protectedTimes:[],cards:[],privateReminders:[]},verifiedWeek:true});
  expect(skipped.futureRequested).toEqual(['2011-12-30']);expect(skipped.futureCapacities).toEqual([]);
 });
});

describe('later advice reads one exact saved-one-off page and accounts for crossing dates',()=>{
 it('bounds exact later date read to up to two preceding date labels; refuses partial page',()=>{
  expect(planAdviceLaterRange(today,'2026-12-30')).toEqual({start:'2026-12-30',end:'2026-12-30'});
  expect(planAdviceLaterRange(today,'2026-12-31')).toEqual({start:'2026-12-30',end:'2026-12-31'});
  expect(planAdviceLaterRange(today,'2027-01-07')).toEqual({start:'2027-01-05',end:'2027-01-07'});
  expect(planAdviceLaterRange(today,'2027-12-23')).toEqual({start:'2027-12-21',end:'2027-12-23'});
  expect(planAdviceLaterRange(today,'2027-12-24')).toBeNull();
  expect(planAdviceLaterTasks({rows:[],hasMore:true},{start:'2027-01-05',end:'2027-01-07'})).toBeNull();
 });
 it('combines only the exact later row and private point, not other dates or whole near week',()=>{
  const day='2027-01-07',prior='2027-01-06';
  const tasks=[{...pending,id:'carry',occurrence_date:prior,schedule_time:'23:00',scheduled_at:prior+'T23:00:00Z',duration_min:120},{...pending,id:'one-off',occurrence_date:day,duration_min:120}];
  const out=reviewTaskPlan({drafts:[{...draft,day,minutes:900}],today,zone,now,tasks:[pending],verifiedPlan:{protectedTimes:[{id:'class',title:'Class',kind:'class',day,time:'08:00',minutes:480}],cards:[],privateReminders:[]},
    verifiedLater:[{day,tasks,privateReminders:[{starts_at:day+'T19:00:00Z',ends_at:day+'T19:01:00Z'}]}]});
  expect(out.futureCapacities).toEqual([{day,scope:'saved-one-offs',plannedMinutes:1020,availableMinutes:899,reservedMinutes:541,draftMinutes:900,taskMinutes:120,studyMinutes:0,unknownEstimates:0}]);
  expect(out.notes).toContainEqual({kind:'future_capacity',...out.futureCapacities![0]});
 });
 it('refuses a later source that contains foreign dates, routine rows, or a non-redacted interval',()=>{
  const day='2027-01-07',base={drafts:[{...draft,day,minutes:60}],today,zone,now,tasks:[],verifiedPlan:{protectedTimes:[],cards:[],privateReminders:[]}};
  for(const source of [
   {day,tasks:[{...pending,occurrence_date:'2027-01-04'}],privateReminders:[]},
   {day,tasks:[{...pending,kind:'routine' as const,occurrence_date:day}],privateReminders:[]},
   {day,tasks:[],privateReminders:[{starts_at:'2027-01-08T09:00:00Z',ends_at:'2027-01-08T09:01:00Z'}]},
   {day,tasks:[],privateReminders:[{starts_at:day+'T09:00:00Z',ends_at:day+'T10:00:00Z'}]}
  ])expect(reviewTaskPlan({...base,verifiedLater:[source]}).futureCapacities).toEqual([]);
 });
 it('preserves a prior two-date timed task crossing a shortened DST day',()=>{
  const base='2027-03-13',target='2027-03-15';
  const out=reviewTaskPlan({drafts:[{...draft,day:target,minutes:120}],today:base,zone:'America/New_York',now:new Date(base+'T17:00:00Z'),
   tasks:[{...pending,occurrence_date:base,schedule_time:'23:30',scheduled_at:'2027-03-14T04:30:00Z',duration_min:1440}],verifiedPlan:{protectedTimes:[],cards:[],privateReminders:[]},verifiedWeek:true});
  expect(out.futureCapacities?.[0]).toMatchObject({day:target,availableMinutes:1410,reservedMinutes:30});
  const missing=reviewTaskPlan({drafts:[{...draft,day:target,minutes:120}],today:'2027-03-14',zone:'America/New_York',now:new Date('2027-03-14T15:00Z'),tasks:[],verifiedPlan:{protectedTimes:[],cards:[],privateReminders:[]},verifiedWeek:true});
  expect(missing.futureCapacities).toEqual([]);
 });
});
