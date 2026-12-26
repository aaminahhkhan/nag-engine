import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import AsyncStorage from './accountStorage';
import {decodeStarter,emptyStarter,type StarterState} from '@foundation/core';

const changedMessage='Your first plan changed in another window. Reload the saved first plan before continuing. Nothing was replaced.';

export function useStarterPlan(owner:string){
 const key='@lifequest/starter-plan/v1/'+owner;
 const [state,setState]=useState<StarterState|null>(null),[ready,setReady]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0),[stale,setStale]=useState(false);
 const current=useRef<StarterState|null>(null),raw=useRef<string|null>(null),mounted=useRef(false),queue=useRef<Promise<void>>(Promise.resolve()),loaded=useRef(false),generation=useRef(0),staleRef=useRef(false);
 const invalidate=useCallback(()=>{staleRef.current=true;if(mounted.current){setStale(true);setError(changedMessage);}},[]);
 useEffect(()=>{
  mounted.current=true;loaded.current=false;setReady(false);setError('');setStale(false);staleRef.current=false;
  const token=++generation.current;
  void AsyncStorage.getItem(key).then(bytes=>{
   if(!mounted.current||token!==generation.current)return;
   const restored=decodeStarter(bytes);current.current=restored;raw.current=bytes;setState(restored);loaded.current=true;setReady(true);
  }).catch(()=>{if(mounted.current&&token===generation.current)setError('Could not open the saved starter plan. Nothing was overwritten.');});
  return()=>{mounted.current=false;loaded.current=false;generation.current++;};
 },[key,revision]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  // Keep the old review/draft visible, but do not let another window's saved
  // version be replaced by it. A human chooses when to reload.
  const change=(event:StorageEvent)=>{if(loaded.current&&(event.key===null||event.key===key&&event.newValue!==raw.current))invalidate();};
  window.addEventListener('storage',change);return()=>window.removeEventListener('storage',change);
 },[key,invalidate]);
 const save=useCallback(async(value:StarterState,expectedStage?:StarterState['stage']|null)=>{
  if(!loaded.current||staleRef.current)return false;
  const token=generation.current;
  const isCurrent=()=>mounted.current&&loaded.current&&!staleRef.current&&token===generation.current;
  const operation=queue.current.then(async()=>{
   if(!isCurrent())return false;
   if(expectedStage!==undefined&&(current.current?.stage??null)!==expectedStage)return false;
   try{
    // Compare the complete original bytes under the same local account queue
    // and browser lock, not just the stage. Two distinct reviewed UUIDs must
    // never both start a first-plan submission from the same saved draft.
    const bytes=JSON.stringify(value);decodeStarter(bytes);
    const write=()=>AsyncStorage.compareAndSetItem(key,raw.current,bytes,isCurrent);
    const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks
      ?await navigator.locks.request('lifequest:'+key,write):await write();
    if(!mounted.current||token!==generation.current)return false;
    if(!ok){if(loaded.current)invalidate();return false;}
    // A newly arrived peer event after the write blocks the next transition,
    // rather than allowing this view to submit a stale review.
    if(staleRef.current)return false;
    raw.current=bytes;current.current=value;setState(value);setError('');return true;
   }catch{if(isCurrent())setError('Could not save your starter plan on this device. Retry before continuing.');return false;}
  });
  queue.current=operation.then(()=>{},()=>{});
  return operation;
 },[key,invalidate]);
 const invite=useCallback(async(today:string)=>{
  if(current.current)return true;
  return save(emptyStarter(today),null);
 },[save]);
 const reload=useCallback(()=>setRevision(v=>v+1),[]);
 return {state,ready,error,stale,save,invite,reload};
}
