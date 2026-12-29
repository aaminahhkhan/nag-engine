import {describe,it,expect} from 'vitest';
import {accountKeysForDeletion,archiveDeviceKeys,accountStateForTaskPhoneAlerts,decodeDeviceAlertPreferences,encodeDeviceAlertPreferences,deviceAlertEnabled,defaultDeviceAlertPreferences,pausedDeviceAlertPreferences} from '../src/index';

describe('private phone alert categories',()=>{
 it('does not migrate a missing preference into a silent opt-out or override existing account switch',()=>{
  expect(decodeDeviceAlertPreferences(null)).toEqual(defaultDeviceAlertPreferences);
  for(const category of ['task','study','care'] as const){
   expect(deviceAlertEnabled(defaultDeviceAlertPreferences,category,true)).toBe(true);
   expect(deviceAlertEnabled(defaultDeviceAlertPreferences,category,false)).toBe(false);
   expect(deviceAlertEnabled(null,category,true)).toBe(false);
  }
 });
 it('round trips exact selections and rejects malformed, partial or additional categories',()=>{
  const prefs={task:false,study:true,care:false,prayer:true};
  expect(decodeDeviceAlertPreferences(encodeDeviceAlertPreferences(prefs))).toEqual(prefs);
  expect(deviceAlertEnabled(prefs,'task',true)).toBe(false);
  expect(deviceAlertEnabled(prefs,'study',true)).toBe(true);
  expect(deviceAlertEnabled(prefs,'care',true)).toBe(false);
  expect(deviceAlertEnabled(prefs,'prayer',true)).toBe(true);
  expect(deviceAlertEnabled(defaultDeviceAlertPreferences,'prayer',true)).toBe(false);
  expect(decodeDeviceAlertPreferences('{"version":1,"task":false,"study":true,"care":false}')).toEqual({...prefs,prayer:false});
  for(const raw of ['null','[]','{','{"version":1,"task":false,"study":true}','{"version":1,"task":false,"study":true,"care":true,"medication":false}','{"version":1,"task":"false","study":true,"care":true}','{"version":2,"task":false,"study":true,"care":true}'])expect(()=>decodeDeviceAlertPreferences(raw)).toThrow();
  expect(decodeDeviceAlertPreferences(encodeDeviceAlertPreferences(pausedDeviceAlertPreferences))).toEqual({task:false,study:false,care:false,prayer:false});
  const profile={nags_enabled:true,timezone:'Asia/Karachi'};
  expect(accountStateForTaskPhoneAlerts(profile,false)).toEqual({...profile,nags_enabled:false});
  expect(profile.nags_enabled).toBe(true);
  expect(accountStateForTaskPhoneAlerts(profile,true)).toBe(profile);
 });
 it('exports and removes only the exact owner preference, not another account or guest',()=>{
  const A='00000000-0000-4000-8000-000000000001',B='00000000-0000-4000-8000-000000000002';
  const a='@lifequest/device-alert-categories/v1/'+A,b='@lifequest/device-alert-categories/v1/'+B;
  const keys=[a,b,'@lifequest/device-alert-categories/v1/guest',a+'/child'];
  expect(archiveDeviceKeys(A,'device-plans',keys)).toEqual([a]);
  expect(accountKeysForDeletion(A,keys)).toEqual([a]);
  expect(accountKeysForDeletion(B,keys)).toEqual([b]);
 });
});
