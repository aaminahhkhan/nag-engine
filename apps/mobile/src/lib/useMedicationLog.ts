import {useCallback,useEffect,useRef,useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {decodeMedicationStore,emptyMedicationStore,type MedicationStore} from '@foundation/core';

export function useMedicationLog(userId:string){
  const key='@lifequest/medications/v1/'+userId;
  const [store,setStore]=useState<MedicationStore>(emptyMedicationStore);
  const [ready,setReady]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const latest=useRef<MedicationStore>(emptyMedicationStore());
  const locked=useRef(false);

  useEffect(()=>{
    let active=true;setReady(false);setError('');
    void AsyncStorage.getItem(key).then(raw=>{
      if(!active)return;
      const restored=decodeMedicationStore(raw);
      latest.current=restored;setStore(restored);setReady(true);
    }).catch(()=>{
      if(active)setError('Could not open saved medication records. Nothing was overwritten.');
    });
    return()=>{active=false;};
  },[key,retry]);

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

  return {store,ready,saving,error,write,retry:()=>setRetry(value=>value+1)};
}
