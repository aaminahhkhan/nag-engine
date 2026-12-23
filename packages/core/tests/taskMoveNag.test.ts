import {describe,it,expect} from 'vitest';
import {RulesEngine,taskMoveDetector,nagTargetStillRelevant,DEFAULT_RULES_CONFIG,type EngineContext,type Event,type TaskContext,type UserState} from '../src';
const now=new Date('2026-12-23T13:00:00Z'),owner='owner',day='2026-12-24';
const task:TaskContext={id:'task',occurrence_id:'occ',title:'Prepare notes',occurrence_date:day,status:'pending',scheduled_at:'2026-12-24T14:00:00Z'};
const state:UserState={trust:45,level:5,user_id:owner,timezone:'Asia/Karachi',nags_enabled:true};
const context:EngineContext={current_screen:'agenda',task_snapshot_authoritative:true,move_tasks:[task]};
const event=(changes:Partial<Event>={},payload:Record<string,unknown>={}):Event=>({id:'record',client_event_id:'receipt',user_id:owner,type:'task_move_confirmed',occurred_at:now.toISOString(),payload:{task_id:'task',occurrence_id:'occ',from:'2026-12-24T13:00:00Z',to:task.scheduled_at,to_day:day,later:true,later_count:3,...payload},...changes});
const run=(events:Event[],ctx=context,clock=now)=>taskMoveDetector(events,state,clock,DEFAULT_RULES_CONFIG,ctx);
describe('confirmed reschedule feedback',()=>{
 it('matches only a real receipt for a third/fifth later move, with literal task name',()=>{
  expect(run([event()])[0].data).toMatchObject({n:3,task_title:'Prepare notes',reminder_key:'move/receipt'});
  expect(run([event({}, {later_count:5})])).toHaveLength(1);
  for(const changes of [{later_count:0},{later_count:2},{later_count:4},{later_count:6},{later:false},{from:null},{to:'2026-12-24T12:00:00Z'}])expect(run([event({},changes)])).toHaveLength(0);
  expect(run([event({type:'task_rescheduled'})])).toHaveLength(0);
  expect(run([event({user_id:'other'})])).toHaveLength(0);
  expect(run([event({client_event_id:undefined})])).toHaveLength(0);
 });
 it('rejects stale/mismatched/settled, partially loaded, or ambiguous evidence',()=>{
  expect(run([event()],{...context,task_snapshot_authoritative:false})).toHaveLength(0);
  expect(run([event()],{...context,move_tasks:[{...task,status:'done'}]})).toHaveLength(0);
  expect(run([event()],{...context,move_tasks:[{...task,scheduled_at:'2026-12-24T15:00:00Z'}]})).toHaveLength(0);
  expect(run([event()],context,new Date(now.getTime()+90000))).toHaveLength(0);
  expect(run([event({occurred_at:new Date(now.getTime()+1000)})])).toHaveLength(0);
  expect(run([event(),event({client_event_id:'other-receipt'}, {later:false})])).toHaveLength(0);
  const done:Event={type:'task_completed',occurred_at:now.toISOString(),payload:{occurrence_id:'occ'}};
  expect(run([event(),done])).toHaveLength(0);
 });
 it('one advisory bubble, correct receipt and target, quiet/off, and no repeated display after reload',()=>{
  const engine=new RulesEngine({detectors:[taskMoveDetector],randomFn:()=>0});
  const params={events:[event()],state,now,context};
  const nag=engine.evaluate(params)!;
  expect(nag.rule_id).toBe('B5_repeated_move');expect(nag.delivery).toBe('bubble');
  expect(nag.task_id).toBe('task');expect(nag.reminder_key).toBe('move/receipt');expect(nag.beats).toHaveLength(1);
  expect(nag.beats[0].text).toContain('Prepare notes');
  expect(nagTargetStillRelevant(nag,[task],[],now)).toBe(true);
  expect(nagTargetStillRelevant(nag,[{...task,status:'done'}],[],now)).toBe(false);
  expect(nagTargetStillRelevant(nag,[task],[],new Date(now.getTime()+90000))).toBe(false);
  expect(engine.evaluate({...params,context:{...context,rule_history:[{rule_id:nag.rule_id,reminder_key:nag.reminder_key,fired_at:now}]}})).toBeNull();
  expect(engine.evaluate({...params,state:{...state,nags_enabled:false}})).toBeNull();
  expect(engine.evaluate({...params,state:{...state,quiet_hours:{start:'17:00',end:'20:00'}}})).toBeNull();
  expect(engine.evaluate({...params,context:{...context,current_screen:'room'}})).toBeNull();
 });
});
