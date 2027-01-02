import {describe,expect,it} from 'vitest';
import {savedTaskLookupIntent,agendaSavedTaskQuery,parseSavedTaskLookup,eligiblePromiseOneOff,promiseOneOffSearchQuery,type SavedTaskQuery,type SavedTaskRow} from '../src';
const day='2026-12-23',owner='owner',zone='Asia/Karachi';
const query:SavedTaskQuery={title:'Check tests',start:'2026-11-23',end:'2027-12-23'};
const row=(n=1):SavedTaskRow=>({id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),task_id:'00000000-0000-4000-8000-000000000101',day,title:'Check tests',kind:'one_off',status:'pending',archived:false,important:true,minutes:15,clock:null,at:null,corrected_status:null,carried_on:null});
const payload=(rows:unknown[])=>({owner_id:owner,today:day,zone,title:query.title,start:query.start,end:query.end,outcome:'found',rows});
describe('exact read-only saved task search',()=>{
 it('distinguishes questions and commands, dates and quoted titles',()=>{
  expect(savedTaskLookupIntent('Find task: Check tests',day)).toEqual({kind:'lookup',query});
  expect(savedTaskLookupIntent('Did I finish Check tests?',day)).toEqual({kind:'lookup',query:{title:'Check tests',start:day,end:day}});
  expect(savedTaskLookupIntent('Have I completed Check tests yesterday?',day)).toEqual({kind:'lookup',query:{title:'Check tests',start:'2026-12-22',end:'2026-12-22'}});
  expect(savedTaskLookupIntent('When is my task Check tests?',day)).toEqual({kind:'lookup',query:{...query,start:day}});
  expect(savedTaskLookupIntent('Task status: "Plan tomorrow" on 25 Jan 2027',day)).toEqual({kind:'lookup',query:{title:'Plan tomorrow',start:'2027-01-25',end:'2027-01-25'}});
  for(const s of ['I finished Check tests','Mark Check tests done','Move Check tests to tomorrow','What can I do today?'])expect(savedTaskLookupIntent(s,day)).toBeNull();
  for(const s of ['Find task:','Did I finish everything?','Find task: Check tests on 2026-02-30','Task status: Check tests on 2027-12-24','Did I finish Check tests last week?','Find task: Check tests on Friday','Find task: Check tests on Jan 25','Find task: Check tests; mark it done'])expect(savedTaskLookupIntent(s,day),s).toEqual({kind:'clarify'});
 });
 it('keeps exact matches, archived history and original/corrected evidence distinct',()=>{
  const old={...row(1),day:'2026-12-20',archived:true,status:'pending',corrected_status:'done',carried_on:'2026-12-21'};
  expect(parseSavedTaskLookup(payload([old,row(2)]),owner,day,zone,query)).toEqual({outcome:'found',rows:[old,row(2)]});
  expect(parseSavedTaskLookup({...payload([]),outcome:'too_many'},owner,day,zone,query)).toEqual({outcome:'too_many',rows:[]});
  expect(parseSavedTaskLookup(payload([]),owner,day,zone,query)).toEqual({outcome:'found',rows:[]});
 });
 it('refuses changed scope, foreign/malformed/duplicate rows and unbounded partial results',()=>{
  const variants=[{...payload([row()]),owner_id:'other'},{...payload([row()]),zone:'UTC'},{...payload([row()]),today:'2026-12-24'},{...payload([row()]),title:'different'},
   payload([row(),row()]),payload([row(2),row(1)]),payload([{...row(),title:'Check test'}]),payload([{...row(),day:'2026-11-22'}]),payload([{...row(),archived:true}]),
   payload([{...row(),corrected_status:'done'}]),payload([{...row(),carried_on:day}]),payload([{...row(),clock:'25:10'}]),payload([{...row(),at:'2026-12-23'}]),payload([{...row(),minutes:0}]),payload([{...row(),status:'maybe'}]),
   {...payload([row()]),outcome:'too_many'},payload(Array.from({length:25},(_,i)=>row(i+1)))];
  for(const value of variants)expect(parseSavedTaskLookup(value,owner,day,zone,query)).toBeNull();
 });
});

describe('ordinary Agenda fragment search',()=>{
 it('bounds a literal name and supports exact calendar ranges without interpreting its wording',()=>{
  expect(agendaSavedTaskQuery('  Plan  tomorrow ',day,'all','')).toEqual({title:'Plan tomorrow',start:'2026-11-23',end:'2027-12-23'});
  expect(agendaSavedTaskQuery('test',day,'past','')).toEqual({title:'test',start:'2026-11-23',end:'2026-12-22'});
  expect(agendaSavedTaskQuery('test',day,'upcoming','')).toEqual({title:'test',start:day,end:'2027-12-23'});
  expect(agendaSavedTaskQuery('% t',day,'date','2027-12-23')).toEqual({title:'% t',start:'2027-12-23',end:'2027-12-23'});
  for(const bad of ['','x','a'.repeat(121),'test\nother'])expect(agendaSavedTaskQuery(bad,day,'all','')).toBeNull();
  for(const bad of ['2026-02-30','2026-11-22','2027-12-24',''])expect(agendaSavedTaskQuery('test',day,'date',bad)).toBeNull();
 });
 it('accepts only literal matching titles and an echoed fragment result, not exact or wildcard responses',()=>{
  const q={...query,title:'test'};
  const result={...payload([{...row(),title:'Check tests'},{...row(2),title:'Prepare test notes'}]),title:q.title,match:'contains'};
  expect(parseSavedTaskLookup(result,owner,day,zone,q,'contains')?.rows.map(r=>r.title)).toEqual(['Check tests','Prepare test notes']);
  expect(parseSavedTaskLookup(result,owner,day,zone,q)).toBeNull();
  for(const variant of [{...result,match:'exact'},{...result,match:undefined},{...result,owner_id:'other'}, {...result,rows:[{...row(),title:'Check notes'}]}, {...result,rows:[row(),row()]}, {...result,rows:[row()],outcome:'too_many'}])expect(parseSavedTaskLookup(variant,owner,day,zone,q,'contains')).toBeNull();
  expect(parseSavedTaskLookup({...result,rows:[],outcome:'too_many'},owner,day,zone,q,'contains')?.outcome).toBe('too_many');
  expect(parseSavedTaskLookup({...result,title:'% t',rows:[row()]},owner,day,zone,{...q,title:'% t'},'contains')).toBeNull();
 });
});

describe('promise selection from already saved one-offs',()=>{
 it('uses the existing literal search scope, with an optional exact future date',()=>{
  expect(promiseOneOffSearchQuery(' Check  tests ',day,'')).toEqual({title:'Check tests',start:day,end:'2027-12-23'});
  expect(promiseOneOffSearchQuery('Check tests',day,'2027-02-19')).toEqual({title:'Check tests',start:'2027-02-19',end:'2027-02-19'});
  for(const invalid of ['2026-12-22','2027-12-24','2027-02-30','8/9/27'])expect(promiseOneOffSearchQuery('Check tests',day,invalid)).toBeNull();
  expect(promiseOneOffSearchQuery('x',day,'')).toBeNull();
 });
 it('allows only pending exact one-offs within the horizon, never routine or historical evidence',()=>{
  expect(eligiblePromiseOneOff({...row(),day:'2027-02-19'},day)).toBe(true);
  expect(eligiblePromiseOneOff({...row(),day:'2027-12-23'},day)).toBe(true);
  for(const bad of [{day:'2027-12-24'},{day:'2026-12-22'},{day:'2027-02-30'},{kind:'routine'},{status:'done'},{status:'skipped'},{archived:true},{corrected_status:'pending'},{carried_on:'2027-02-19'}])expect(eligiblePromiseOneOff({...row(),...bad} as SavedTaskRow,day)).toBe(false);
 });
});
