import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import AsyncStorage from './accountStorage';
import {careEntriesValid,decodeDailyCare,type CareEntry} from '@foundation/core';

/** Account-private exact local writes. A second tab must not erase a care
 * entry even if its original editor was opened before the other tab saved. */
export function useDailyCareLog(owner:string){
 const key='@lifequest/daily-care/v1/'+owner;
 const [entries,setEntries]=useState<CareEntry[]>([]),[ready,setReady]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 const current=useRef<CareEntry[]>([]),lock=useRef(false),activeKey=useRef<string|null>(null),rawBytes=useRef<string|null>(null),generation=useRef(0);
 const invalidate=useCallback(()=>{
   ++generation.current;activeKey.current=null;lock.current=false;setReady(false);setSaving(false);setEntries([]);
   setError('Daily care records changed. Reload before making changes. Nothing was overwritten.');
 },[]);
 useEffect(()=>{
   let active=true;const v=++generation.current;activeKey.current=null;lock.current=false;setReady(false);setSaving(false);setError('');setEntries([]);
   const valid=()=>active&&generation.current===v;
   void AsyncStorage.getItem(key).then(raw=>{
     if(!valid())return;
     const rows=decodeDailyCare(raw);rawBytes.current=raw;current.current=rows;activeKey.current=key;setEntries(rows);setReady(true);
   }).catch(()=>{if(valid())setError('Daily care records could not load. Your saved data has not been overwritten.');});
   return()=>{active=false;++generation.current;activeKey.current=null;};
 },[key,attempt]);
 useEffect(()=>{
   if(Platform.OS!=='web'||typeof window==='undefined')return;
   const peer=(event:StorageEvent)=>{if(event.key===key||event.key===null)invalidate();};
   window.addEventListener('storage',peer);return()=>window.removeEventListener('storage',peer);
 },[key,invalidate]);
 const write=useCallback(async(change:(rows:readonly CareEntry[])=>CareEntry[],guard:()=>boolean=()=>true)=>{
   if(!ready||lock.current||activeKey.current!==key||!guard())return false;
   const v=generation.current;
   const valid=()=>generation.current===v&&activeKey.current===key;
   lock.current=true;setSaving(true);setError('');
   try{
     const next=change(current.current);
     if(!careEntriesValid(next))throw Error('Invalid or overlapping care record');
     const bytes=JSON.stringify({version:1,entries:next});
     const commit=()=>AsyncStorage.compareAndSetItem(key,rawBytes.current,bytes,()=>valid()&&guard());
     const saved=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
     if(!valid())return false;
     if(!saved){if(!guard()){setError('The private review expired. Open a fresh review. Nothing was overwritten.');return false;}invalidate();return false;}
     rawBytes.current=bytes;current.current=next;setEntries(next);return true;
   }catch{if(valid())setError('Could not save daily care. Your previous records remain.');return false;}
   finally{if(valid()){lock.current=false;setSaving(false);}}
 },[key,ready,invalidate]);
 const inScope=ready&&activeKey.current===key;
 return {entries:inScope?entries:[],ready:inScope,saving,error,write,clearExpiredReview:()=>setError(message=>message==='The private review expired. Open a fresh review. Nothing was overwritten.'?'':message),retry:()=>setAttempt(v=>v+1)};
}
