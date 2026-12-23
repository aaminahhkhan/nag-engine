import {describe,it,expect} from 'vitest';
import {parseWalletHistory} from '../src';
const receipt=(i:number)=>({user_id:'A',id:'row-'+i,delta:i===0?-30:i===1?10:0,reason:i===0?'x_room_purchase':i===1?'x_daily_gift':'__proto__',created_at:'2026-12-23T00:00:00Z'});
describe('read-only wallet history',()=>{
 it('labels player-look coin debits in the same canonical history',()=>{expect(parseWalletHistory([{...receipt(0),delta:-45,reason:'player_look_purchase'}],'A')?.rows[0]).toMatchObject({delta:-45,label:'Player look purchase'});});
 it('bounds receipts and preserves signed deltas, generic unknown labels and zero entries',()=>{
  const result=parseWalletHistory(Array.from({length:31},(_,i)=>receipt(i)),'A');
  expect(result?.hasMore).toBe(true);expect(result?.rows.length).toBe(30);
  expect(result?.rows.slice(0,3).map(r=>[r.delta,r.label])).toEqual([[-30,'Room shop purchase'],[10,'Daily gift'],[0,'Other recorded wallet change']]);
  expect(parseWalletHistory([],'A')).toEqual({rows:[],hasMore:false});
 });
 it('rejects wrong-account, malformed, duplicate, unsorted and over-limit data',()=>{
  expect(parseWalletHistory([receipt(0)],'B')).toBeNull();
  for(const rows of [[receipt(0),receipt(0)],[{...receipt(0),delta:'30'}],[{...receipt(0),created_at:'yesterday'}],
    [receipt(0),{...receipt(1),created_at:'2026-12-24T00:00:00Z'}],Array.from({length:32},(_,i)=>receipt(i))])
   expect(parseWalletHistory(rows,'A')).toBeNull();
 });
});
