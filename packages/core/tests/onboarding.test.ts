import {describe,it,expect} from 'vitest';
import {decodeOnboardingDraft,validateOnboardingPreferences,reviewQuietHours,isQuietHours,validLifeQuestTimezone,type OnboardingDraft} from '../src';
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
  expect(validateOnboardingPreferences({...draft,quietHoursEnd:'22:00'})).toContain('different start and end');
 });
 it('describes actual overnight and daytime intervals without reinterpreting empty legacy clocks',()=>{
  expect(reviewQuietHours('','').kind).toBe('off');
  expect(reviewQuietHours(' 22:00','07:00 ')).toMatchObject({kind:'window',minutes:540,overnight:true,summary:'9h quiet time · overnight'});
  expect(reviewQuietHours('09:00','10:35')).toMatchObject({kind:'window',minutes:95,overnight:false,summary:'1h 35m quiet time · same day'});
  expect(reviewQuietHours('23:59','00:00')).toMatchObject({kind:'window',minutes:1,overnight:true});
  for(const [start,end] of [['22:00','22:00'],['25:00','07:00'],['','07:00']])expect(reviewQuietHours(start,end).kind).toBe('invalid');
  for(const hour of [0,12,22])expect(isQuietHours(new Date(Date.UTC(2026,11,24,hour)),{start:'22:00',end:'22:00'})).toBe(false);
 });
});
