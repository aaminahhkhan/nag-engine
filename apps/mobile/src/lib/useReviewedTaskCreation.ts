import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {decodeReviewedTaskCreation,validReviewedTaskCreation,type ReviewedTaskCreation,type ReviewedTaskCreationOutcome,type CreationPrivateResult} from '@foundation/core';
import AsyncStorage from './accountStorage';

const webLock=<T,>(key:string,work:()=>Promise<T>)=>Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,work):work();
type Options={status?:(request:ReviewedTaskCreation)=>Promise<ReviewedTaskCreationOutcome|null>;cancel?:(request:ReviewedTaskCreation)=>Promise<ReviewedTaskCreationOutcome|null>;
 verify?:(request:ReviewedTaskCreation,phase:'first'|'retry')=>Promise<CreationPrivateResult|null>;conflictMessage?:(request:ReviewedTaskCreation)=>string|undefined;today?:string;zone?:string};
export function useReviewedTaskCreation(owner:string|undefined,submit?: (request:ReviewedTaskCreation)=>Promise<ReviewedTaskCreationOutcome|null>,options:Options={}){
 const latest=useRef(options);latest.current=options;
 const [conflict,setConflict]=useState<{kind:'private'|'remote';request:ReviewedTaskCreation;message?:string;ackToken?:string}|null>(null);
 const [cancelReview,setCancelReview]=useState(false);
 const key=owner?'@lifequest/task-creation-review/v1/'+owner:null;
 const [ready,setReady]=useState(!key),[pending,setPending]=useState<ReviewedTaskCreation|null>(null);
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0);
 const mounted=useRef<string|null>(null),locked=useRef(false),rawBytes=useRef<string|null>(null);
 const [damaged,setDamaged]=useState(false),[discard,setDiscard]=useState(false);
 useEffect(()=>{
  let active=true;mounted.current=key;setPending(null);setNotice('');setReady(!key);setDamaged(false);setDiscard(false);setConflict(null);setCancelReview(false);rawBytes.current=null;
  if(key&&owner)void AsyncStorage.getItem(key).then(raw=>{
   if(!active)return;
   rawBytes.current=raw;const saved=decodeReviewedTaskCreation(raw,owner);
   if(raw!==null&&!saved){setDamaged(true);setNotice('The saved task recovery could not be read. Nothing was sent.');return;}
   setPending(saved);setReady(true);
  }).catch(()=>{if(active)setNotice('Could not open task recovery. Nothing was sent.');});
  return()=>{active=false;mounted.current=null;};
 },[key,owner,reload]);
 async function confirm(request:ReviewedTaskCreation,cancel=false){
  if(!owner||!key||!submit||!ready||locked.current||mounted.current!==key||!validReviewedTaskCreation(request,owner))return false;
  const guard=()=>mounted.current===key,bytes=JSON.stringify(request);
  if(pending&&JSON.stringify(pending)!==bytes)return false;
  locked.current=true;setBusy(true);setNotice('');setConflict(null);setCancelReview(false);
  try{
   return await webLock(key,async()=>{
    if(!guard())return false;
    if(!pending){
     if(cancel)return false;
     const privateReview=await latest.current.verify?.(request,'first');
     if(!guard())return false;
     if(privateReview){if(privateReview.kind==='conflict')setConflict({kind:'private',request,message:privateReview.message,ackToken:privateReview.ackToken});else setNotice(privateReview.message);return false;}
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
    let result:ReviewedTaskCreationOutcome|null=null;
    if(cancel){
     result=await latest.current.cancel?.(request).catch(()=>null)??null;
    }else{
     if(pending&&latest.current.status){
      result=await latest.current.status(request).catch(()=>null);
      if(!guard())return false;
      if(result===null){setNotice('Could not check the earlier task save. Retry when connected.');return false;}
     }
     if(result===null||result==='none'){
      if(request.day===latest.current.today&&request.zone===latest.current.zone){
       const privateReview=await latest.current.verify?.(request,pending?'retry':'first');
       if(!guard())return false;
       if(privateReview){setNotice(privateReview.message+' Close the unsaved review or retry after checking it.');return false;}
      }
      if(!guard()||await AsyncStorage.getItem(key)!==exact){if(guard()){setReady(false);setNotice('The saved task review changed. Reload before saving.');}return false;}
      result=await submit(request).catch(()=>null);
     }
    }
    if(!guard())return false;
    if(!result||result==='none'){setNotice('The save was not confirmed. Retry this exact task; it will not be added twice.');return false;}
    if(!await AsyncStorage.compareAndRemoveItem(key,exact,guard)){
     if(guard()){setNotice('The response arrived, but the local recovery remains. Retry to confirm it.');}
     return false;
    }
    if(!guard())return false;
    rawBytes.current=null;setPending(null);
    if(result==='saved')return true;
    if(result==='conflict'&&!cancel){setConflict({kind:'remote',request,message:latest.current.conflictMessage?.(request)});return false;}
    if(result==='cancelled'||result==='conflict'&&cancel){setNotice('The unsaved task review was closed. No task was added.');return false;}
    setReady(true);setNotice(result==='duplicate'?'That learning step already has a saved entry or routine on this date. Choose another day. No new task was added.':result==='series_changed'?'This routine changed. Close the form, refresh Agenda, and try again.':result==='calendar_changed'?'Your calendar changed. Close the form and review the new date.':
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
 return {ready,pending,notice,busy,confirm,damaged,discard,discardDamaged,conflict,clearConflict:()=>setConflict(null),cancelReview,setCancelReview,reload:()=>{if(!locked.current)setReload(n=>n+1)}};
}
