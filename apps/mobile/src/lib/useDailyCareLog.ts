import {useCallback,useEffect,useRef,useState} from 'react';
import AsyncStorage from './accountStorage';
import {careEntriesValid,decodeDailyCare,type CareEntry} from '@foundation/core';
export function useDailyCareLog(owner:string){
 const key='@lifequest/daily-care/v1/'+owner;
 const [entries,setEntries]=useState<CareEntry[]>([]),[ready,setReady]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 const current=useRef<CareEntry[]>([]),lock=useRef(false),activeKey=useRef('');
 useEffect(()=>{
   let active=true;activeKey.current=key;setReady(false);setError('');
   void AsyncStorage.getItem(key).then(raw=>{
     if(!active)return;
     const rows=decodeDailyCare(raw);current.current=rows;setEntries(rows);setReady(true);
   }).catch(()=>{if(active)setError('Daily care records could not load. Your saved data has not been overwritten.');});
   return()=>{active=false;if(activeKey.current===key)activeKey.current='';};
 },[key,attempt]);
 const write=useCallback(async(change:(rows:readonly CareEntry[])=>CareEntry[])=>{
   if(!ready||lock.current||activeKey.current!==key)return false;
   lock.current=true;setSaving(true);setError('');
   try{
     const next=change(current.current);
     if(!careEntriesValid(next))throw Error('Invalid or overlapping care record');
     await AsyncStorage.setItem(key,JSON.stringify({version:1,entries:next}));
     if(activeKey.current===key){current.current=next;setEntries(next);}
     return true;
   }catch{if(activeKey.current===key)setError('Could not save daily care. Your previous records remain.');return false;}
   finally{lock.current=false;if(activeKey.current===key)setSaving(false);}
 },[key,ready]);
 return {entries,ready,saving,error,write,retry:()=>setAttempt(v=>v+1)};
}
