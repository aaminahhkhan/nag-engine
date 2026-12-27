import {describe,expect,it} from 'vitest';
import {planAdviceDrafts,planAdviceTitleKey,reviewTaskPlan,type PlanAdviceDraft} from '../src/planner/taskPlanAdvice';
import {progressHistoryDays,type ProgressHistory} from '../src/planner/progressHistory';
import type {SavedTaskResult,SavedTaskRow} from '../src/planner/chatSavedTaskLookup';
import type {ProtectedTime} from '../src/planner/protectedTime';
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
  const output=reviewTaskPlan({drafts:[draft],today,zone,now,tasks:[pending],verifiedSleep:sleep,progress,past:new Map([[planAdviceTitleKey(draft),result([previous])]])});
  expect(output.notes).toEqual([
   {kind:'long',title:draft.title,minutes:540},
   {kind:'capacity',plannedMinutes:570,availableMinutes:120,sleepMinutes:120},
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
  expect(reviewTaskPlan({drafts:[{...draft,day:'2026-12-24',minutes:500}],today,zone,now,tasks:[],progress,verifiedSleep:sleep}).notes.map(n=>n.kind)).toEqual(['long']);
  expect(reviewTaskPlan({drafts:[draft],today,zone,now:new Date('2026-12-24T00:00Z'),tasks:[],progress}).notes).toEqual([]);
 });
 it('uses the profile zone and refuses ambiguous sleep clocks rather than guessing a DST day',()=>{
  const day='2026-11-01',zone='America/New_York',now=new Date('2026-11-01T04:00:00Z');
  const proposed={...draft,day,minutes:1440};
  const ambiguous:ProtectedTime={id:'dst',kind:'sleep',title:'Sleep',day,time:'01:30',minutes:480};
  const checked=reviewTaskPlan({drafts:[proposed],today:day,zone,now,tasks:[],verifiedSleep:[ambiguous]});
  expect(checked.capacityChecked).toBe(false);
  expect(checked.notes.map(n=>n.kind)).toEqual(['long']);
  const late=new Date('2026-11-02T03:00:00Z'); // 22:00 in the actual profile zone
  const actual=reviewTaskPlan({drafts:[{...proposed,minutes:180}],today:day,zone,now:late,tasks:[],verifiedSleep:[]});
  expect(actual.notes).toEqual([{kind:'capacity',plannedMinutes:180,availableMinutes:120,sleepMinutes:0}]);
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
    tasks:[{...pending,duration_min:500,schedule_time:'18:00',scheduled_at:today+'T18:00:00Z'}],verifiedSleep:sleep,
    past:new Map([[planAdviceTitleKey(draft),result([{...previous,day:'2026-12-21'},latest])]])});
   expect(out.notes).toEqual([]);
  }
  expect(reviewTaskPlan({drafts:[{...draft,minutes:90}],today,zone,now,tasks:[],past:new Map([[planAdviceTitleKey(draft),{outcome:'too_many',rows:[]}]])}).pastChecked).toBe(0);
 });
});
