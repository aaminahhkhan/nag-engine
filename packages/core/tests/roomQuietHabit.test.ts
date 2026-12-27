import {describe,it,expect} from 'vitest';
import {roomQuietHabit,roomQuietActivity,roomFirstPoke} from '../src';

describe('quiet X habits',()=>{
 it('offers exactly one finite quiet sequence within each existing walk deadline',()=>{
  const chair=roomQuietHabit('chair',false),rug=roomQuietHabit('rug',false);
  expect(chair.map(v=>v.beat)).toEqual(['reading','page-lift','page-settle','reading',null]);
  expect(rug.map(v=>v.beat)).toEqual(['window',null]);
  for(const [steps,deadline] of [[chair,38_000],[rug,29_000]] as const){
   expect(steps[0].afterMs).toBeGreaterThanOrEqual(10_000);
   expect(steps.at(-1)?.beat).toBeNull();
   expect(steps.at(-1)?.afterMs).toBeLessThan(deadline);
   expect(steps.every((s,i)=>i===0||s.afterMs>steps[i-1].afterMs)).toBe(true);
  }
 });
 it('uses a held reading pose and a discrete gaze for reduced motion',()=>{
  expect(roomQuietHabit('chair',true).map(v=>v.beat)).toEqual(['reading',null]);
  expect(roomQuietHabit('rug',true)).toEqual(roomQuietHabit('rug',false));
 });
 it('uses authored contextual first pokes only for the actual activity/position, without overriding boundary returns',()=>{
  expect(roomQuietActivity('page-lift')).toBe('reading');expect(roomQuietActivity('window')).toBe('window');expect(roomQuietActivity(null)).toBeUndefined();
  const reading=roomFirstPoke('chair',0,0,20,[],'reading');
  expect(reading).toMatch(/line|page|book|reading/);
  expect(roomFirstPoke('chair',0,0,20,[reading],'reading')).not.toBe(reading);
  expect(roomFirstPoke('rug',0,0,20,[],'window')).toMatch(/window/);
  expect(roomFirstPoke('rug',0,0,20,[],'reading')).toBe(roomFirstPoke('rug',0,0,20));
  expect(roomFirstPoke('chair',1,0,80,[],'reading')).toBe(roomFirstPoke('chair',1,0,80));
 });
});
