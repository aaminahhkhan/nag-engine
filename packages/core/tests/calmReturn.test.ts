import {describe,expect,it} from 'vitest';
import {CALM_RETURN_RULE,calmReturnDetector,calmReturnRelevant,parseCalmReturnSnapshot,planCompletionCueRead,makePassiveNagClaim,parsePassiveNagClaimReceipt,nagTargetStillRelevant,RulesEngine,DEFAULT_RULES_CONFIG,type TaskContext,type UserState} from '../src/index';
const uid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const zone='Asia/Karachi',day='2026-12-26',ended=Date.parse(day+'T10:00:00+05:00'),priorAt=ended+60_000,at=ended+240_000,now=new Date(at+1000),owner=uid(1);
const raw={owner_id:owner,profile_day:day,profile_timezone:zone,return_target:{kind:'calm_return',shutdown_id:uid(2),ended_ms:ended,task_id:uid(3),occurrence_id:uid(4),event_id:uid(5),at_ms:at,prior_task_id:uid(6),prior_occurrence_id:uid(7),prior_event_id:uid(8),prior_at_ms:priorAt}};
const target=parseCalmReturnSnapshot(raw,owner,day,zone)!;
const rows:TaskContext[]=[{id:uid(3),occurrence_id:uid(4),occurrence_date:day,title:'One',status:'done',completed_at:new Date(at).toISOString()},{id:uid(6),occurrence_id:uid(7),occurrence_date:day,title:'Two',status:'done',completed_at:new Date(priorAt).toISOString()}];
const state:UserState={trust:20,level:1,gender:'unset',intensity:2,timezone:zone,nags_enabled:true,cooldown_until:new Date(ended).toISOString()};
const context={current_screen:'agenda',task_snapshot_authoritative:true,rhythm_protected_ready:true,calm_return_target:target,tasks:rows};
describe('F4 exact factual return after a break',()=>{
 it('requires a real exact pair after the same break, separated by two minutes',()=>{
  expect(target).toBeTruthy();expect(calmReturnRelevant(target,rows,now,zone)).toBe(true);
  for(const bad of [{...raw.return_target,prior_at_ms:at-119999},{...raw.return_target,prior_at_ms:ended-1},{...raw.return_target,at_ms:ended+600000},{...raw.return_target,prior_task_id:uid(3)},{...raw.return_target,extra:'x'}])expect(parseCalmReturnSnapshot({...raw,return_target:bad},owner,day,zone)).toBeNull();
  expect(parseCalmReturnSnapshot(raw,uid(9),day,zone)).toBeNull();
  expect(calmReturnRelevant(target,[rows[0]],now,zone)).toBe(false);expect(calmReturnRelevant(target,[rows[0],{...rows[1],status:'pending'}],now,zone)).toBe(false);
  expect(calmReturnRelevant(target,rows,new Date(at-1),zone)).toBe(false);expect(calmReturnRelevant(target,rows,new Date(at+120000),zone)).toBe(false);
 });
 it('uses only exact current protected/authoritative Home or Agenda, not idle or a new break',()=>{
  expect(calmReturnDetector([],state,now,DEFAULT_RULES_CONFIG,context)).toHaveLength(1);
  for(const c of [{...context,calm_return_target:undefined},{...context,current_screen:'room'},{...context,rhythm_protected_ready:false},{...context,task_snapshot_authoritative:false},{...context,tasks:[...rows,{id:'busy',title:'Busy',occurrence_date:day,status:'pending' as const,scheduled_at:new Date(at-1000).toISOString(),duration_min:20}]}])expect(calmReturnDetector([],state,now,DEFAULT_RULES_CONFIG,c)).toEqual([]);
  expect(calmReturnDetector([], {...state,cooldown_until:new Date(ended+60_000).toISOString()},now,DEFAULT_RULES_CONFIG,context)).toEqual([]);
  expect(calmReturnDetector([],state,now,DEFAULT_RULES_CONFIG,{...context,rule_history:[{rule_id:CALM_RETURN_RULE,fired_at:new Date(at),reminder_key:'other'}]})).toEqual([]);
 });
 it('requires the exact claim and refuses stale/foreign/mismatched receipts; never rewards',()=>{
  const engine=new RulesEngine({randomFn:()=>0});const nag=engine.evaluate({events:[],state,now,context});expect(nag?.rule_id).toBe(CALM_RETURN_RULE);expect(nag?.delivery).toBe('bubble');
  const req=makePassiveNagClaim(nag!,owner,uid(9),now,zone);expect(req?.target).toEqual(raw.return_target);expect(req?.reminder_key).toBe('calm-return/'+uid(2));
  expect(parsePassiveNagClaimReceipt({...req,outcome:'claimed'},req!)).toBe('claimed');expect(parsePassiveNagClaimReceipt({...req,owner_id:uid(10),outcome:'claimed'},req!)).toBeNull();
  expect(nagTargetStillRelevant(nag!,rows,[],now,zone)).toBe(true);expect(nagTargetStillRelevant(nag!,rows.slice(0,1),[],now,zone)).toBe(false);
  expect(engine.evaluate({events:[],state:{...state,nags_enabled:false},now,context})).toBeNull();
 });
 it('only asks for the existing snapshot when the device sees a real eligible pair',()=>{
  const marks=rows.map(r=>({id:r.occurrence_id!,occurrence_date:day,status:'done' as const,completed_at:r.completed_at}));
  expect(planCompletionCueRead(marks,now,day,zone,'timed')).toBeNull();
  expect(planCompletionCueRead(marks.slice(0,1),now,day,zone,'timed',state.cooldown_until as string)).toBeNull();
  expect(planCompletionCueRead(marks,now,day,zone,'timed',state.cooldown_until as string)).toMatchObject({occurrenceId:uid(4),markAt:at,delayMs:0});
  expect(planCompletionCueRead(marks,new Date(at-1000),day,zone,'timed',state.cooldown_until as string)).toMatchObject({occurrenceId:uid(4),delayMs:1150});
 });
});
