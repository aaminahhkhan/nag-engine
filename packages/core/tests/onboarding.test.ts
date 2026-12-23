import {describe,it,expect} from 'vitest';
import {decodeOnboardingDraft,validateOnboardingPreferences,validLifeQuestTimezone,type OnboardingDraft} from '../src';
const draft:OnboardingDraft={version:1,step:3,displayName:'Nora',gender:'unset',prayersEnabled:false,timezone:'Asia/Karachi',nagsEnabled:false,quietHoursStart:'22:00',quietHoursEnd:'07:00'};
describe('onboarding preferences',()=>{
 it('keeps incomplete editable steps, preserves explicit choices and rejects damaged records',()=>{
  expect(decodeOnboardingDraft(null)).toBeNull();
  expect(decodeOnboardingDraft(JSON.stringify(draft))).toEqual(draft);
  expect(decodeOnboardingDraft(JSON.stringify({...draft,step:0,prayersEnabled:null,timezone:'Asi'}))?.timezone).toBe('Asi');
  for(const invalid of [{...draft,version:2},{...draft,step:3,prayersEnabled:null},{...draft,nagsEnabled:'true'},{...draft,gender:'unknown'}])expect(()=>decodeOnboardingDraft(JSON.stringify(invalid))).toThrow();
 });
 it('validates time zones and complete/blank quiet hours',()=>{
  expect(validLifeQuestTimezone('Asia/Karachi')).toBe(true);
  expect(validLifeQuestTimezone('Not/A_Zone')).toBe(false);
  expect(validateOnboardingPreferences(draft)).toBeNull();
  expect(validateOnboardingPreferences({...draft,quietHoursStart:'',quietHoursEnd:''})).toBeNull();
  expect(validateOnboardingPreferences({...draft,quietHoursEnd:''})).toContain('both');
  expect(validateOnboardingPreferences({...draft,quietHoursStart:'25:00'})).toContain('24-hour');
  expect(validateOnboardingPreferences({...draft,timezone:'Unreal/Place'})).toContain('valid time zone');
 });
});
