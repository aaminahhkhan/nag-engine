import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {readAgendaReadback,validAgendaReadback,type AgendaReadback} from '@foundation/core';
import storage from './accountStorage';

/** Derived cached read, independent from canonical account state. */
export function useAgendaReadback(owner:string){
 const key='@lifequest/agenda-readback/v1/'+owner;
 const [snapshot,setSnapshot]=useState<AgendaReadback|null>(null);
 const live=useRef(false);
 useEffect(()=>{
  live.current=true;let current=true;setSnapshot(null);
  const read=()=>void storage.getItem(key).then(raw=>{if(current){const value=readAgendaReadback(raw,owner);setSnapshot(previous=>previous&&value&&Date.parse(previous.confirmedAt)>Date.parse(value.confirmedAt)?previous:value);}}).catch(()=>{if(current)setSnapshot(null);});
  read();
  const peer=(event:StorageEvent)=>{if(event.key===key||event.key===null)read();};
  if(Platform.OS==='web'&&typeof window!=='undefined')window.addEventListener('storage',peer);
  return()=>{current=false;live.current=false;if(Platform.OS==='web'&&typeof window!=='undefined')window.removeEventListener('storage',peer);};
 },[owner,key]);
 const persist=useCallback(async(value:AgendaReadback,stillCurrent:()=>boolean)=>{
  if(!validAgendaReadback(value,owner)||!stillCurrent())return;
  const guard=()=>live.current&&stillCurrent();
  try{
   const commit=async()=>{
    if(!guard())return;
    const raw=await storage.getItem(key);
    const previous=readAgendaReadback(raw,owner);
    if(previous&&Date.parse(previous.confirmedAt)>Date.parse(value.confirmedAt)){if(guard())setSnapshot(previous);return;}
    if(await storage.compareAndSetItem(key,raw,JSON.stringify(value),guard)&&guard())setSnapshot(value);
   };
   if(Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks)await navigator.locks.request('lifequest:'+key,commit);
   else await commit();
  }catch{/* Live Agenda remains valid even when derived device storage is unavailable. */}
 },[key,owner]);
 return {snapshot:snapshot?.owner===owner?snapshot:null,persist};
}
