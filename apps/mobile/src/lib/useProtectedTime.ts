import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import storage from './accountStorage';
import {decodeProtectedTimes,validProtectedTime,type ProtectedTime} from '@foundation/core';
export function useProtectedTime(owner:string){
 const key='@lifequest/protected-time/v1/'+owner;
 const [rows,setRows]=useState<ProtectedTime[]>([]),[opened,setOpened]=useState<string|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const current=useRef<ProtectedTime[]>([]),rawBytes=useRef<string|null>(null),lock=useRef(false),generation=useRef(0),openedKey=useRef<string|null>(null);
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  const id=++generation.current;openedKey.current=null;setOpened(null);setRows([]);setError('');lock.current=false;setSaving(false);
  void storage.getItem(key).then(raw=>{
   if(id!==generation.current)return;const decoded=decodeProtectedTimes(raw);current.current=decoded;rawBytes.current=raw;openedKey.current=key;setRows(decoded);setOpened(key);
  }).catch(()=>{if(id===generation.current)setError('Protected time could not load. Saved records have not been overwritten.');});
  return()=>{++generation.current;openedKey.current=null;};
 },[key,retry]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const otherWindow=(event:StorageEvent)=>{if(event.key===key||event.key===null){
   ++generation.current;openedKey.current=null;setOpened(null);setRows([]);setError('Protected time changed in another window. Reload before making changes.');
  }};
  window.addEventListener('storage',otherWindow);return()=>window.removeEventListener('storage',otherWindow);
 },[key]);
 const ready=opened===key;
 const write=useCallback(async(change:(rows:ProtectedTime[])=>ProtectedTime[],guard:()=>boolean=()=>true)=>{
  if(!ready||openedKey.current!==key||lock.current||!guard())return false;
  const id=generation.current;lock.current=true;setSaving(true);setError('');
  const isCurrent=()=>id===generation.current&&openedKey.current===key&&guard();
  try{
   const next=change(current.current);
   if(next===current.current)return true;
   if(next.length>500||!next.every(validProtectedTime)||new Set(next.map(row=>row.id)).size!==next.length)throw Error('Invalid protected time');
   const bytes=JSON.stringify({version:1,entries:next});
   const commit=()=>storage.compareAndSetItem(key,rawBytes.current,bytes,isCurrent);
   const saved=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
   if(!isCurrent())return false;
   if(!saved){openedKey.current=null;setOpened(null);setError('Protected time changed. Reload before editing; no saved windows were overwritten.');return false;}
   current.current=next;rawBytes.current=bytes;setRows(next);return true;
  }catch{if(isCurrent())setError('Could not save protected time. Your previous entries remain.');return false;}
  finally{if(id===generation.current){lock.current=false;setSaving(false);}}
 },[key,ready]);
 const verifyCurrent=useCallback(async(expected:ProtectedTime[])=>{
  const id=generation.current;
  if(!ready||openedKey.current!==key||lock.current||current.current!==expected)return false;
  const currentRead=()=>id===generation.current&&openedKey.current===key&&!lock.current&&current.current===expected;
  try{
   const bytes=await storage.getItem(key);
   if(!currentRead())return false;
   if(bytes===rawBytes.current)return true;
  }catch{if(!currentRead())return false;}
  if(currentRead()){openedKey.current=null;setOpened(null);setError('Protected time changed or could not be checked. Reload before planning.');}
  return false;
 },[key,ready]);
 return {rows:ready?rows:[],ready,saving,error,write,verifyCurrent,retry:()=>setRetry(x=>x+1)};
}
