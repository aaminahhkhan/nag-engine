import {describe,it,expect} from 'vitest';
import {parseRepeatingPromiseCandidate,parseRepeatingPromiseList,parseRepeatingPromiseReview,parseRepeatingPromiseReceipt,type RepeatingPromiseCandidate} from '../src/promises/repeatingPromiseRecovery';
import {parsePromiseHistory} from '../src/promises/promiseHistory';
const owner='00000000-0000-4000-8000-000000000071',other='00000000-0000-4000-8000-000000000072',pid='00000000-0000-4000-8000-000000000073',rid='00000000-0000-4000-8000-000000000074';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),today='2026-12-24',zone='UTC';
const row=(day:string,n:number,task=n)=>({occurrence_id:id(n),task_id:id(task+100),task_title:'Task '+task,day,completed_at:day+'T09:00:00+00:00'});
const close=(day:string,total:number,done:number)=>({day,total,done,closed_at:new Date(Date.parse(day+'T12:00Z')+86400000).toISOString()});
const daily:RepeatingPromiseCandidate={kind:'repeating_task',owner_id:owner,promise_id:pid,review_day:today,zone,source_start:'2026-12-22',source_day:'2026-12-22',rule:'count',target:2,completed:2,contract_start:'2026-12-01T00:00:00Z',contract_end:null,rule_details:null,closures:[close('2026-12-22',3,2)],completions:[row('2026-12-22',1),row('2026-12-22',2)]};
const parse=(v:unknown)=>parseRepeatingPromiseCandidate(v,owner,pid,today,zone);
const summary={source_start:daily.source_start,source_day:daily.source_day,rule:daily.rule,target:2,completed:2};
const wrap={owner_id:owner,promise_id:pid,today,zone};
describe('older repeating promise review',()=>{
 it('binds positive actual completed rows, closure, owner and selected exact date',()=>{
  expect(parse(daily)).toEqual(daily);
  expect(parseRepeatingPromiseList({...wrap,dates:[summary]},owner,pid,today,zone)).toEqual([summary]);
  expect(parseRepeatingPromiseList({...wrap,dates:[summary,summary]},owner,pid,today,zone)).toBeNull();
  expect(parseRepeatingPromiseReview({...wrap,source_day:daily.source_day,candidate:daily},owner,pid,today,zone,summary)?.candidate).toEqual(daily);
  expect(parseRepeatingPromiseReview({...wrap,source_day:daily.source_day,candidate:{...daily,target:1}},owner,pid,today,zone,summary)).toBeNull();
  for(const v of [
   {...daily,owner_id:other},{...daily,completed:3},{...daily,contract_start:'2026-12-22T10:00:00Z'},
   {...daily,closures:[{...daily.closures[0],done:1}]},{...daily,closures:[{...daily.closures[0],closed_at:'2026-12-22T10:00Z'}]},
   {...daily,completions:[daily.completions[0],daily.completions[0]]},
   {...daily,completions:[daily.completions[0],{...daily.completions[1],completed_at:'2026-12-23T09:00:00Z'}]},
   {...daily,source_start:'2026-12-21'}, {...daily,rule:'all'}
  ])expect(parse(v)).toBeNull();
 });
 it('allows older actual weekly evidence but never the latest automatic week',()=>{
  const weekly:RepeatingPromiseCandidate={...daily,source_start:'2026-12-07',source_day:'2026-12-13',rule:'weekly',
   rule_details:{task_id:id(131),task_title:'Weekly study',days:[1,3,5],routine_start:'2026-12-01',deadline_clock:null,weekly_start:'2026-12-07'},
   closures:[close('2026-12-07',1,1),close('2026-12-09',1,1),close('2026-12-11',1,0)],
   completions:[row('2026-12-07',20,31),row('2026-12-09',21,31)]};
  expect(parse(weekly)).toEqual(weekly);
  expect(parse({...weekly,closures:weekly.closures.slice(0,2)})).toBeNull();
  expect(parseRepeatingPromiseList({...wrap,dates:[{source_start:'2026-12-14',source_day:'2026-12-20',rule:'weekly',target:2,completed:2}]},owner,pid,today,zone)).toBeNull();
 });
 it('accepts exact zero-Trust receipts and rejects mutated recovery or result',()=>{
  const saved={id:rid,user_id:owner,promise_id:pid,result_date:daily.source_day,result:'kept',trust_delta:0,recovery_evidence:daily};
  const receipt={owner_id:owner,promise_id:pid,request_id:rid,outcome:'saved',result:saved};
  expect(parseRepeatingPromiseReceipt(receipt,rid,daily)).toBe('saved');
  expect(parseRepeatingPromiseReceipt({...receipt,result:{...saved,trust_delta:1}},rid,daily)).toBeNull();
  expect(parseRepeatingPromiseReceipt({...receipt,result:{...saved,recovery_evidence:{...daily,completions:[daily.completions[0],{...daily.completions[1],task_title:'Changed title'}]}}},rid,daily)).toBeNull();
  expect(parsePromiseHistory([saved],owner,pid)?.rows[0].recovery).toEqual(daily);
  expect(parsePromiseHistory([{...saved,result:'broken'}],owner,pid)).toBeNull();
 });
});
