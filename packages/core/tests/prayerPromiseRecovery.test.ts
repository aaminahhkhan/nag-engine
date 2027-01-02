import {describe,it,expect} from 'vitest';
import {parsePrayerPromiseCandidate,parsePrayerPromiseList,parsePrayerPromiseReview,parsePrayerPromiseReceipt,type PrayerPromiseCandidate} from '../src/promises/prayerPromiseRecovery';
import {parsePromiseHistory} from '../src/promises/promiseHistory';
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),owner=id(1),pid=id(2),today='2026-12-24',zone='Asia/Karachi',source='2026-12-20';
const d:PrayerPromiseCandidate={kind:'prayer_period',owner_id:owner,promise_id:pid,review_day:today,zone,source_start:source,source_day:source,rule:'marked',target:1,completed:1,contract_start:'2026-12-01T00:00:00+05:00',contract_end:null,marks:[{occurrence_id:id(3),prayer:'isha',window_start:source+'T19:00:00+05:00',window_end:'2026-12-21T05:00:00+05:00',marked_at:'2026-12-21T06:00:00+05:00',within_window:false}]};
const parse=(v:unknown)=>parsePrayerPromiseCandidate(v,owner,pid,today,zone);
const summary={source_start:source,source_day:source,rule:d.rule,target:1,completed:1};
const wrap={owner_id:owner,promise_id:pid,today,zone};
describe('older saved prayer marks',()=>{
 it('accepts actual late marked Isha and rejects false within-window, wrong day or duplicate marks',()=>{
  expect(parse(d)).toEqual(d);
  for(const patch of [{within_window:true},{marked_at:source+'T18:00:00+05:00'},{window_start:'2026-12-19T19:00:00+05:00'}])expect(parse({...d,marks:[{...d.marks[0],...patch}]})).toBeNull();
  expect(parse({...d,rule:'in_window'})).toBeNull();
  expect(parse({...d,owner_id:id(9)})).toBeNull();
  expect(parse({...d,marks:[...d.marks,...d.marks]})).toBeNull();
 });
 it('binds list and exact review to owner/day/zone and source',()=>{
  expect(parsePrayerPromiseList({...wrap,dates:[summary]},owner,pid,today,zone)).toEqual([summary]);
  expect(parsePrayerPromiseList({...wrap,dates:[summary,summary]},owner,pid,today,zone)).toBeNull();
  expect(parsePrayerPromiseReview({...wrap,source_day:source,candidate:d},owner,pid,today,zone,summary)).toEqual({candidate:d});
  expect(parsePrayerPromiseReview({...wrap,source_day:source,candidate:d},owner,pid,today,zone,{...summary,rule:'in_window'})).toBeNull();
 });
 it('checks exact immutable history and zero Trust receipt',()=>{
  const row={id:id(4),user_id:owner,promise_id:pid,result_date:source,result:'kept',trust_delta:0,recovery_evidence:d};
  const receipt={owner_id:owner,promise_id:pid,request_id:id(4),outcome:'saved',result:row};
  expect(parsePrayerPromiseReceipt(receipt,id(4),d)).toBe('saved');
  expect(parsePrayerPromiseReceipt({...receipt,result:{...row,trust_delta:1}},id(4),d)).toBeNull();
  expect(parsePromiseHistory([row],owner,pid)?.rows[0].recovery).toEqual(d);
 });
});
