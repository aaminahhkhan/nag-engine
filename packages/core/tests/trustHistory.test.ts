import {describe,expect,it} from 'vitest';
import {makeTrustHistoryScope,parseTrustHistory,chatTrustHistoryIntent,walletHistoryLimit,type WalletBoundary} from '../src';
const scope=makeTrustHistoryScope('owner','2026-12-23','Asia/Karachi',new Date('2026-12-22T19:30:00Z'))!;
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const row=(n:number,date='2026-12-22T19:00:00.123456Z',reason='vow_checkin',delta=1)=>({id:id(n),user_id:'owner',created_at:date,reason,delta});
describe('Trust receipts',()=>{
 it('only recognizes explicit game-meter history; ordinary relationship and writes remain separate',()=>{
  for(const v of ['Why did my Trust change?','Show my Trust history','Review Trust changes','X, why did I lose trust points?','Why did Trust go up?'])expect(chatTrustHistoryIntent(v)).toBe(true);
  for(const v of ['Why don’t you trust me?','I trust you','Increase my trust','Show my Trust history; change it','Why did my Trust change after my private note?','Why did I lose coins?'])expect(chatTrustHistoryIntent(v)).toBe(false);
 });
 it('fixes a rolling 30-day read under the exact profile-day identity',()=>{
  expect(scope.from).toBe('2026-11-22T19:30:00.000Z');expect(makeTrustHistoryScope('owner','2026-12-22','Asia/Karachi',new Date(scope.asOf))).toBeNull();expect(makeTrustHistoryScope('owner','2026-12-23','Invalid/Zone',new Date(scope.asOf))).toBeNull();
  expect(parseTrustHistory([row(1,scope.from)],scope)?.rows.length).toBe(1);
  for(const date of ['2026-11-22T19:29:59.999999Z','2026-12-22T19:30:00.000001Z'])expect(parseTrustHistory([row(1,date)],scope)).toBeNull();
  expect(parseTrustHistory([],scope)?.rows).toEqual([]);expect(parseTrustHistory([],{...scope,from:'2026-01-01T00:00:00Z'})).toBeNull();expect(parseTrustHistory([],scope,{cursor:{id:id(1),createdAt:'2026-11-01T00:00:00Z'},inclusive:false})).toBeNull();
 });
 it('shows neutral applied amounts, never raw reasons or private references',()=>{
  const rows=[row(4,'2026-12-22T19:00:00.123457Z','vow_correction',-1),row(3,'2026-12-22T19:00:00.123456Z','__proto__',2),{...row(2),ref_id:'private-id',ref_type:'secret'}];
  const result=parseTrustHistory(rows,scope)!;expect(result.rows.map(r=>[r.delta,r.label])).toEqual([[-1,'Personal check-in correction'],[2,'Other recorded Trust change'],[1,'Personal check-in recorded']]);expect(JSON.stringify(result)).not.toContain('__proto__');expect(JSON.stringify(result)).not.toContain('private-id');
 });
 it('uses exact shared microsecond cursor, rejects corrupt/foreign lookahead and stale boundary',()=>{
  const rows=Array.from({length:walletHistoryLimit+1},(_,i)=>row(20-i));const first=parseTrustHistory(rows,scope)!;expect(first.rows).toHaveLength(10);expect(first.next?.id).toBe(id(11));const boundary:WalletBoundary={cursor:first.next!,inclusive:false};expect(parseTrustHistory([row(10)],scope,boundary)?.rows.length).toBe(1);expect(parseTrustHistory([row(11)],scope,boundary)).toBeNull();
  for(const bad of [[row(1),row(2)],[row(1),row(1)],[{...row(1),user_id:'foreign'}],[{...row(1),delta:1.2}],[...rows.slice(0,10),{...rows[10],user_id:'foreign'}]])expect(parseTrustHistory(bad,scope)).toBeNull();
 });
});
