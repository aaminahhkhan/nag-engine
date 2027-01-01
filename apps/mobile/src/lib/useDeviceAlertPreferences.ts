import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {decodeDeviceAlertPreferences,encodeDeviceAlertPreferences,pausedDeviceAlertPreferences,deviceAlertCategories,type DeviceAlertPreferences,type DeviceAlertCategory} from '@foundation/core';
import storage from './accountStorage';
import {confirmPausedPhoneCategories,verifySavedPausedPhoneCategories} from './notifications';

type Opened={key:string;raw:string|null;preferences:DeviceAlertPreferences|null};
/** Keep device-specific preferences guarded by the same account storage queue
 * as all private planner data. Absence preserves existing behavior; malformed
 * bytes never silently turn on alarms or get overwritten. */
export function useDeviceAlertPreferences(owner:string){
 const key='@lifequest/device-alert-categories/v1/'+owner;
 const [opened,setOpened]=useState<Opened|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0),[saving,setSaving]=useState(false),[failed,setFailed]=useState(false);
 const token=useRef(0),locked=useRef(false),explicitCheck=useRef(false);
 const [pauseChecked,setPauseChecked]=useState(false);
 const current=opened?.key===key?opened:null;
 useEffect(()=>{
  const id=++token.current,check=explicitCheck.current;explicitCheck.current=false;setOpened(null);setError('');setFailed(false);setPauseChecked(false);locked.current=check;setSaving(check);
  const guard=()=>id===token.current;
  void storage.getItem(key).then(async raw=>{
   if(!guard())return;
   let preferences:DeviceAlertPreferences;
   try{preferences=decodeDeviceAlertPreferences(raw);}
   catch{setOpened({key,raw,preferences:null});setError('Saved alert categories could not be read. Choose Reset to all paused or check again.');return;}
   setOpened({key,raw,preferences});
   // A deliberate Check again retries the saved pauses, including after
   // restart. Reading the preference alone must not clear the OS warning.
   if(!check)return;
   if(await storage.getItem(key)!==raw||!guard()){
    if(guard()){setOpened(null);setFailed(true);setError('These settings changed. Check again before editing.');}return;
   }
   const ok=await verifySavedPausedPhoneCategories(preferences,guard);
   if(!guard())return;
   if(ok)setPauseChecked(true);
   else setError('Pause saved, but old phone alerts could not be checked. Check again to retry.');
  }).catch(()=>{if(guard()){setFailed(true);setError('Could not read alert categories. Check again.');}})
  .finally(()=>{if(guard()){locked.current=false;setSaving(false);}});
  return()=>{++token.current};
 },[key,retry]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const changed=(e:StorageEvent)=>{if(e.key===key||e.key===null){explicitCheck.current=false;++token.current;setOpened(null);setRetry(v=>v+1);}};
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
 },[key]);
 const save=useCallback(async (category:DeviceAlertCategory|null)=>{
  if(!current||locked.current||category!==null&&!current.preferences||category===null&&current.preferences)return false;
  const next=category===null?pausedDeviceAlertPreferences:{...current.preferences!,[category]:!current.preferences![category]};
  const id=token.current;locked.current=true;setSaving(true);setError('');setPauseChecked(false);
  try{
   const bytes=encodeDeviceAlertPreferences(next),guard=()=>id===token.current;
   const commit=()=>storage.compareAndSetItem(key,current.raw,bytes,guard);
   const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
   if(!guard())return false;
   if(!ok){setOpened(null);setFailed(true);setError('These settings changed. Check again before editing.');return false;}
   setOpened({key,raw:bytes,preferences:next});
   const paused=category===null?deviceAlertCategories:next[category]===false?[category]:[];
   if(paused.length&&!await confirmPausedPhoneCategories(paused,guard)){
    if(guard())setError('Pause saved, but old phone alerts could not be checked. Check again to retry.');
   }
   return guard();
  }catch{if(id===token.current)setError('Could not save that change. Your previous settings are kept.');return false;}
  finally{if(id===token.current){locked.current=false;setSaving(false);}}
 },[key,current]);
 return {preferences:current?.preferences??null,ready:!!current?.preferences,canReset:!!current&&!current.preferences,saving,error,pauseChecked,
   // Null while opening; false for unreadable settings. No new reminders are
   // armed before the current owner's settings have been checked.
   effective:current?current.preferences??pausedDeviceAlertPreferences:failed?pausedDeviceAlertPreferences:null,
   save,reload:()=>{explicitCheck.current=true;setRetry(v=>v+1);}};
}
