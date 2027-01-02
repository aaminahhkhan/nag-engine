import {describe,it,expect} from 'vitest';
import {RulesEngine,XSessionController,RHYTHM_RULE,parseRhythmCheckInSnapshot,rhythmTargetStillRelevant,rhythmProtectionAllows,makePassiveNagClaim,parsePassiveNagClaimReceipt,nagTargetStillRelevant,requiresPassiveNagClaim} from '../src';
import type {TaskContext,ProtectedTime,UserState} from '../src';
const owner='00000000-0000-4000-8000-000000000091',id='00000000-0000-4000-8000-000000000092',day='2026-12-25',zone='Asia/Karachi';
const due=Date.parse(day+'T12:00:00+05:00'),now=new Date(due+60000),target={day,zone,clock:'12:00',at:due};
const raw={owner_id:owner,profile_day:day,profile_timezone:zone,target:{kind:'rhythm',clock:'12:00',at_ms:due}};
const tasks:TaskContext[]=[{id:'t',occurrence_date:day,status:'pending',title:'Prepare notes'}];
const state:UserState={trust:35,level:3,streak_current:5,nags_enabled:true,timezone:zone};
const context={current_screen:'home',tasks,task_snapshot_authoritative:true,rhythm_target:target,rhythm_protected_ready:true};
describe('H1 verified gentle rhythm check-in',()=>{
 it('decodes only exact profile owner, date, wall instant and bounded daytime target',()=>{
  expect(parseRhythmCheckInSnapshot(raw,owner,day,zone)).toEqual(target);
  for(const bad of [{...raw,owner_id:id},{...raw,profile_day:'2026-12-24'},{...raw,profile_timezone:'UTC'},{...raw,target:null},{...raw,target:{...raw.target,at_ms:due+1}},{...raw,target:{...raw.target,secret:'text'}},{...raw,target:{...raw.target,clock:'25:00'}}])expect(parseRhythmCheckInSnapshot(bad,owner,day,zone)).toBeNull();
  expect(parseRhythmCheckInSnapshot({...raw,profile_timezone:'bad/zone'},owner,day,'bad/zone')).toBeNull();
 });
 it('honors one-hour exact date window and actual pending, no done or active/unknown clock',()=>{
  expect(rhythmTargetStillRelevant(target,tasks,now,zone)).toBe(true);
  for(const t of [new Date(due-1),new Date(due+3600000),new Date(due+86400000)])expect(rhythmTargetStillRelevant(target,tasks,t,zone)).toBe(false);
  expect(rhythmTargetStillRelevant(target,tasks,now,'UTC')).toBe(false);
  expect(rhythmTargetStillRelevant(target,tasks,now,zone,'08:00')).toBe(false);
  expect(rhythmTargetStillRelevant(target,[],now,zone)).toBe(false);
  expect(rhythmTargetStillRelevant(target,[...tasks,{...tasks[0],id:'done',status:'done'}],now,zone)).toBe(false);
  expect(rhythmTargetStillRelevant(target,[{...tasks[0],scheduled_time:'12:00'}],now,zone)).toBe(false);
  expect(rhythmTargetStillRelevant(target,[{...tasks[0],scheduled_at:new Date(due).toISOString(),duration_min:30}],now,zone)).toBe(false);
 });
 it('fails quiet on active protected rest or incomplete/ambiguous plan',()=>{
  const rest:ProtectedTime={id:'rest',kind:'rest',title:'Break',day,time:'11:50',minutes:25};
  expect(rhythmProtectionAllows([],true,now,zone)).toBe(true);
  expect(rhythmProtectionAllows([],false,now,zone)).toBe(false);
  expect(rhythmProtectionAllows([rest],true,now,zone)).toBe(false);
  expect(rhythmProtectionAllows([rest],true,new Date(due+16*60000),zone)).toBe(true);
  const ambiguous={...rest,day:'2026-03-08',time:'02:30'};expect(rhythmProtectionAllows([ambiguous],true,new Date('2026-03-08T17:00:00Z'),'America/New_York')).toBe(false);
 });
 it('one low-priority care cue only for known 5+ streak and foreground rule screens, never when off/quiet/active',()=>{
  const engine=new RulesEngine({randomFn:()=>0});
  const evalAt=(s:UserState=state,c:typeof context|any=context,events:any[]=[])=>engine.evaluate({events,state:s,now,context:c});
  const nag=evalAt()!;
  expect(nag.rule_id).toBe(RHYTHM_RULE);expect(nag.delivery).toBe('bubble');expect(nag.beats).toHaveLength(1);expect(nag.beats[0].text).toMatch(/rest|slower|breath/i);
  for(const s of [{...state,nags_enabled:false},{...state,streak_current:4},{...state,quiet_hours:{start:'11:00',end:'13:00'}},{...state,morning_review_time:'08:00'}])expect(evalAt(s)).toBeNull();
  for(const c of [{...context,current_screen:'help'},{...context,current_screen:'room'},{...context,rhythm_protected_ready:false},{...context,task_snapshot_authoritative:false},{...context,rhythm_target:undefined}])expect(evalAt(state,c)).toBeNull();
  expect(evalAt(state,context,[{type:'task_created',occurred_at:now}])).toBeNull();
  expect(evalAt(state,{...context,rule_history:[{rule_id:RHYTHM_RULE,fired_at:now,reminder_key:'rhythm-checkin/'+day}]})).toBeNull();
  expect(evalAt(state,{...context,rule_history:[{rule_id:'B6_morning_review',fired_at:now}]})).toBeNull();
  const urgent={...tasks[0],id:'due',occurrence_id:'due-occ',title:'Due now',scheduled_at:new Date(now).toISOString(),scheduled_time:'12:01',duration_min:20};
  expect(evalAt(state,{...context,tasks:[...tasks,urgent]})?.rule_id).toBe('B1_task_due_at_time');
 });
 it('uses the actual periodic controller and exact server claim, never includes task titles',()=>{
  const controller=new XSessionController({randomFn:()=>0});
  const nag=controller.evaluateDueTasks({now,screen:'home',state,tasks,authoritativeTasks:true,rhythmTarget:target,rhythmProtectedReady:true})!;
  expect(nag.rule_id).toBe(RHYTHM_RULE);expect(requiresPassiveNagClaim(nag.rule_id)).toBe(true);
  const r=makePassiveNagClaim(nag,owner,id,now,zone)!;
  expect(r.target).toEqual(raw.target);expect(JSON.stringify(r)).not.toContain('Prepare notes');
  expect(parsePassiveNagClaimReceipt({...r,outcome:'claimed'},r)).toBe('claimed');
  expect(parsePassiveNagClaimReceipt({...r,owner_id:id,outcome:'claimed'},r)).toBeNull();
  expect(makePassiveNagClaim({...nag,rhythm_target:{...target,at:due+1}},owner,id,now,zone)).toBeNull();
  expect(nagTargetStillRelevant(nag,tasks,[],now,zone)).toBe(true);
  expect(nagTargetStillRelevant(nag,[{...tasks[0],status:'done'}],[],now,zone)).toBe(false);
  expect(controller.evaluateDueTasks({now,screen:'home',state,tasks,authoritativeTasks:true,rhythmTarget:target,rhythmProtectedReady:true})).toBeNull();
 });
});
