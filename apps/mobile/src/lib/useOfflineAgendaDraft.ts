import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {decodeOfflineAgendaDraft,validOfflineAgendaDraft,type OfflineAgendaDraft} from '@foundation/core';
import storage from './accountStorage';

/** One bounded, exact account-local queue. Other windows cannot overwrite a
 * saved draft or replace an uncertain request while recovering it. */
export function useOfflineAgendaDraft(owner:string){
 const key='@lifequest/offline-agenda-draft/v1/'+owner;
 const [record,setRecord]=useState<OfflineAgendaDraft|null>(null),[ready,setReady]=useState(false),[error,setError]=useState(''),[saving,setSaving]=useState(false),[reload,setReload]=useState(0);
 const generation=useRef(0),raw=useRef<string|null>(null),opened=useRef(false),lock=useRef(false);
 const invalidate=useCallback(()=>{generation.current++;opened.current=false;lock.current=false;setReady(false);setSaving(false);setRecord(null);setError('Saved task drafts changed in another window. Reload before editing.');},[]);
 useEffect(()=>{
  const token=++generation.current;opened.current=false;lock.current=false;setSaving(false);setReady(false);setError('');setRecord(null);
  void storage.getItem(key).then(bytes=>{
   if(token!==generation.current)return;
   const saved=decodeOfflineAgendaDraft(bytes,owner);raw.current=bytes;opened.current=true;setRecord(saved);setReady(true);
  }).catch(()=>{if(token===generation.current)setError('Could not open saved offline drafts. Nothing was overwritten.');});
  return()=>{++generation.current;opened.current=false;};
 },[key,owner,reload]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const peer=(e:StorageEvent)=>{if(e.key===key||e.key===null)invalidate();};
  window.addEventListener('storage',peer);return()=>window.removeEventListener('storage',peer);
 },[key,invalidate]);
 const verifyExact=useCallback(async(id:string)=>{
  const token=generation.current;
  if(!ready||!opened.current||lock.current)return false;
  try{
   const bytes=await storage.getItem(key);
   if(token!==generation.current||!opened.current||lock.current)return false;
   if(bytes!==raw.current){invalidate();return false;}
   const confirmed=decodeOfflineAgendaDraft(bytes,owner);
   return confirmed?.batch.id===id&&confirmed.stage==='uncertain';
  }catch{if(token===generation.current)invalidate();return false;}
 },[key,owner,ready,invalidate]);
 const write=useCallback(async(next:OfflineAgendaDraft|null,guard:()=>boolean=()=>true,expectedId?:string)=>{
  if(!ready||!opened.current||lock.current||!guard()||next!==null&&!validOfflineAgendaDraft(next,owner))return false;
  const token=generation.current;lock.current=true;setSaving(true);setError('');
  const current=()=>token===generation.current&&opened.current&&guard();
  try{
   const expected=raw.current,bytes=next===null?null:JSON.stringify(next);
   if(expectedId&&decodeOfflineAgendaDraft(expected,owner)?.batch.id!==expectedId)return false;
   const commit=()=>bytes===null?(expected===null?Promise.resolve(current()):storage.compareAndRemoveItem(key,expected,current)):
    storage.compareAndSetItem(key,expected,bytes,current);
   const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
   if(!current())return false;
   if(!ok){invalidate();return false;}
   raw.current=bytes;setRecord(next);return true;
  }catch{if(current())setError('Could not save the offline review. Your previous saved copy remains.');return false;}
  finally{if(token===generation.current){lock.current=false;setSaving(false);}}
 },[ready,key,owner,invalidate]);
 return {record:ready?record:null,ready,error,saving,write,verifyExact,retry:()=>setReload(v=>v+1)};
}
