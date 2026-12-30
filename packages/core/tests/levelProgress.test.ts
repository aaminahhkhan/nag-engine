import {describe,it,expect} from 'vitest';
import {levelProgress,parseLevelXPBase,parseProgressionRules,validPlayerProgressState} from '../src/game/levelProgress';
describe('verified configurable level progression',()=>{
 it('matches the server quadratic thresholds including exact boundaries',()=>{
  expect(levelProgress(0,1,50)).toEqual({level:1,startXP:0,nextXP:50,earnedInLevel:0,remainingXP:50,percent:0});
  expect(levelProgress(50,2,50)?.remainingXP).toBe(150);
  expect(levelProgress(125,2,50)?.percent).toBe(50);
  expect(levelProgress(199,2,50)?.remainingXP).toBe(1);
  expect(levelProgress(200,3,50)?.startXP).toBe(200);
  expect(levelProgress(500,3,125)?.nextXP).toBe(1125);
 });
 it('does not guess missing rules or inconsistent/unsafe server state',()=>{
  for(const values of [[0,1,null],[50,1,50],[49,2,50],[-1,1,50],[10,1,0],[10,1,1.5],[0,Number.MAX_SAFE_INTEGER,50],[1,NaN,50]])expect(levelProgress(...values as [unknown,unknown,unknown])).toBeNull();
 });
 it('does not infer a focus policy from a missing or unverified config',()=>{
  expect(parseProgressionRules([])).toEqual({base:null,earningModel:null,focusEnabled:null});
  expect(parseProgressionRules([{key:'task_earning_model',value:'legacy_capped'},{key:'focus_rewards_enabled',value:false}])).toEqual({base:null,earningModel:'legacy_capped',focusEnabled:false});
  expect(parseProgressionRules([{key:'task_earning_model',value:'focus'},{key:'focus_rewards_enabled',value:true},{key:'level_xp_base',value:50}])).toEqual({base:50,earningModel:'focus',focusEnabled:true});
 });
 it('requires real nonnegative integer progression fields, never a fallback balance',()=>{
  const value={level:2,xp_total:125,coins:20,trust:19,streak_current:2,streak_best:3};
  expect(validPlayerProgressState(value)).toBe(true);
  expect(validPlayerProgressState({...value,trust:101})).toBe(false);
  expect(validPlayerProgressState({...value,coins:null})).toBe(false);
  expect(validPlayerProgressState({...value,level:0})).toBe(false);
 });
 it('reads exactly one configured safe integer base, not a default or duplicate',()=>{
  expect(parseLevelXPBase([{key:'level_xp_base',value:75}])).toBe(75);
  for(const rows of [null,[],[{key:'dev_clock_offset_minutes',value:50}],[{key:'level_xp_base',value:'50'}],[{key:'level_xp_base',value:0}],[{key:'level_xp_base',value:50},{key:'level_xp_base',value:50}]])expect(parseLevelXPBase(rows)).toBeNull();
 });
});
