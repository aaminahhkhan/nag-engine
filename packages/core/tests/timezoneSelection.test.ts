import {describe,it,expect} from 'vitest';
import {validLifeQuestTimezone,validProfileTimezoneSelection,searchTimezoneCities,validateOnboardingPreferences} from '../src';
describe('explicit profile timezone selection',()=>{
 it('distinguishes Intl runtime aliases from the server exact name contract',()=>{
  expect(validLifeQuestTimezone('asia/karachi')).toBe(true);expect(validProfileTimezoneSelection('asia/karachi')).toBe(false);
  expect(validProfileTimezoneSelection('America/new_york')).toBe(false);expect(validProfileTimezoneSelection('Asia/Karachi')).toBe(true);expect(validProfileTimezoneSelection('UTC')).toBe(true);expect(validProfileTimezoneSelection('Etc/GMT-6')).toBe(true);
  expect(validProfileTimezoneSelection('+05:00')).toBe(false);expect(validProfileTimezoneSelection('Not/AZone')).toBe(false);
  expect(validateOnboardingPreferences({timezone:'asia/karachi',quietHoursStart:'',quietHoursEnd:''})).toContain('valid time zone');expect(validateOnboardingPreferences({timezone:'Asia/Karachi',quietHoursStart:'',quietHoursEnd:''})).toBeNull();
 });
 it('searches city, country and correct casing without changing the draft',()=>{
  expect(searchTimezoneCities('Faisalabad').choices[0]).toEqual({zone:'Asia/Karachi',city:'Karachi',country:'Pakistan'});
  expect(searchTimezoneCities('Pakistan').choices.map(x=>x.zone)).toContain('Asia/Karachi');
  expect(searchTimezoneCities('asia/karachi').choices[0].zone).toBe('Asia/Karachi');expect(searchTimezoneCities('New York').choices[0].zone).toBe('America/New_York');
  expect(searchTimezoneCities('London').choices[0].zone).toBe('Europe/London');expect(searchTimezoneCities('utc').choices[0].zone).toBe('UTC');
 });
 it('returns a bounded list for multiple possible zones, no unsupported or guessed selection',()=>{
  const usa=searchTimezoneCities('United States');expect(usa.total).toBeGreaterThan(6);expect(usa.choices).toHaveLength(6);expect(new Set(usa.choices.map(x=>x.zone)).size).toBe(6);expect(usa.choices.every(x=>validProfileTimezoneSelection(x.zone))).toBe(true);
  expect(searchTimezoneCities('Not/AZone')).toEqual({choices:[],total:0});expect(searchTimezoneCities('a')).toEqual({choices:[],total:0});
  expect(searchTimezoneCities('Hyderabad').choices.map(x=>x.zone)).toEqual(expect.arrayContaining(['Asia/Karachi','Asia/Kolkata']));
 });
});
