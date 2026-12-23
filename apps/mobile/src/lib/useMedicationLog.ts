import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState} from 'react-native';
import AsyncStorage from './accountStorage';
import {decodeMedicationStore,emptyMedicationStore,pinLegacyMedicationZones,type MedicationStore} from '@foundation/core';
import {clearMedicationReminders,syncMedicationReminders} from './notifications';

export function useMedicationLog(userId:string,timeZone:string,profileReady=true,legacyTimeZone=timeZone){
  const key='@lifequest/medications/v1/'+userId;
  const [store,setStore]=useState<MedicationStore>(emptyMedicationStore);
  const [ready,setReady]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [notificationStatus,setNotificationStatus]=useState<'idle'|'ok'|'permission'|'error'>('idle');
  const [permissionRevision,setPermissionRevision]=useState(0);
  const [retry,setRetry]=useState(0);
  const latest=useRef<MedicationStore>(emptyMedicationStore());
  const locked=useRef(false);
  const syncGeneration=useRef(0);

  useEffect(()=>{
    let active=true;setReady(false);setError('');
    if(!profileReady)return ()=>{active=false;};
    // Read and pin legacy implicit profile-clock schedules once, before
    // any future profile timezone editing. Do not adjust recorded doses.
    void AsyncStorage.getItem(key).then(async raw=>{
      if(!active)return;
      const restored=decodeMedicationStore(raw);
      const pinned=pinLegacyMedicationZones(restored,legacyTimeZone);
      if(pinned!==restored){
        try{await AsyncStorage.setItem(key,JSON.stringify(pinned));}
        catch{if(active){setError('Could not confirm saved reminder timezones. Device alerts were not changed; retry before adjusting the profile timezone.');setNotificationStatus('error');}return;}
      }
      if(!active)return;
      latest.current=pinned;setStore(pinned);setReady(true);
    }).catch(()=>{
      if(active){setError('Could not open saved medication records. Nothing was overwritten.');
        setNotificationStatus('error');void clearMedicationReminders();}
    });
    return()=>{active=false;};
  },[key,retry,profileReady,legacyTimeZone]);

  useEffect(()=>{
    if(!ready||!profileReady)return;
    const generation=++syncGeneration.current;
    setNotificationStatus('idle');
    void syncMedicationReminders(store,timeZone,new Date(),()=>generation===syncGeneration.current)
      .then(status=>{if(generation===syncGeneration.current)setNotificationStatus(status);});
    return()=>{syncGeneration.current++;};
  },[ready,store,timeZone,permissionRevision,profileReady]);

  // The rolling 14-day queue is refreshed on returning to the app and
  // periodically while it stays open, without asking for new permissions.
  useEffect(()=>{
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')setPermissionRevision(v=>v+1);});
    const timer=setInterval(()=>{if(AppState.currentState==='active')setPermissionRevision(v=>v+1);},60*60_000);
    return()=>{subscription.remove();clearInterval(timer);};
  },[]);
  useEffect(()=>()=>{syncGeneration.current++;void clearMedicationReminders();},[]);

  const write=useCallback(async(change:(before:MedicationStore)=>MedicationStore)=>{
    if(!ready||locked.current)return false;
    locked.current=true;setSaving(true);setError('');
    try{
      const next=change(latest.current);
      if(next===latest.current)return true;
      await AsyncStorage.setItem(key,JSON.stringify(next));
      latest.current=next;setStore(next);return true;
    }catch{
      setError('Could not save medication records. Your previous data is unchanged.');
      return false;
    }finally{
      locked.current=false;setSaving(false);
    }
  },[key,ready]);

  return {store,ready,saving,error,notificationStatus,write,refreshAlerts:()=>setPermissionRevision(v=>v+1),retry:()=>setRetry(value=>value+1)};
}
