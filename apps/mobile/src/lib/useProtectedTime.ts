import {useCallback,useEffect,useRef,useState} from 'react';
import AsyncStorage from './accountStorage';
import {decodeProtectedTimes,validProtectedTime,type ProtectedTime} from '@foundation/core';
export function useProtectedTime(owner:string){
 const key='@lifequest/protected-time/v1/'+owner;
 const [rows,setRows]=useState<ProtectedTime[]>([]),[ready,setReady]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const current=useRef<ProtectedTime[]>([]),lock=useRef(false),live=useRef(true);
 const [retry,setRetry]=useState(0);
 useEffect(()=>{live.current=true;let active=true;setReady(false);setError('');
  void AsyncStorage.getItem(key).then(raw=>{
   if(!active)return;const decoded=decodeProtectedTimes(raw);current.current=decoded;setRows(decoded);setReady(true);
  }).catch(()=>{if(active)setError('Protected time could not load. Saved records have not been overwritten.');});
  return()=>{active=false;live.current=false;};
 },[key,retry]);
 const write=useCallback(async(change:(rows:ProtectedTime[])=>ProtectedTime[])=>{
  if(!ready||lock.current)return false;
  lock.current=true;setSaving(true);setError('');
  try{
   const next=change(current.current);
   if(next.length>500||!next.every(validProtectedTime)||new Set(next.map(row=>row.id)).size!==next.length)throw Error('Invalid protected time');
   await AsyncStorage.setItem(key,JSON.stringify({version:1,entries:next}));
   current.current=next;if(live.current)setRows(next);return true;
  }catch{if(live.current)setError('Could not save protected time. Your previous entries remain.');return false;}
  finally{lock.current=false;if(live.current)setSaving(false);}
 },[key,ready]);
 return {rows,ready,saving,error,write,retry:()=>setRetry(x=>x+1)};
}
