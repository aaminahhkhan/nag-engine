import {describe,it,expect} from 'vitest';
import {parseWalletHistory,parseDailyGiftHistory,walletHistoryFilter,walletHistoryLimit} from '../src';
import {compareTimestampIdCursor,parseTimestampIdCursor} from '../src/shared/timestampIdCursor';
const id=(i:number)=>'00000000-0000-4000-8000-'+String(1000-i).padStart(12,'0');
const receipt=(i:number)=>({user_id:'A',id:id(i),delta:i===0?-30:i===1?10:0,reason:i===0?'x_room_purchase':i===1?'x_daily_gift':'__proto__',created_at:'2026-12-23T00:00:00.123'+String(459-Math.floor(i/15))+'Z'});
describe('read-only wallet history',()=>{
 it('labels actual player-look and streak-grace debits',()=>{
  expect(parseWalletHistory([{...receipt(0),delta:-45,reason:'player_look_purchase'}],'A')?.rows[0]).toMatchObject({delta:-45,label:'Player look purchase'});
  expect(parseWalletHistory([{...receipt(0),delta:-25,reason:'streak_grace_purchase'}],'A')?.rows[0]).toMatchObject({delta:-25,label:'Streak grace purchase'});
 });
 it('bounds every page and preserves signed deltas, generic unknown labels and zero entries',()=>{
  const result=parseWalletHistory(Array.from({length:11},(_,i)=>receipt(i)),'A');
  expect(result?.next).toEqual({id:id(9),createdAt:receipt(9).created_at});expect(result?.rows.length).toBe(walletHistoryLimit);
  expect(result?.rows.slice(0,3).map(r=>[r.delta,r.label])).toEqual([[-30,'Room shop purchase'],[10,'Daily gift'],[0,'Other recorded wallet change']]);
  expect(parseWalletHistory([],'A')).toEqual({rows:[],next:null});
 });
 it('walks all 47 receipts without duplication through exact timestamp ties and same-ms changes',()=>{
  const all=Array.from({length:47},(_,i)=>receipt(i)),seen:string[]=[];
  let boundary=null as Parameters<typeof parseWalletHistory>[2];
  for(let i=0;i<all.length;i+=10){
   const page=parseWalletHistory(all.slice(i,i+11),'A',boundary)!;
   expect(page.rows.length).toBe(Math.min(10,all.length-i));seen.push(...page.rows.map(r=>r.id));
   boundary=page.next?{cursor:page.next,inclusive:false}:null;
  }
  expect(seen).toEqual(all.map(r=>r.id));expect(boundary).toBeNull();
 });
 it('rejects wrong-account, malformed, duplicate, unsorted and over-limit data including lookahead',()=>{
  expect(parseWalletHistory([receipt(0)],'B')).toBeNull();
  for(const rows of [[receipt(0),receipt(0)],[{...receipt(0),delta:'30'}],[{...receipt(0),created_at:'yesterday'}],
    [receipt(0),{...receipt(1),created_at:'2026-12-24T00:00:00Z'}],[receipt(1),receipt(0)],
    [{...receipt(0),id:'bad,id'}],Array.from({length:12},(_,i)=>receipt(i)),
    [...Array.from({length:10},(_,i)=>receipt(i)),{...receipt(10),user_id:'B'}]])expect(parseWalletHistory(rows,'A')).toBeNull();
 });
 it('enforces strict older boundary including submillisecond order, with inclusive anchor only on newer first page',()=>{
  const row=receipt(9),cursor={id:row.id,createdAt:row.created_at};
  expect(walletHistoryFilter({cursor,inclusive:false})).toBe('created_at.lt.'+row.created_at+',and(created_at.eq.'+row.created_at+',id.lt.'+row.id+')');
  expect(walletHistoryFilter({cursor,inclusive:true})).toContain('id.lte.'+row.id);
  expect(parseWalletHistory([row],'A',{cursor,inclusive:false})).toBeNull();
  expect(parseWalletHistory([row],'A',{cursor,inclusive:true})?.rows).toHaveLength(1);
  expect(parseWalletHistory([receipt(8)],'A',{cursor,inclusive:true})).toBeNull();
  const mismatched={...row,created_at:'2026-12-22T00:00:00Z'};
  expect(parseWalletHistory([mismatched],'A',{cursor,inclusive:false})).toBeNull();
  expect(parseWalletHistory([receipt(10),mismatched],'A',{cursor,inclusive:true})).toBeNull();
  expect(parseWalletHistory([receipt(10)],'A',{cursor,inclusive:false})?.rows).toHaveLength(1);
  const newer={...receipt(20),created_at:'2026-12-23T00:00:00.123460Z'};
  expect(parseWalletHistory([newer],'A',{cursor,inclusive:false})).toBeNull();
  expect(walletHistoryFilter({cursor:{...cursor,id:'bad),or('},inclusive:false})).toBeNull();
 });
 it('compares equal instants across UTC offsets, rejects normalized invalid dates and preserves microseconds',()=>{
  const a=parseTimestampIdCursor(id(0),'2026-12-23T00:00:00.123459Z')!;
  const b=parseTimestampIdCursor(id(0),'2026-12-23T05:00:00.123459+05:00')!;
  expect(compareTimestampIdCursor(a,b)).toBe(0);
  expect(compareTimestampIdCursor(a,{...a,createdAt:'2026-12-23T00:00:00.123458Z'})).toBeGreaterThan(0);
  expect(parseTimestampIdCursor(id(0),'2026-02-30T00:00:00Z')).toBeNull();
  expect(parseTimestampIdCursor(id(0),'2026-12-23T24:00:00Z')).toBeNull();
 });
});


describe('saved gift Coin receipts',()=>{
 const gift=(i:number)=>({...receipt(i),reason:'x_daily_gift',delta:[10,15,40][i%3]});
 it('preserves exact recorded credits, microsecond ties, and boundaries through all pages',()=>{
  const all=Array.from({length:23},(_,i)=>gift(i)),seen:string[]=[];
  let boundary=null as Parameters<typeof parseDailyGiftHistory>[2];
  for(let i=0;i<all.length;i+=10){const page=parseDailyGiftHistory(all.slice(i,i+11),'A',boundary)!;expect(page.rows.map(row=>row.label)).toEqual(page.rows.map(()=> 'Daily gift'));seen.push(...page.rows.map(row=>row.id));boundary=page.next?{cursor:page.next,inclusive:false}:null;}
  expect(seen).toEqual(all.map(row=>row.id));expect(boundary).toBeNull();
  expect(parseDailyGiftHistory([],'A')).toEqual({rows:[],next:null});
 });
 it('rejects unrelated reason, invalid credits and foreign owner on any row including lookahead',()=>{
  const first=Array.from({length:10},(_,i)=>gift(i)),last=gift(10);
  for(const bad of [{...last,reason:'x_room_purchase'},{...last,delta:0},{...last,delta:-15},{...last,delta:2.5},{...last,user_id:'B'},{...last,created_at:'invalid'}])expect(parseDailyGiftHistory([...first,bad],'A')).toBeNull();
  expect(parseDailyGiftHistory(Array.from({length:12},(_,i)=>gift(i)),'A')).toBeNull();
  expect(parseDailyGiftHistory([gift(0)],'B')).toBeNull();
  expect(parseWalletHistory([{...gift(0),delta:-15}],'A')?.rows[0].delta).toBe(-15);
 });
});
