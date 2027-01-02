import {describe,it,expect} from 'vitest';
import {RulesEngine,XSessionController,LATE_COMPLETION_RULE,LATE_PATTERN_RULE,lateCompletionClock,parseLateCompletionSnapshot,lateCompletionTargetRelevant,makePassiveNagClaim,parsePassiveNagClaimReceipt,nagTargetStillRelevant} from '../src';
import type {EngineContext,TaskContext,UserState} from '../src';
const owner='00000000-0000-4000-8000-000000000091',id='00000000-0000-4000-8000-000000000092',taskId='00000000-0000-4000-8000-000000000093',occ='00000000-0000-4000-8000-000000000094',event='00000000-0000-4000-8000-000000000095',day='2026-12-25',zone='Asia/Karachi';
const at=Date.parse(day+'T23:15:21+05:00'),now=new Date(at+1000);
const raw={owner_id:owner,profile_day:day,profile_timezone:zone,target:{kind:'late_completion',task_id:taskId,occurrence_id:occ,event_id:event,at_ms:at,clock:'23:15',pattern:false}};
const t=parseLateCompletionSnapshot(raw,owner,day,zone)!;
const task:TaskContext={id:taskId,occurrence_id:occ,occurrence_date:day,title:'My work',status:'done',completed_at:new Date(at).toISOString()};
const ctx:EngineContext={current_screen:'home',tasks:[task],task_snapshot_authoritative:true,late_completion_target:t,rhythm_protected_ready:true};
const state:UserState={trust:30,level:3,nags_enabled:true,timezone:zone};
describe('D6 exact late task mark',()=>{
 it('uses only exact profile clock and target identity, rejects stale and malformed source',()=>{
  expect(t.clock).toBe('23:15');
  expect(lateCompletionClock(new Date(day+'T22:59:59+05:00'),zone)).toBeNull();
  expect(lateCompletionClock(new Date(day+'T03:59:00+05:00'),zone)).toBe('03:59');
  expect(lateCompletionClock(new Date(day+'T04:00:00+05:00'),zone)).toBeNull();
  for(const bad of [{...raw,owner_id:id},{...raw,profile_day:'2026-12-24'},{...raw,profile_timezone:'UTC'},{...raw,target:{...raw.target,clock:'23:16'}},{...raw,target:{...raw.target,event_id:'fake'}},{...raw,target:{...raw.target,pattern:'true'}},{...raw,target:{...raw.target,task_title:'private'}}])expect(parseLateCompletionSnapshot(bad,owner,day,zone)).toBeNull();
 });
 it('is relevant for the actual saved completion, not a stale or uncertain row',()=>{
  expect(lateCompletionTargetRelevant(t,[task],now,zone)).toBe(true);
  for(const bad of [{...task,status:'pending' as const},{...task,completed_at:null},{...task,completed_at:new Date(at+1).toISOString()}])expect(lateCompletionTargetRelevant(t,[bad],now,zone)).toBe(false);
  expect(lateCompletionTargetRelevant(t,[task],new Date(at+120000),zone)).toBe(false);
  expect(lateCompletionTargetRelevant(t,[task],now,'UTC')).toBe(false);
  for(const row of [{id:id,title:'Unknown clock',status:'pending' as const,occurrence_date:day,scheduled_time:'23:00'},{id:id,title:'In progress',status:'pending' as const,occurrence_date:day,scheduled_at:new Date(at-60000).toISOString(),duration_min:20}])expect(lateCompletionTargetRelevant(t,[task,row],now,zone)).toBe(false);
 });
 it('fires one real factual line, no rest/background/quiet or unknown evidence',()=>{
  const engine=new RulesEngine({randomFn:()=>0});const evaluate=(s=state,c=ctx)=>engine.evaluate({events:[],state:s,now,context:c});
  const nag=evaluate()!;expect(nag.rule_id).toBe(LATE_COMPLETION_RULE);expect(nag.delivery).toBe('bubble');expect(nag.beats).toHaveLength(1);expect(nag.beats[0].text).toContain('23:15');
  for(const s of [{...state,nags_enabled:false},{...state,quiet_hours:{start:'22:00',end:'07:00'}}])expect(evaluate(s)).toBeNull();
  for(const c of [{...ctx,rhythm_protected_ready:false},{...ctx,task_snapshot_authoritative:false},{...ctx,late_completion_target:undefined},{...ctx,current_screen:'room'},{...ctx,rule_history:[{rule_id:LATE_PATTERN_RULE,fired_at:now,reminder_key:'late-completion/'+day}]}])expect(evaluate(state,c)).toBeNull();
  const pattern=evaluate(state,{...ctx,late_completion_target:{...t,pattern:true}})!;expect(pattern.rule_id).toBe(LATE_PATTERN_RULE);expect(pattern.beats[0].text).toContain('23:15');
  expect(evaluate(state,{...ctx,late_completion_target:{...t,pattern:true},rule_history:[{rule_id:LATE_PATTERN_RULE,fired_at:new Date(at-86400000)}]})).toBeNull();
 });
 it('periodic controller reserves exact event identity and refuses undo/change before delivery',()=>{
  const x=new XSessionController({randomFn:()=>0});const input={now,screen:'home',state,tasks:[task],authoritativeTasks:true,rhythmProtectedReady:true,lateCompletionTarget:t};
  const nag=x.evaluateDueTasks(input)!;expect(nag.rule_id).toBe(LATE_COMPLETION_RULE);
  const r=makePassiveNagClaim(nag,owner,id,now,zone)!;expect(r.target).toEqual(raw.target);expect(r.reminder_key).toBe('late-completion/'+day);
  expect(parsePassiveNagClaimReceipt({...r,outcome:'claimed'},r)).toBe('claimed');
  expect(parsePassiveNagClaimReceipt({...r,target:{...r.target,event_id:id},outcome:'claimed'},r)).toBeNull();
  expect(nagTargetStillRelevant(nag,[task],[],now,zone)).toBe(true);
  expect(nagTargetStillRelevant(nag,[{...task,status:'pending'}],[],now,zone)).toBe(false);
  expect(makePassiveNagClaim({...nag,rule_id:LATE_PATTERN_RULE},owner,id,now,zone)).toBeNull();
 });
});
