import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {decodeReviewedTaskCreation,validReviewedTaskCreation,type ReviewedTaskCreation,type ReviewedTaskCreationOutcome} from '@foundation/core';
import AsyncStorage from './accountStorage';

const webLock=<T,>(key:string,work:()=>Promise<T>)=>Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,work):work();
export function useReviewedTaskCreation(owner:string|undefined,submit?: (request:ReviewedTaskCreation)=>Promise<ReviewedTaskCreationOutcome|null>){
 const key=owner?'@lifequest/task-creation-review/v1/'+owner:null;
 const [ready,setReady]=useState(!key),[pending,setPending]=useState<ReviewedTaskCreation|null>(null);
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0);
 const mounted=useRef<string|null>(null),locked=useRef(false),rawBytes=useRef<string|null>(null);
 const [damaged,setDamaged]=useState(false),[discard,setDiscard]=useState(false);
 useEffect(()=>{
  let active=true;mounted.current=key;setPending(null);setNotice('');setReady(!key);setDamaged(false);setDiscard(false);rawBytes.current=null;
  if(key&&owner)void AsyncStorage.getItem(key).then(raw=>{
   if(!active)return;
   rawBytes.current=raw;const saved=decodeReviewedTaskCreation(raw,owner);
   if(raw!==null&&!saved){setDamaged(true);setNotice('The saved task recovery could not be read. Nothing was sent.');return;}
   setPending(saved);setReady(true);
  }).catch(()=>{if(active)setNotice('Could not open task recovery. Nothing was sent.');});
  return()=>{active=false;mounted.current=null;};
 },[key,owner,reload]);
 async function confirm(request:ReviewedTaskCreation){
  if(!owner||!key||!submit||!ready||locked.current||mounted.current!==key||!validReviewedTaskCreation(request,owner))return false;
  const guard=()=>mounted.current===key,bytes=JSON.stringify(request);
  if(pending&&JSON.stringify(pending)!==bytes)return false;
  locked.current=true;setBusy(true);setNotice('');
  try{
   return await webLock(key,async()=>{
    if(!guard())return false;
    if(!pending){
     if(!await AsyncStorage.compareAndSetItem(key,null,bytes,guard)){
      if(guard()){setReady(false);setNotice('Another task recovery is waiting. Reload before saving.');}
      return false;
     }
     if(!guard())return false;
     rawBytes.current=bytes;setPending(request);
    }
    const exact=rawBytes.current;
    if(!guard()||exact===null||await AsyncStorage.getItem(key)!==exact){
     if(guard()){setReady(false);setNotice('The saved task review changed. Reload before saving.');}
     return false;
    }
    const result=await submit(request).catch(()=>null);
    if(!guard())return false;
    if(!result){setNotice('The save was not confirmed. Retry this exact task; it will not be added twice.');return false;}
    if(!await AsyncStorage.compareAndRemoveItem(key,exact,guard)){
     if(guard()){setNotice('The response arrived, but the local recovery remains. Retry to confirm it.');}
     return false;
    }
    if(!guard())return false;
    rawBytes.current=null;setPending(null);
    if(result==='saved')return true;
    setReady(true);setNotice(result==='calendar_changed'?'Your calendar changed. Close the form and review the new date.':
      result==='day_closed'?'This day is closed. No task was added.':result==='date_unavailable'?'Choose a date from today through the next 365 days.':'That reminder clock has passed or is unavailable in your time zone. Choose another time.');
    return false;
   });
  }catch{
   if(guard()){setNotice('Could not confirm the save. Reload task recovery before trying again.');setReady(false);}
   return false;
  }finally{locked.current=false;if(guard())setBusy(false);}
 }
 async function discardDamaged(){
  if(!key||!damaged||locked.current||rawBytes.current===null||mounted.current!==key)return;
  if(!discard){setDiscard(true);setNotice('This damaged save may already have created a task. Check Agenda first. Removing the recovery copy does not delete a saved task.');return;}
  const expected=rawBytes.current,guard=()=>mounted.current===key;
  locked.current=true;setBusy(true);
  try{
   const ok=await webLock(key,()=>AsyncStorage.compareAndRemoveItem(key,expected,guard));
   if(!guard())return;
   if(ok){rawBytes.current=null;setDamaged(false);setDiscard(false);setReady(true);setNotice('Damaged local recovery closed. Saved tasks were left unchanged.');}
   else{setNotice('Recovery changed. Reload before removing it.');setDamaged(false);setDiscard(false);}
  }catch{if(guard())setNotice('Could not remove the damaged copy. It was kept.');}
  finally{locked.current=false;if(guard())setBusy(false);}
 }
 return {ready,pending,notice,busy,confirm,damaged,discard,discardDamaged,reload:()=>{if(!locked.current)setReload(n=>n+1)}};
}
