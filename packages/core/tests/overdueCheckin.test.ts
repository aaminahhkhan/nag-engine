import {describe,it,expect} from 'vitest';
import {RulesEngine,overdueTarget,overdueTargetRelevant,makePassiveNagClaim,parsePassiveNagClaimReceipt,nagTargetStillRelevant,OVERDUE_RULE,type TaskContext} from '../src';
const uuid=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const now=new Date('2026-12-23T11:00:00Z'),zone='Asia/Karachi',day='2026-12-23';
const t=(i:number,clock:string,duration:number|null=20,important=false):TaskContext=>({id:uuid(i),occurrence_id:uuid(100+i),task_revision:uuid(200+i),occurrence_revision:uuid(300+i),occurrence_date:day,title:'Task '+i,scheduled_at:day+'T'+clock+':00Z',duration_min:duration,important,status:'pending'});
const a=t(1,'09:00'),b=t(2,'10:00',20,true);
const state={trust:20,level:1,nags_enabled:true,timezone:zone};
const context={current_screen:'home',task_snapshot_authoritative:true,overdue_protected_ready:true,tasks:[a,b]};
describe('exact overdue check-in',()=>{
 it('prioritizes a real known pending important block, counts only late blocks, preserves conservative singleton limits',()=>{
  expect(overdueTarget([a,b,t(3,'10:05',null),t(4,'12:00')],now,zone)).toMatchObject({count:2,taskId:b.id,title:b.title,important:true});
  expect(overdueTarget([b],now,zone)).toBeNull();
  expect(overdueTarget([a],now,zone)?.count).toBe(1);
  expect(overdueTarget([t(1,'09:11')],now,zone)).toBeNull();
  expect(overdueTarget([t(1,'09:40',20,true)],now,zone)?.count).toBe(1);
  expect(overdueTarget([t(1,'09:40',20,null as never)],now,zone)).toBeNull();
 });
 it('does not call missing durations, yesterday, done, ambiguous, duplicate or ongoing rows a backlog',()=>{
  expect(overdueTarget([t(3,'09:00',null)],now,zone)).toBeNull();
  expect(overdueTarget([{...a,occurrence_date:'2026-12-22'}],now,zone)).toBeNull();
  expect(overdueTarget([{...a,status:'done'}],now,zone)).toBeNull();
  expect(overdueTarget([a,b,t(3,'10:55',30)],now,zone)).toBeNull();
  expect(overdueTarget([a,b,{...a,scheduled_at:null,scheduled_time:'15:30'}],now,zone)).toBeNull();
  expect(overdueTarget([a,a,b],now,zone)).toBeNull();
 });
 it('requires canonical fresh context, protected calendar and correct surface; no stale receipt or count',()=>{
  const evalNag=(patch={},current=now)=>new RulesEngine({randomFn:()=>0}).evaluate({state,events:[],now:current,context:{...context,...patch}});
  expect(evalNag({task_snapshot_authoritative:false})).toBeNull();
  expect(evalNag({overdue_protected_ready:false})).toBeNull();
  expect(evalNag({current_screen:'room'})).toBeNull();
  expect(evalNag({rule_history:[{rule_id:'B3_evening_review',fired_at:new Date(+now-60_000)}]})).toBeNull();
  const n=evalNag()!;expect(n.rule_id).toBe(OVERDUE_RULE);expect(n.overdue_target?.count).toBe(2);
  expect(nagTargetStillRelevant(n,[a,b],[],now,zone)).toBe(true);
  expect(nagTargetStillRelevant(n,[a,{...b,status:'done'}],[],now,zone)).toBe(false);
  expect(overdueTargetRelevant(n.overdue_target!,[a,{...b,title:'Renamed'}],now,zone)).toBe(false);
  expect(overdueTargetRelevant(n.overdue_target!,[a,{...b,task_revision:uuid(999)}],now,zone)).toBe(false);
  expect(overdueTargetRelevant(n.overdue_target!,[a,{...b,occurrence_revision:uuid(998)}],now,zone)).toBe(false);
  expect(overdueTargetRelevant(n.overdue_target!,[a,b],new Date(+now+45*60_000),zone)).toBe(false);
  const claim=makePassiveNagClaim(n,uuid(1000),uuid(1001),now,zone)!;expect(claim.target).toMatchObject({kind:'overdue',task_id:b.id,count:2});
  expect(JSON.stringify(claim)).not.toContain(b.title);
  expect(parsePassiveNagClaimReceipt({...claim,outcome:'claimed'},claim)).toBe('claimed');
  expect(parsePassiveNagClaimReceipt({...claim,outcome:'claimed',target:{...claim.target,count:1}},claim)).toBeNull();
 });
});
