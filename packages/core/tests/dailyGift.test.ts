import {describe,it,expect} from 'vitest';
import {claimDailyGift,giftForDay,DAILY_GIFTS} from '../src/game/dailyGift';
describe('daily gift',()=>{
 it('is stable within the same date and varies across seven days',()=>{
  expect(giftForDay('2026-12-09')).toEqual(giftForDay('2026-12-09'));
  const ids=new Set(Array.from({length:7},(_,i)=>giftForDay('2026-12-'+String(i+9).padStart(2,'0')).id));
  expect(ids.size).toBe(7);
 });
 it('claims once per day and preserves original state',()=>{
  const original=[] as const;const a=claimDailyGift('2026-12-09',original);
  expect(original).toHaveLength(0);expect(a.claims).toHaveLength(1);
  const b=claimDailyGift('2026-12-09',a.claims);
  expect(b.alreadyClaimed).toBe(true);expect(b.claims).toHaveLength(1);
 });
 it('rejects impossible dates and empty catalog',()=>{
  expect(()=>giftForDay('2026-02-30')).toThrow();
  expect(()=>giftForDay('tomorrow')).toThrow();
  expect(()=>giftForDay('2026-12-09',[])).toThrow();
  expect(DAILY_GIFTS.every(g=>g.kind!=='wish' as never)).toBe(true);
 });
});
