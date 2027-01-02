import {describe,it,expect} from 'vitest';
import {parseActivePromiseReviewRows,activePromiseReviewMatches,activePromiseReviewCalendar} from '../src';
const owner='owner',day='2026-12-23',now=new Date(day+'T11:00:00Z');
const row=(n:number,params:unknown={})=>({id:'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),user_id:owner,text:'Read notes',check_type:'vow',weight:1,status:'active',starts_at:'2026-12-01T00:00:00Z',ends_at:null,created_at:'2026-12-01T00:00:00Z',params});
describe('exact active promise review',()=>{
 it('keeps exact same-wording identities and requires complete counted stable order',()=>{
  const a=row(2),b=row(1),parsed=parseActivePromiseReviewRows([a,b],owner,2)!;expect(parsed).toHaveLength(2);expect(parsed.map(x=>x.match.id)).toEqual([a.id,b.id]);
  expect(parseActivePromiseReviewRows([b,a],owner,2)).toBeNull();
  expect(parseActivePromiseReviewRows([a,b],owner,3)).toBeNull();
  expect(parseActivePromiseReviewRows([a,b],owner,null)).toBeNull();
  expect(parseActivePromiseReviewRows([a,a],owner,2)).toBeNull();
  expect(parseActivePromiseReviewRows([],owner,0)).toEqual([]);
  expect(parseActivePromiseReviewRows(Array.from({length:101},(_,i)=>row(101-i)),owner,101)).toBeNull();
 });
 it('rejects foreign, ended, invalid date, missing identity and malformed active records',()=>{
  for(const r of [{...row(1),user_id:'other'},{...row(1),status:'ended'},{...row(1),id:''},{...row(1),created_at:'bad'},{...row(1),ends_at:'2025-12-01T00:00:00Z'},{...row(1),weight:'1'}])expect(parseActivePromiseReviewRows([r],owner,1)).toBeNull();
 });
 it('checks the complete selected record, including invisible rule metadata',()=>{
  const a=row(1,{x:1,y:[2]}),start=parseActivePromiseReviewRows([a],owner,1)![0];
  expect(activePromiseReviewMatches(start,parseActivePromiseReviewRows([row(1,{y:[2],x:1})],owner,1)!)).toBe(true);
  for(const change of [row(2),row(1,{x:2,y:[2]}),{...a,weight:2},{...a,text:'New text'},{...a,created_at:'2026-12-02T00:00:00Z'}])expect(activePromiseReviewMatches(start,parseActivePromiseReviewRows([change],owner,1)!)).toBe(false);
  expect(activePromiseReviewMatches(start,[])).toBe(false);
 });
 it('uses valid profile time, not browser day or an invalid-zone fallback',()=>{
  expect(activePromiseReviewCalendar(owner,day,'UTC',now)).toBe(true);
  expect(activePromiseReviewCalendar(owner,day,'invalid',now)).toBe(false);
  expect(activePromiseReviewCalendar(owner,day,'UTC',new Date('2026-12-24T00:01:00Z'))).toBe(false);
 });
});
