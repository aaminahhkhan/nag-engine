import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {encodeQuietPause,makeQuietPause,quietPausePhase,quietPauseRemaining,readQuietPause,type QuietPauseMinutes,type QuietPauseRecord} from '@foundation/core';
import storage from './accountStorage';

type Opened={key:string;raw:string|null;record:QuietPauseRecord|null;valid:boolean};
/** The same exact owner storage/compare-and-set queue used by private planner
 * settings. No Supabase write, alert permission, phone queue or reward call. */
export function useInAppQuietPause(owner:string){
 const key='@lifequest/in-app-quiet-pause/v1/'+owner;
 const [opened,setOpened]=useState<Opened|null>(null),[error,setError]=useState(''),[retry,setRetry]=useState(0),[saving,setSaving]=useState(false),[now,setNow]=useState(Date.now);
 const token=useRef(0),locked=useRef(false);
 const current=opened?.key===key?opened:null;
 const phase=current?.valid?quietPausePhase(current.record,now):'unavailable';
 useEffect(()=>{
  const id=++token.current;setOpened(null);setError('');locked.current=false;setSaving(false);setNow(Date.now());
  void storage.getItem(key).then(raw=>{
   if(id!==token.current)return;
   try{setOpened({key,raw,record:readQuietPause(raw,owner),valid:true});}
   catch{setOpened({key,raw,record:null,valid:false});setError('Saved quiet break could not be checked. You can reset it or check again.');}
  }).catch(()=>{if(id===token.current)setError('Could not read your quiet break. Check again.');});
  return()=>{++token.current;};
 },[key,owner,retry]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const changed=(event:StorageEvent)=>{if(event.key===key||event.key===null){++token.current;setOpened(null);setRetry(n=>n+1);}};
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
 },[key]);
 useEffect(()=>{
  const update=()=>setNow(Date.now());
  const sub=AppState.addEventListener('change',s=>{if(s==='active')update();});
  const focus=()=>update();
  if(Platform.OS==='web'&&typeof window!=='undefined')window.addEventListener('focus',focus);
  return()=>{sub.remove();if(Platform.OS==='web'&&typeof window!=='undefined')window.removeEventListener('focus',focus);};
 },[]);
 // Exact expiry when foreground; a coarse countdown only while a pause
 // is active. Foreground/reload re-evaluate the real absolute wall clock.
 useEffect(()=>{
  if(phase!=='active'||!current?.record)return;
  const timer=setTimeout(()=>setNow(Date.now()),Math.max(1,current.record.until-Date.now()));
  const tick=setInterval(()=>setNow(Date.now()),15_000);
  return()=>{clearTimeout(timer);clearInterval(tick);};
 },[phase,current?.record?.until]);
 const change=useCallback(async(minutes:QuietPauseMinutes|null)=>{
  if(!current||locked.current||minutes!==null&&!current.valid)return false;
  const timestamp=Date.now(),next=minutes===null?null:makeQuietPause(owner,minutes,timestamp);
  if(minutes!==null&&!next)return false;
  const id=token.current;locked.current=true;setSaving(true);setError('');
  try{
   const bytes=encodeQuietPause(owner,next),guard=()=>id===token.current;
   const commit=()=>storage.compareAndSetItem(key,current.raw,bytes,guard);
   const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
   if(!guard())return false;
   if(!ok){setOpened(null);setError('Your quiet break changed. Check again before changing it.');return false;}
   setNow(Date.now());setOpened({key,raw:bytes,record:next,valid:true});return true;
  }catch{if(id===token.current)setError('Could not save your quiet break. Your previous setting is kept.');return false;}
  finally{if(id===token.current){locked.current=false;setSaving(false);}}
 },[current,key,owner]);
 // An unknown local preference is a temporary silence rather than a
 // surprise prompt while the owner is opening or recovering preferences.
 return {phase,ready:!!current?.valid,canReset:!!current&&!current.valid,saving,error,
  remaining:quietPauseRemaining(current?.record??null,now),
  suppress:!current?.valid||phase==='clock-changed'||phase==='active'||saving,
  change,reload:()=>setRetry(n=>n+1)};
}
