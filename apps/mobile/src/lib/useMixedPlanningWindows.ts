import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {decodeMixedPlanningWindows,validMixedPlanningWindows,type MixedPlanningWindow} from '@foundation/core';
import storage from './accountStorage';

/** Exact account-local saved availability only. The actual remote task receipt
 * and local study plan remain independent authoritative sources. */
export function useMixedPlanningWindows(owner:string){
 const key='@lifequest/mixed-planning-windows/v1/'+owner;
 const [windows,setWindows]=useState<MixedPlanningWindow[]>([]),[ready,setReady]=useState(false),[error,setError]=useState(''),[saving,setSaving]=useState(false),[damaged,setDamaged]=useState(false),[retry,setRetry]=useState(0);
 const generation=useRef(0),raw=useRef<string|null>(null),opened=useRef(false),locked=useRef(false);
 const invalidate=useCallback(()=>{generation.current++;opened.current=false;locked.current=false;setReady(false);setSaving(false);setDamaged(false);setWindows([]);setError('Saved planning windows changed or could not be checked. Reload them before continuing.');},[]);
 useEffect(()=>{
  const token=++generation.current;opened.current=false;locked.current=false;setSaving(false);setReady(false);setError('');setDamaged(false);setWindows([]);
  void storage.getItem(key).then(bytes=>{
   if(generation.current!==token)return;
   raw.current=bytes;
   try{const saved=decodeMixedPlanningWindows(bytes,owner);opened.current=true;setWindows(saved);setReady(true);}catch{setDamaged(true);setError('Saved planning windows are unreadable. Nothing was overwritten.');}
  }).catch(()=>{if(generation.current===token)setError('Could not open saved planning windows. Nothing was overwritten.');});
  return()=>{generation.current++;opened.current=false;};
 },[key,owner,retry]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const peer=(event:StorageEvent)=>{if(event.key===key||event.key===null)invalidate();};
  window.addEventListener('storage',peer);return()=>window.removeEventListener('storage',peer);
 },[key,invalidate]);
 const verify=useCallback(async(expected:MixedPlanningWindow)=>{
  const token=generation.current;
  if(!ready||!opened.current||locked.current)return false;
  try{
   const bytes=await storage.getItem(key);
   if(token!==generation.current||!opened.current||locked.current)return false;
   if(bytes!==raw.current){invalidate();return false;}
   const stored=decodeMixedPlanningWindows(bytes,owner);
   return stored.some(row=>row.id===expected.id&&JSON.stringify(row)===JSON.stringify(expected));
  }catch{if(token===generation.current)invalidate();return false;}
 },[ready,key,owner,invalidate]);
 const write=useCallback(async(next:MixedPlanningWindow[],expectedWindows:readonly MixedPlanningWindow[],guard:()=>boolean=()=>true)=>{
  if(!ready||!opened.current||locked.current||!guard()||!validMixedPlanningWindows(next,owner))return false;
  const token=generation.current;locked.current=true;setSaving(true);setError('');
  const current=()=>token===generation.current&&opened.current&&guard();
  try{
   const expected=raw.current;
   if(JSON.stringify(decodeMixedPlanningWindows(expected,owner))!==JSON.stringify(expectedWindows))return false;
   const bytes=next.length?JSON.stringify({version:1,windows:next}):null;
   const commit=()=>bytes===null?(expected===null?Promise.resolve(current()):storage.compareAndRemoveItem(key,expected,current)):storage.compareAndSetItem(key,expected,bytes,current);
   const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
   if(!current())return false;
   if(!ok){invalidate();return false;}
   raw.current=bytes;setWindows(next);return true;
  }catch{if(current())setError('Could not save this planning window. The previous saved copy remains.');return false;}
  finally{if(token===generation.current){locked.current=false;setSaving(false);}}
 },[ready,key,owner,invalidate]);
 const discardDamaged=useCallback(async(guard:()=>boolean)=>{
  if(!damaged||raw.current===null||locked.current||!guard())return false;
  const token=generation.current,expected=raw.current;locked.current=true;setSaving(true);
  const current=()=>generation.current===token&&guard();
  try{
   const commit=()=>storage.compareAndRemoveItem(key,expected,current);
   const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
   if(!current())return false;
   if(!ok){invalidate();return false;}
   raw.current=null;opened.current=true;setDamaged(false);setError('');setWindows([]);setReady(true);return true;
  }catch{if(current())setError('Could not remove the exact unreadable copy. Nothing was changed.');return false;}
  finally{if(generation.current===token){locked.current=false;setSaving(false);}}
 },[damaged,key,invalidate]);
 return {windows:ready?windows:[],ready,error,saving,damaged,write,verify,discardDamaged,retry:()=>setRetry(n=>n+1)};
}
