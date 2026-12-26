import {describe,it,expect} from 'vitest';
import {ownedPlayerTitles,equippedPlayerTitle} from '../src/game/playerTitles';
describe('earned player titles',()=>{
 it('does not speculate from absent or invalid saved progression',()=>{
  for(const v of [undefined,NaN,4,4.9,Infinity])expect(ownedPlayerTitles(v)).toEqual([]);
 });
 it('uses exact milestones and requires saved ownership',()=>{
  expect(ownedPlayerTitles(5).map(t=>t.id)).toEqual(['steady_steps']);
  expect(ownedPlayerTitles(10)).toHaveLength(2);
  expect(ownedPlayerTitles(20)).toHaveLength(3);
  expect(equippedPlayerTitle('own_rhythm',5)).toBeNull();
  expect(equippedPlayerTitle('quiet_resolve',10)?.name).toBe('Quiet Resolve');
  expect(equippedPlayerTitle('unknown',20)).toBeNull();
 });
});
