import {describe,it,expect} from 'vitest';
import {RulesEngine,XSessionController,EARLY_MARK_RULE,ON_TIME_MARK_RULE,parseTimedCompletionSnapshot,timedCompletionRelevant,makePassiveNagClaim,parsePassiveNagClaimReceipt,nagTargetStillRelevant,rareOnTimeMark,daytimeMark} from '../src';
import type {EngineContext,TaskContext,UserState} from '../src';
const owner='00000000-0000-4000-8000-000000000091',id='00000000-0000-4000-8000-000000000092',taskId='00000000-0000-4000-8000-000000000093',occ='00000000-0000-4000-8000-000000000094',event='00000000-0000-4000-8000-000000000095',day='2026-12-25',zone='Asia/Karachi';
const at=Date.parse(day+'T10:05:21+05:00'),now=new Date(at+1000),start=Date.parse(day+'T11:00:00+05:00');
const raw={owner_id:owner,profile_day:day,profile_timezone:zone,target:{kind:'timed_completion',task_id:taskId,occurrence_id:occ,event_id:event,at_ms:at,start_ms:start,duration:30,mode:'early'}};
const t=parseTimedCompletionSnapshot(raw,owner,day,zone)!;
const task:TaskContext={id:taskId,occurrence_id:occ,occurrence_date:day,title:'My work',status:'done',completed_at:new Date(at).toISOString(),scheduled_at:new Date(start).toISOString(),duration_min:30};
const ctx:EngineContext={current_screen:'home',tasks:[task],task_snapshot_authoritative:true,timed_completion_target:t,rhythm_protected_ready:true};
const state:UserState={trust:30,level:3,nags_enabled:true,timezone:zone};
describe('B4/B6 exact timed task mark',()=>{
 it('requires exact profile date, ≥30 min early and verified schedule',()=>{
  expect(t.mode).toBe('early');expect(daytimeMark(new Date(day+'T23:00:00+05:00'),zone)).toBe(false);
  expect(daytimeMark(new Date(day+'T04:00:00+05:00'),zone)).toBe(true);
  for(const bad of [{...raw,owner_id:id},{...raw,profile_day:'2026-12-24'},{...raw,profile_timezone:'UTC'},{...raw,target:{...raw.target,start_ms:at+29*60000}},{...raw,target:{...raw.target,event_id:'fake'}},{...raw,target:{...raw.target,duration:0}},{...raw,target:{...raw.target,task_title:'private'}}])expect(parseTimedCompletionSnapshot(bad,owner,day,zone)).toBeNull();
 });
 it('refuses undo, changed schedule/duration, stale day and underway tasks',()=>{
  expect(timedCompletionRelevant(t,[task],now,zone)).toBe(true);
  for(const bad of [{...task,status:'pending' as const},{...task,completed_at:null},{...task,scheduled_at:null},{...task,duration_min:31}])expect(timedCompletionRelevant(t,[bad],now,zone)).toBe(false);
  expect(timedCompletionRelevant(t,[task],new Date(at+120000),zone)).toBe(false);
  expect(timedCompletionRelevant(t,[task],now,'UTC')).toBe(false);
  for(const row of [{id:id,title:'Unknown clock',status:'pending' as const,occurrence_date:day,scheduled_time:'10:00'},{id:id,title:'In progress',status:'pending' as const,occurrence_date:day,scheduled_at:new Date(at-60000).toISOString(),duration_min:20}])expect(timedCompletionRelevant(t,[task,row],now,zone)).toBe(false);
 });
 it('fires one factual optional early acknowledgment and suppresses quiet/rest/unknown/duplicates',()=>{
  const engine=new RulesEngine({randomFn:()=>0});const evaluate=(s=state,c=ctx)=>engine.evaluate({events:[],state:s,now,context:c});
  const nag=evaluate()!;expect(nag.rule_id).toBe(EARLY_MARK_RULE);expect(nag.delivery).toBe('bubble');expect(nag.beats).toHaveLength(1);expect(nag.beats[0].text).toMatch(/early|ahead/i);
  for(const s of [{...state,nags_enabled:false},{...state,quiet_hours:{start:'09:00',end:'12:00'}}])expect(evaluate(s)).toBeNull();
  for(const c of [{...ctx,rhythm_protected_ready:false},{...ctx,task_snapshot_authoritative:false},{...ctx,timed_completion_target:undefined},{...ctx,current_screen:'room'},{...ctx,rule_history:[{rule_id:ON_TIME_MARK_RULE,fired_at:now,reminder_key:'timed-completion/'+day}]}])expect(evaluate(state,c)).toBeNull();
 });
 it('on-time is normally silent; only rare stable occurrence and trust 75',()=>{
  const startsAt=at-5*60000;const onRaw={...raw,target:{...raw.target,start_ms:startsAt,mode:'on_time'}};
  const on=parseTimedCompletionSnapshot(onRaw,owner,day,zone)!;expect(on).toBeTruthy();expect(rareOnTimeMark('f'+occ.slice(1))).toBe(false);
  expect(parseTimedCompletionSnapshot({...onRaw,target:{...onRaw.target,occurrence_id:'f'+occ.slice(1)}},owner,day,zone)).toBeNull();
  const engine=new RulesEngine({randomFn:()=>0}),c={...ctx,tasks:[{...task,scheduled_at:new Date(startsAt).toISOString()}],timed_completion_target:on};
  expect(engine.evaluate({events:[],state:{...state,trust:74},now,context:c})).toBeNull();
  expect(engine.evaluate({events:[],state:{...state,trust:75},now,context:c})?.rule_id).toBe(ON_TIME_MARK_RULE);
  expect(parseTimedCompletionSnapshot({...onRaw,target:{...onRaw.target,at_ms:startsAt+30*60000}},owner,day,zone)).toBeNull();
 });
 it('reserves exact receipt, refuses mismatched mode, old mark or foreign result',()=>{
  const x=new XSessionController({randomFn:()=>0});const nag=x.evaluateDueTasks({now,screen:'home',state,tasks:[task],authoritativeTasks:true,rhythmProtectedReady:true,timedCompletionTarget:t})!;
  const r=makePassiveNagClaim(nag,owner,id,now,zone)!;expect(r.target).toEqual(raw.target);expect(r.reminder_key).toBe('timed-completion/'+day);
  expect(parsePassiveNagClaimReceipt({...r,outcome:'claimed'},r)).toBe('claimed');expect(parsePassiveNagClaimReceipt({...r,target:{...r.target,event_id:id},outcome:'claimed'},r)).toBeNull();
  expect(nagTargetStillRelevant(nag,[task],[],now,zone)).toBe(true);expect(nagTargetStillRelevant(nag,[{...task,status:'pending'}],[],now,zone)).toBe(false);
  expect(makePassiveNagClaim({...nag,rule_id:ON_TIME_MARK_RULE},owner,id,now,zone)).toBeNull();
 });
});
