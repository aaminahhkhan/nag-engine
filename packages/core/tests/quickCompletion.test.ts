import {describe,it,expect} from 'vitest';
import {RulesEngine,XSessionController,INSTANT_MARK_RULE,EARLY_MARK_RULE,parseTimedCompletionSnapshot,timedCompletionRelevant,makePassiveNagClaim,parsePassiveNagClaimReceipt,nagTargetStillRelevant,planCompletionCueRead} from '../src';
import type {EngineContext,TaskContext,UserState} from '../src';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(911),day='2026-12-25',zone='Asia/Karachi';
const at=Date.parse(day+'T10:05:21+05:00'),now=new Date(at+1000),created=at-5000,prior=at-30000,priorCreated=prior-5000;
const raw={owner_id:owner,profile_day:day,profile_timezone:zone,target:{kind:'instant_completion',task_id:id(1),occurrence_id:id(2),event_id:id(3),at_ms:at,created_ms:created,mode:'instant',prior_task_id:id(4),prior_occurrence_id:id(5),prior_event_id:id(6),prior_at_ms:prior,prior_created_ms:priorCreated}};
const t=parseTimedCompletionSnapshot(raw,owner,day,zone)!;
const tasks:TaskContext[]=[{id:id(1),occurrence_id:id(2),occurrence_date:day,title:'Notes',status:'done',completed_at:new Date(at).toISOString(),quick_mark_created_at:new Date(created).toISOString()},{id:id(4),occurrence_id:id(5),occurrence_date:day,title:'Reading',status:'done',completed_at:new Date(prior).toISOString(),quick_mark_created_at:new Date(priorCreated).toISOString()}];
const ctx:EngineContext={current_screen:'home',tasks,task_snapshot_authoritative:true,timed_completion_target:t,rhythm_protected_ready:true};
const state:UserState={trust:30,level:3,nags_enabled:true,timezone:zone};
describe('D5 factual two quick checkmarks',()=>{
 it('needs two distinct same-day real creation/mark identities, distinct creation instants and valid exact payload',()=>{
  expect(t.mode).toBe('instant');
  for(const patch of [{prior_task_id:id(1)},{prior_occurrence_id:id(2)},{prior_event_id:id(3)},{created_ms:at-10001},{prior_created_ms:prior-10001},{prior_at_ms:at-300001,prior_created_ms:at-301000},{prior_at_ms:at,prior_created_ms:created},{created_ms:at+1},{kind:'timed_completion'},{title:'fake'}])expect(parseTimedCompletionSnapshot({...raw,target:{...raw.target,...patch}},owner,day,zone)).toBeNull();
  expect(parseTimedCompletionSnapshot({...raw,owner_id:id(9)},owner,day,zone)).toBeNull();
 });
 it('requires both still-done exact marks after claim; pending/undo or clock changes block',()=>{
  expect(timedCompletionRelevant(t,tasks,now,zone)).toBe(true);
  for(const rows of [[tasks[0]],[tasks[0],{...tasks[1],status:'pending' as const}],[{...tasks[0],quick_mark_created_at:null},tasks[1]],[{...tasks[0],scheduled_time:'12:00'},tasks[1]],[tasks[0],{...tasks[1],completed_at:new Date(prior+1).toISOString()}]])expect(timedCompletionRelevant(t,rows,now,zone)).toBe(false);
  expect(timedCompletionRelevant(t,tasks,new Date(at+120000),zone)).toBe(false);
 });
 it('insists on protected/owner calendar and one shared factual timed claim, exact receipt, no duplicate',()=>{
  const engine=new RulesEngine({randomFn:()=>0});const evaluate=(s=state,c=ctx)=>engine.evaluate({events:[],state:s,now,context:c});
  const nag=evaluate()!;expect(nag.rule_id).toBe(INSTANT_MARK_RULE);expect(nag.beats).toHaveLength(1);expect(nag.delivery).toBe('bubble');
  expect(nag.beats[0].text).toMatch(/quick|checked|earlier/);expect(nag.beats[0].text).not.toMatch(/fake|cheat|lying|penalty/i);
  for(const c of [{...ctx,rhythm_protected_ready:false},{...ctx,current_screen:'room'},{...ctx,task_snapshot_authoritative:false},{...ctx,rule_history:[{rule_id:EARLY_MARK_RULE,fired_at:now,reminder_key:'timed-completion/'+day}]}])expect(evaluate(state,c)).toBeNull();
  expect(evaluate({...state,nags_enabled:false})).toBeNull();expect(evaluate({...state,quiet_hours:{start:'09:00',end:'12:00'}})).toBeNull();
  const x=new XSessionController({randomFn:()=>0});const n=x.evaluateDueTasks({now,screen:'agenda',state,tasks,authoritativeTasks:true,rhythmProtectedReady:true,timedCompletionTarget:t})!;
  const r=makePassiveNagClaim(n,owner,id(10),now,zone)!;expect(r.target).toEqual(raw.target);expect(parsePassiveNagClaimReceipt({...r,outcome:'claimed'},r)).toBe('claimed');
  expect(parsePassiveNagClaimReceipt({...r,target:{...r.target,prior_event_id:id(99)},outcome:'claimed'},r)).toBeNull();
  expect(nagTargetStillRelevant(n,[tasks[0]],[],now,zone)).toBe(false);
 });
 it('reads only plausible exact recent unscheduled mark, with the same deferred device skew safety',()=>{
  const row={id:id(2),occurrence_date:day,status:'done' as const,completed_at:new Date(at).toISOString(),scheduled_at:null,quick_mark_created_at:new Date(created).toISOString()};
  expect(planCompletionCueRead([row],new Date(at-1000),day,zone,'timed')?.delayMs).toBe(1150);
  expect(planCompletionCueRead([{...row,quick_mark_created_at:null}],now,day,zone,'timed')).toBeNull();
  expect(planCompletionCueRead([{...row,quick_mark_created_at:new Date(at-10001).toISOString()}],now,day,zone,'timed')).toBeNull();
 });
});
