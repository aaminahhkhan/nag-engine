import {describe,it,expect} from 'vitest';
import {acknowledgePlanAdviceDay,planAdvicePacingKey,readPlanAdvicePacing,PLAN_ADVICE_PACING_LIMIT} from '../src/planner/planAdvicePacing';
import {accountOwnerForStorageKey,accountKeysForDeletion} from '../src/planner/accountLocalStorage';
import {archiveDeviceKeys} from '../src/planner/accountArchive';

const A='00000000-0000-4000-8000-000000000701',B='00000000-0000-4000-8000-000000000702';
describe('local heavy-day acknowledgement dates',()=>{
 it('only recognizes exact owner storage and includes it in explicit export/deletion',()=>{
  const key=planAdvicePacingKey(A)!,other=planAdvicePacingKey(B)!;
  expect(accountOwnerForStorageKey(key)).toBe(A);
  expect(accountKeysForDeletion(A,[key,other,key+'/extra'])).toEqual([key]);
  expect(archiveDeviceKeys(A,'device-plans',[key,other,key+'/extra'])).toEqual([key]);
  expect(planAdvicePacingKey('other')).toBeNull();
 });
 it('is idempotent per profile date and keeps the newest seven dates across reloads',()=>{
  let record=readPlanAdvicePacing(null,A)!;
  for(let n=1;n<=9;n++)record=acknowledgePlanAdviceDay(record,'2026-12-'+String(n).padStart(2,'0'))!;
  expect(record.days.length).toBe(PLAN_ADVICE_PACING_LIMIT);
  expect(record.days[0]).toBe('2026-12-03');expect(record.days.at(-1)).toBe('2026-12-09');
  const loaded=readPlanAdvicePacing(JSON.stringify(record),A)!;
  expect(acknowledgePlanAdviceDay(loaded,'2026-12-09')).toBe(loaded);
  expect(acknowledgePlanAdviceDay(loaded,'2026-12-08')).toBe(loaded);
  expect(acknowledgePlanAdviceDay(loaded,'2026-12-10')?.days.at(-1)).toBe('2026-12-10');
 });
 it('cannot use another owner, invalid/malformed dates, or copied receipt metadata',()=>{
  const one={version:1,owner:A,days:['2026-12-23']};
  expect(readPlanAdvicePacing(JSON.stringify(one),B)).toBeNull();
  expect(readPlanAdvicePacing('{broken',A)).toBeNull();
  expect(readPlanAdvicePacing(JSON.stringify({...one,days:['2026-02-30']}),A)).toBeNull();
  expect(readPlanAdvicePacing(JSON.stringify({...one,days:['2026-12-23','2026-12-23']}),A)).toBeNull();
  expect(readPlanAdvicePacing(JSON.stringify({...one,title:'not stored'}),A)).toBeNull();
  expect(acknowledgePlanAdviceDay(readPlanAdvicePacing(null,A)!,'bogus')).toBeNull();
 });
});
