import {describe,it,expect} from 'vitest';
import {RulesEngine,XSessionController,PLAN_CHECKIN_RULE,RHYTHM_RULE,parsePlanCheckInSnapshot,planCheckInTargetRelevant,makePassiveNagClaim,parsePassiveNagClaimReceipt,nagTargetStillRelevant} from '../src';
import type {TaskContext,UserState,EngineContext} from '../src';
const owner='00000000-0000-4000-8000-000000000092',id='00000000-0000-4000-8000-000000000093',day='2026-12-25',zone='Asia/Karachi';
const at=Date.parse(day+'T16:00:00+05:00'),now=new Date(at+60000),target={day,zone,clock:'16:00',at};
const raw={owner_id:owner,profile_day:day,profile_timezone:zone,target:null,plan_target:{kind:'plan',clock:'16:00',at_ms:at}};
const state:UserState={trust:35,level:3,streak_current:3,nags_enabled:true,timezone:zone};
const ctx:EngineContext={current_screen:'home',tasks:[],task_snapshot_authoritative:true,plan_target:target,rhythm_protected_ready:true};
const task:TaskContext={id:'t',title:'Private notes',occurrence_date:day,status:'pending'};
describe('C5 factual one-off planner check-in',()=>{
 it('only accepts exact owner, day, zone, 16:00 wall instant and target shape',()=>{
  expect(parsePlanCheckInSnapshot(raw,owner,day,zone)).toEqual(target);
  for(const bad of [{...raw,owner_id:id},{...raw,profile_day:'2026-12-24'},{...raw,profile_timezone:'UTC'},{...raw,plan_target:null},{...raw,plan_target:{...raw.plan_target,clock:'15:00'}},{...raw,plan_target:{...raw.plan_target,at_ms:at+1}},{...raw,plan_target:{...raw.plan_target,title:'secret'}}])
   expect(parsePlanCheckInSnapshot(bad,owner,day,zone)).toBeNull();
 });
 it('accepts genuinely empty list, suppresses completed or active/ambiguous timed tasks and user-selected reviews',()=>{
  expect(planCheckInTargetRelevant(target,[],now,zone)).toBe(true);
  expect(planCheckInTargetRelevant(target,[task],now,zone)).toBe(true);
  for(const t of [{...task,status:'done' as const},{...task,scheduled_time:'16:00'},{...task,scheduled_at:new Date(at).toISOString(),duration_min:20}])
   expect(planCheckInTargetRelevant(target,[t],now,zone)).toBe(false);
  expect(planCheckInTargetRelevant(target,[],new Date(at+3600000),zone)).toBe(false);
  expect(planCheckInTargetRelevant(target,[],now,zone,'08:00')).toBe(false);
  expect(planCheckInTargetRelevant(target,[],now,zone,null,'16:30')).toBe(false);
 });
 it('only fires for exact authoritative aggregate, relevant foreground, quiet/private protected and no actual changes',()=>{
  const engine=new RulesEngine({randomFn:()=>0});
  const evaluate=(s:UserState=state,c:EngineContext=ctx,events:any[]=[])=>engine.evaluate({events,state:s,now,context:c});
  const nag=evaluate()!;expect(nag.rule_id).toBe(PLAN_CHECKIN_RULE);expect(nag.beats).toHaveLength(1);expect(nag.delivery).toBe('bubble');
  for(const s of [{...state,streak_current:2},{...state,nags_enabled:false},{...state,quiet_hours:{start:'15:00',end:'17:00'}}])expect(evaluate(s)).toBeNull();
  for(const c of [{...ctx,plan_target:undefined},{...ctx,task_snapshot_authoritative:false},{...ctx,rhythm_protected_ready:false},{...ctx,current_screen:'room'}])expect(evaluate(state,c)).toBeNull();
  for(const type of ['task_created','task_completed','task_uncompleted','task_deleted','task_edited','task_rescheduled','task_move_confirmed'])
   expect(evaluate(state,ctx,[{type,occurred_at:now}])).toBeNull();
  for(const rule_id of [RHYTHM_RULE,PLAN_CHECKIN_RULE,'B6_morning_review'])
   expect(evaluate(state,{...ctx,rule_history:[{rule_id,fired_at:now}]})).toBeNull();
  expect(evaluate({...state,streak_current:5},{...ctx,tasks:[task],rhythm_target:target})?.rule_id).toBe(RHYTHM_RULE);
 });
 it('uses periodic controller and exact owner/date claim, no task data, one shown cue',()=>{
  const x=new XSessionController({randomFn:()=>0});
  const input={now,screen:'home',state,tasks:[],authoritativeTasks:true,planTarget:target,rhythmProtectedReady:true};
  const nag=x.evaluateDueTasks(input)!;expect(nag.rule_id).toBe(PLAN_CHECKIN_RULE);
  const r=makePassiveNagClaim(nag,owner,id,now,zone)!;
  expect(r.reminder_key).toBe('plan-checkin/'+day);expect(r.target).toEqual(raw.plan_target);
  expect(parsePassiveNagClaimReceipt({...r,outcome:'claimed'},r)).toBe('claimed');
  expect(parsePassiveNagClaimReceipt({...r,owner_id:id,outcome:'claimed'},r)).toBeNull();
  expect(nagTargetStillRelevant(nag,[],[],now,zone)).toBe(true);
  expect(nagTargetStillRelevant(nag,[{...task,status:'done'}],[],now,zone)).toBe(false);
  expect(x.evaluateDueTasks(input)).toBeNull();
 });
});
