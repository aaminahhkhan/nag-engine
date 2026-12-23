import {useCallback,useEffect,useRef,useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {decodeStarter,emptyStarter,type StarterState} from '@foundation/core';

export function useStarterPlan(owner:string){
 const key='@lifequest/starter-plan/v1/'+owner;
 const [state,setState]=useState<StarterState|null>(null),[ready,setReady]=useState(false),[error,setError]=useState(''),[revision,setRevision]=useState(0);
 const current=useRef<StarterState|null>(null),mounted=useRef(false),queue=useRef<Promise<void>>(Promise.resolve()),loaded=useRef(false);
 useEffect(()=>{
  mounted.current=true;loaded.current=false;setReady(false);setError('');
  let active=true;
  void AsyncStorage.getItem(key).then(raw=>{
   if(!active)return;
   const restored=decodeStarter(raw);current.current=restored;setState(restored);loaded.current=true;setReady(true);
  }).catch(()=>{if(active)setError('Could not open the saved starter plan. Nothing was overwritten.');});
  return()=>{active=false;mounted.current=false;loaded.current=false;};
 },[key,revision]);
 const save=useCallback(async(value:StarterState,expectedStage?:StarterState['stage']|null)=>{
  if(!loaded.current)return false;
  const operation=queue.current.then(async()=>{
   if(!mounted.current||!loaded.current)return false;
   if(expectedStage!==undefined&&(current.current?.stage??null)!==expectedStage)return false;
   try{
    // Validate the exact bytes before replacing a previous recovery receipt.
    const raw=JSON.stringify(value);decodeStarter(raw);
    await AsyncStorage.setItem(key,raw);
    current.current=value;
    if(mounted.current){setState(value);setError('');}
    return true;
   }catch{if(mounted.current)setError('Could not save your starter plan on this device. Retry before continuing.');return false;}
  });
  queue.current=operation.then(()=>{},()=>{});
  return operation;
 },[key]);
 const invite=useCallback(async(today:string)=>{
  if(current.current)return true;
  return save(emptyStarter(today),null);
 },[save]);
 return {state,ready,error,save,invite,reload:()=>setRevision(v=>v+1)};
}
