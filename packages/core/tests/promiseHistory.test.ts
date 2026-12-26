import {describe,it,expect} from 'vitest';
import {parsePromiseHistory,parseHistoryCorrections,parsePrayerEvidenceReview,parsePrayerEvidenceCorrections} from '../src';
const row={id:'a',user_id:'owner',promise_id:'p',result_date:'2026-12-23',result:'kept',trust_delta:0};
describe('saved promise result receipts',()=>{
 it('displays actual capped trust, not fabricated absent days',()=>{
  expect(parsePromiseHistory([row,{...row,id:'b',result_date:'2026-12-21',result:'broken',trust_delta:-8}],'owner','p')).toEqual({rows:[{id:'a',day:'2026-12-23',result:'kept',trustDelta:0},{id:'b',day:'2026-12-21',result:'broken',trustDelta:-8}],more:false});
 });
 it('rejects another owner, promise, invalid date, duplicate or bad order',()=>{
  for(const r of [[{...row,user_id:'other'}],[{...row,promise_id:'wrong'}],[{...row,result_date:'2026-02-30'}],[row,row],[row,{...row,id:'b',result_date:'2026-12-24'}],[{...row,trust_delta:'2'}]])expect(parsePromiseHistory(r,'owner','p')).toBeNull();
 });
 it('bounds a 31-row lookahead without inventing or silently implying full history',()=>{
  const rows=Array.from({length:31},(_,i)=>({...row,id:String(i),result_date:new Date(Date.parse('2026-12-23T00:00Z')-i*86400000).toISOString().slice(0,10)}));
  expect(parsePromiseHistory(rows,'owner','p')).toMatchObject({more:true,rows:expect.any(Array)});
  expect(parsePromiseHistory(rows,'owner','p')?.rows.length).toBe(30);
  expect(parsePromiseHistory([...rows,row],'owner','p')).toBeNull();
 });
});

it('matches a separate correction to the immutable original and refuses extra Trust',()=>{
 const original=parsePromiseHistory([{...row,trust_delta:1}],'owner','p')!.rows;
 const correction={id:'request',user_id:'owner',promise_id:'p',result_id:'a',result_date:row.result_date,original_result:'kept',original_trust_delta:1,result:'broken',trust_delta:-1};
 expect(parseHistoryCorrections([correction],'owner','p',original)).toMatchObject([{resultId:'a',result:'broken',trustDelta:-1}]);
 for(const raw of [[{...correction,trust_delta:1}],[{...correction,user_id:'other'}],[{...correction,result_id:'missing'}],[{...correction,original_trust_delta:0}],[correction,correction]])expect(parseHistoryCorrections(raw,'owner','p',original)).toBeNull();
});

it('validates exact prayer evidence and bounded compensation, including a capped refund',()=>{
 const original={id:'a',day:'2026-12-23',result:'broken' as const,trustDelta:-8};
 const preview={owner_id:'owner',promise_id:'p',result_id:'a',result_date:original.day,original_result:'broken',original_trust_delta:-8,observed_result:'kept',already_corrected:false,max_compensation:8};
 expect(parsePrayerEvidenceReview(preview,'owner','p',original)?.maxCompensation).toBe(8);
 expect(parsePrayerEvidenceReview({...preview,max_compensation:9},'owner','p',original)).toBeNull();
 expect(parsePrayerEvidenceReview({...preview,owner_id:'other'},'owner','p',original)).toBeNull();
 const correction={id:'receipt',user_id:'owner',promise_id:'p',result_id:'a',result_date:original.day,original_result:'broken',original_trust_delta:-8,result:'kept',trust_delta:3};
 expect(parsePrayerEvidenceCorrections([correction],'owner','p',[original])?.[0].trustDelta).toBe(3);
 for(const item of [{...correction,trust_delta:9},{...correction,trust_delta:-1},{...correction,user_id:'other'},{...correction,result:'broken'}])
  expect(parsePrayerEvidenceCorrections([item],'owner','p',[original])).toBeNull();
 expect(parsePrayerEvidenceCorrections([correction,correction],'owner','p',[original])).toBeNull();
});

import {parsePromiseRecentEvidence} from '../src/promises/promiseHistory';
it('verifies exact calendar and source-only unrecorded periods rather than inventing a result',()=>{
 const owner='owner',promise='promise',today='2026-12-24',zone='Asia/Karachi';
 const row={start_day:'2026-12-20',end_day:'2026-12-20',kind:'task_records',observed:3,completed:1,unknown:1,target:2,expected_slots:null};
 const missing={...row,start_day:'2026-12-19',end_day:'2026-12-19',kind:'no_records',observed:null,completed:null,unknown:null,target:null};
 const payload={owner_id:owner,promise_id:promise,today,zone,mode:'daily',rows:[row,missing]};
 const parse=(v:unknown)=>parsePromiseRecentEvidence(v,owner,promise,today,zone);
 expect(parse(payload)?.rows[0]).toEqual({startDay:row.start_day,endDay:row.end_day,kind:'task_records',observed:3,completed:1,unknown:1,target:2,expectedSlots:null});
 for(const malformed of [{...payload,owner_id:'other'},{...payload,promise_id:'other'},{...payload,today:'2026-12-23'},{...payload,zone:'UTC'},{...payload,rows:[row,row]},{...payload,rows:[missing,row]},{...payload,rows:[{...row,completed:3}]},{...payload,rows:[{...missing,target:1}]},{...payload,rows:[{...row,end_day:today}]},{...payload,rows:Array(15).fill(row)}])expect(parse(malformed)).toBeNull();
 const weekly={...row,start_day:'2026-12-14',end_day:'2026-12-20',expected_slots:3};
 expect(parse({...payload,mode:'weekly',rows:[weekly]})?.rows[0].expectedSlots).toBe(3);
 expect(parse({...payload,mode:'weekly',rows:[{...weekly,end_day:'2026-12-19'}]})).toBeNull();
 expect(parse({...payload,mode:'none',rows:[]})).toEqual({mode:'none',rows:[]});
});

import {parseHistoricalPromiseCandidate,parseHistoricalPromiseReview,parseHistoricalPromiseReceipt} from '../src/promises/promiseHistory';
it('keeps exact older one-off evidence and only accepts zero-Trust saved receipts',()=>{
 const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 const owner=id(1),promise=id(2),request=id(3),day='2026-12-24',zone='Asia/Karachi';
 const evidence={owner_id:owner,promise_id:promise,review_day:day,zone,task_id:id(4),occurrence_id:id(5),source_day:'2026-12-20',completed_at:'2026-12-20T14:00:00+05:00',task_title:'Actual report',rule:'selected' as const};
 expect(parseHistoricalPromiseCandidate(evidence,owner,promise,day,zone)).toEqual(evidence);
 for(const bad of [{...evidence,source_day:'2026-12-23'},{...evidence,completed_at:'2026-12-19T12:00:00Z'},{...evidence,owner_id:id(9)},{...evidence,zone:'UTC'},{...evidence,extra:'secret'}])expect(parseHistoricalPromiseCandidate(bad,owner,promise,day,zone)).toBeNull();
 expect(parseHistoricalPromiseReview({owner_id:owner,promise_id:promise,today:day,zone,candidate:evidence},owner,promise,day,zone)?.candidate).toEqual(evidence);
 expect(parseHistoricalPromiseReview({owner_id:owner,promise_id:promise,today:day,zone,candidate:null},owner,promise,day,zone)).toEqual({candidate:null});
 const row={id:request,user_id:owner,promise_id:promise,result_date:evidence.source_day,result:'kept',trust_delta:0,recovery_evidence:evidence};
 const receipt={owner_id:owner,promise_id:promise,request_id:request,outcome:'saved',result:row};
 expect(parseHistoricalPromiseReceipt(receipt,request,evidence)).toBe('saved');
 for(const bad of [{...receipt,owner_id:id(9)},{...receipt,request_id:id(9)},{...receipt,result:{...row,trust_delta:2}},{...receipt,result:{...row,result_date:'2026-12-21'}},{...receipt,result:{...row,recovery_evidence:{...evidence,task_title:'Wrong task'}}}])expect(parseHistoricalPromiseReceipt(bad,request,evidence)).toBeNull();
 expect(parsePromiseHistory([row],owner,promise)?.rows[0].recovery).toEqual(evidence);
 expect(parsePromiseHistory([{...row,trust_delta:1}],owner,promise)).toBeNull();
});

import {eligibleOlderVowDay,parseOlderVowCorrectionReceipt} from '../src';
it('keeps older self-reported vow corrections personal and bound to the original receipt, date and zone',()=>{
 const day='2026-12-24',zone='Asia/Karachi',original={id:'a',day:'2026-12-20',result:'kept' as const,trustDelta:1};
 const receipt={id:'request',user_id:'owner',promise_id:'p',result_id:'a',result_date:original.day,original_result:'kept',original_trust_delta:1,result:'broken',trust_delta:0,personal_review_day:day,review_zone:zone};
 const parse=(r:unknown)=>parseOlderVowCorrectionReceipt(r,'owner','p',original,'request',day,zone);
 expect(parse(receipt)).toMatchObject({personalReviewDay:day,trustDelta:0,result:'broken'});
 for(const r of [{...receipt,user_id:'foreign'},{...receipt,promise_id:'other'},{...receipt,id:'other'},{...receipt,result_id:'other'},{...receipt,result_date:'2026-12-21'},{...receipt,original_trust_delta:0},{...receipt,trust_delta:-1},{...receipt,review_zone:'UTC'},{...receipt,personal_review_day:'2026-12-25'},{...receipt,personal_review_day:null},{...receipt,personal_review_day:'2027-02-01'}])expect(parse(r)).toBeNull();
 expect(parseHistoryCorrections([receipt],'owner','p',[original])?.[0].personalReviewDay).toBe(day);
 expect(parseHistoryCorrections([{...receipt,trust_delta:-1}],'owner','p',[original])).toBeNull();
 expect(eligibleOlderVowDay('2026-11-24',day)).toBe(true);
 for(const source of ['2026-11-23','2026-12-24','2026-12-25','2026-02-30'])expect(eligibleOlderVowDay(source,day)).toBe(false);
});

it('bounds history pages and refuses repeated or out-of-range exclusive cursors',()=>{
 const row=(day:string,id=day)=>({id,user_id:'owner',promise_id:'promise',result_date:day,result:'kept',trust_delta:0});
 const rows=[row('2026-12-19'),row('2026-12-18'),row('2026-12-17')];
 expect(parsePromiseHistory(rows,'owner','promise',{pageSize:2,before:'2026-12-20'})).toMatchObject({more:true,rows:[{day:'2026-12-19'},{day:'2026-12-18'}]});
 expect(parsePromiseHistory([rows[2]],'owner','promise',{pageSize:2,before:'2026-12-18'})).toMatchObject({more:false,rows:[{day:'2026-12-17'}]});
 expect(parsePromiseHistory(rows,'owner','promise',{pageSize:2,before:'2026-12-19'})).toBeNull();
 expect(parsePromiseHistory(rows,'owner','promise',{pageSize:1})).toBeNull();
 for(const before of ['2026-02-30','bad',''])expect(parsePromiseHistory(rows,'owner','promise',{pageSize:2,before})).toBeNull();
 for(const pageSize of [0,31,1.5])expect(parsePromiseHistory(rows,'owner','promise',{pageSize})).toBeNull();
});
