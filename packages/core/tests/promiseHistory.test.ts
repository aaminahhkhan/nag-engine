import {describe,it,expect} from 'vitest';
import {parsePromiseHistory,parseHistoryCorrections} from '../src';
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
