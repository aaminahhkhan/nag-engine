import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import AsyncStorage from './accountStorage';
import {decodeMedicationStore,emptyMedicationStore,pinLegacyMedicationZones,type MedicationStore} from '@foundation/core';
import {clearMedicationReminders,syncMedicationReminders} from './notifications';

export function useMedicationLog(userId:string,timeZone:string,profileReady=true,legacyTimeZone=timeZone){
  const key='@lifequest/medications/v1/'+userId;
  const currentKey=useRef(key);currentKey.current=key;
  const [store,setStore]=useState<MedicationStore>(emptyMedicationStore);
  const [ready,setReady]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [notificationStatus,setNotificationStatus]=useState<'idle'|'ok'|'permission'|'error'>('idle');
  const [permissionRevision,setPermissionRevision]=useState(0);
  const [retry,setRetry]=useState(0);
  const latest=useRef<MedicationStore>(emptyMedicationStore());
  const locked=useRef(false);
  const openedKey=useRef<string|null>(null),rawBytes=useRef<string|null>(null),generation=useRef(0);
  const invalidate=useCallback(()=>{++generation.current;openedKey.current=null;locked.current=false;setSaving(false);setReady(false);setStore(emptyMedicationStore());setError('Private reminder records changed. Reload before making changes. Nothing was overwritten.');},[]);
  const syncGeneration=useRef(0);

  useEffect(()=>{
    let active=true;const version=++generation.current;openedKey.current=null;locked.current=false;setSaving(false);setReady(false);setStore(emptyMedicationStore());setError('');
    const current=()=>active&&version===generation.current;
    if(!profileReady)return ()=>{active=false;};
    // Read and pin legacy implicit profile-clock schedules once, before
    // any future profile timezone editing. Do not adjust recorded doses.
    void AsyncStorage.getItem(key).then(async raw=>{
      if(!current())return;
      const restored=decodeMedicationStore(raw);
      const pinned=pinLegacyMedicationZones(restored,legacyTimeZone);
      if(pinned!==restored){
        try{
          const bytes=JSON.stringify(pinned);
          const commit=()=>AsyncStorage.compareAndSetItem(key,raw,bytes,current);
          const saved=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?
            await navigator.locks.request('lifequest:'+key,commit):await commit();
          if(!current())return;
          if(!saved){invalidate();return;}
          rawBytes.current=bytes;
        }
        catch{if(current()){setError('Could not confirm saved reminder timezones. Device alerts were not changed; retry before adjusting the profile timezone.');setNotificationStatus('error');}return;}
      }
      if(!current())return;
      if(pinned===restored)rawBytes.current=raw;
      openedKey.current=key;latest.current=pinned;setStore(pinned);setReady(true);
    }).catch(()=>{
      if(current()){setError('Could not open saved medication records. Nothing was overwritten.');
        setNotificationStatus('error');void clearMedicationReminders();}
    });
    return()=>{active=false;++generation.current;openedKey.current=null;};
  },[key,retry,profileReady,legacyTimeZone,invalidate]);

  useEffect(()=>{
    if(Platform.OS!=='web'||typeof window==='undefined')return;
    const peer=(event:StorageEvent)=>{if(event.key===key||event.key===null)invalidate();};
    window.addEventListener('storage',peer);return()=>window.removeEventListener('storage',peer);
  },[key,invalidate]);

  const verifyCurrent=useCallback(async(expected:MedicationStore)=>{
    const version=generation.current;
    if(!ready||openedKey.current!==key||locked.current||!profileReady||latest.current!==expected)return false;
    try{
      const raw=await AsyncStorage.getItem(key);
      if(version!==generation.current||openedKey.current!==key||locked.current||latest.current!==expected)return false;
      if(raw!==rawBytes.current){invalidate();return false;}
      return true;
    }catch{if(version===generation.current)invalidate();return false;}
  },[key,ready,profileReady,invalidate]);

  useEffect(()=>{
    if(!ready||!profileReady)return;
    const generation=++syncGeneration.current;
    setNotificationStatus('idle');
    void syncMedicationReminders(userId,store,timeZone,new Date(),()=>generation===syncGeneration.current)
      .then(status=>{if(generation===syncGeneration.current)setNotificationStatus(status);});
    return()=>{syncGeneration.current++;};
  },[userId,ready,store,timeZone,permissionRevision,profileReady]);

  // The rolling 14-day queue is refreshed on returning to the app and
  // periodically while it stays open, without asking for new permissions.
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')setPermissionRevision(v=>v+1);});
    const timer=setInterval(()=>{if(AppState.currentState==='active')setPermissionRevision(v=>v+1);},60*60_000);
    return()=>{subscription.remove();clearInterval(timer);};
  },[]);
  useEffect(()=>()=>{syncGeneration.current++;void clearMedicationReminders();},[]);

  const write=useCallback(async(change:(before:MedicationStore)=>MedicationStore,reviewGuard:()=>boolean=()=>true)=>{
    if(!ready||openedKey.current!==key||locked.current||!reviewGuard())return false;
    const version=generation.current;
    const sameStore=()=>version===generation.current&&openedKey.current===key;
    const current=()=>sameStore()&&reviewGuard();
    locked.current=true;setSaving(true);setError('');
    try{
      const next=change(latest.current);
      if(next===latest.current)return true;
      const bytes=JSON.stringify(next);
      decodeMedicationStore(bytes); // refuse malformed updates before replacing anything
      const commit=()=>AsyncStorage.compareAndSetItem(key,rawBytes.current,bytes,current);
      const saved=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?
        await navigator.locks.request('lifequest:'+key,commit):await commit();
      if(!sameStore())return false;
      if(!saved){if(reviewGuard())invalidate();return false;}
      // CAS confirmed the bytes while the review was current. Preserve the
      // confirmed local receipt even if the view changed just after the write.
      rawBytes.current=bytes;latest.current=next;setStore(next);return true;
    }catch{
      if(current())setError('Could not save medication records. Your previous data is unchanged.');
      return false;
    }finally{
      if(sameStore()){locked.current=false;setSaving(false);}
    }
  },[key,ready,invalidate]);

  return {owner:userId,isOwnerCurrent:()=>currentKey.current===key&&openedKey.current===key,store,ready,saving,error,notificationStatus,write,verifyCurrent,refreshAlerts:()=>setPermissionRevision(v=>v+1),retry:()=>setRetry(value=>value+1)};
}
