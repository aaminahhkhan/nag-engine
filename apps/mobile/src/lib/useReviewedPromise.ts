import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import {decodeReviewedPromise,type ReviewedPromiseRequest,type ReviewedPromiseReceipt} from '@foundation/core';
import AsyncStorage from './accountStorage';

const webLock=<T,>(key:string,work:()=>Promise<T>)=>Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,work):work();
export function useReviewedPromise(owner:string,onSubmit:(request:ReviewedPromiseRequest)=>Promise<ReviewedPromiseReceipt|null>){
 const key='@lifequest/promise-creation-review/v1/'+owner;
 const [frozen,setFrozen]=useState<ReviewedPromiseRequest|null>(null),[review,setReview]=useState<ReviewedPromiseRequest|null>(null);
 const [ready,setReady]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[discardReview,setDiscardReview]=useState(false),[retry,setRetry]=useState(0);
 const lock=useRef(false),mounted=useRef(false),stateKey=useRef<string|null>(null);
 useEffect(()=>{
  let active=true;mounted.current=true;stateKey.current=null;setReady(false);setFrozen(null);setReview(null);setNotice('');
  void AsyncStorage.getItem(key).then(raw=>{
   if(!active)return;const saved=decodeReviewedPromise(raw,owner);
   setFrozen(saved);setReview(saved);stateKey.current=key;setReady(true);
  }).catch(()=>{if(active)setNotice('Could not open the saved promise review. Your previous draft was left untouched.');});
  return()=>{active=false;mounted.current=false;stateKey.current=null};
 },[key,owner,retry]);
 const start=(request:ReviewedPromiseRequest)=>{
  if(!ready||lock.current||review||request.owner!==owner)return false;
  setNotice('');setDiscardReview(false);setReview(request);return true;
 };
 const clearAfter=useCallback((request:ReviewedPromiseRequest,guard:()=>boolean)=>webLock(key,()=>AsyncStorage.compareAndRemoveItem(key,JSON.stringify(request),guard)),[key]);
 async function confirm(){
  if(!review||!ready||lock.current||stateKey.current!==key)return 'none';
  const request=review;const guard=()=>mounted.current&&stateKey.current===key;
  lock.current=true;setBusy(true);setNotice('');setDiscardReview(false);
  try{
   if(!frozen){
    try{
     const ok=await webLock(key,()=>AsyncStorage.compareAndSetItem(key,null,JSON.stringify(request),guard));
     if(!ok){if(guard())setNotice('Another saved promise review is waiting. Reload it before sending anything.');return 'none';}
    }catch{if(guard())setNotice('Could not save a recovery copy. Nothing was sent.');return 'none';}
    if(!guard())return 'none';
    setFrozen(request);
   }
   const execution=await webLock(key,async()=>{
    // A compatible tab may have closed or replaced the recovery copy since
    // the first read. Do not send a stale review. Keep the same document lock
    // through the server response and compare-remove.
    if(!guard()||await AsyncStorage.getItem(key)!==JSON.stringify(request))return {result:null,cleared:false,changed:true};
    const result=await onSubmit(request).catch(()=>null);
    if(!result||!guard())return {result,cleared:false,changed:false};
    let cleared=false;try{cleared=await AsyncStorage.compareAndRemoveItem(key,JSON.stringify(request),guard)}catch{}
    return {result,cleared,changed:false};
   }).catch(()=>({result:null,cleared:false,changed:false}));
   if(!guard())return 'none';
   if(execution.changed){setNotice('The saved promise review changed. Reload it before sending anything.');return 'none';}
   const {result,cleared}=execution;
   if(!result){setNotice('Could not confirm this promise. Retry the same review safely, or check your active promises.');return 'none';}
   if(!cleared){setNotice('The response was received but the recovery copy could not be removed. Retry the same review to confirm it.');return 'none';}
   setFrozen(null);setReview(null);
   if(result.kind==='saved'){setNotice('Promise saved.');return 'saved';}
   setNotice(result.reason==='calendar_changed'?'Your profile day or time zone changed. Review the promise again.':result.reason==='deadline_unavailable'?'That deadline has passed or cannot be resolved for this task. Choose another clock.':result.reason==='target_changed'?(request.checkType==='prayer_linked'?'Prayer tracking is unavailable. Check Settings before choosing again.':'The selected task changed or is no longer available. Refresh Agenda and choose again.'):result.reason==='duplicate_check'?'That check is already active. Keep or end the existing promise before adding another.':('Your active promise limit is '+result.maxActive+'. No new promise was saved.'));
   return 'rejected';
  }finally{lock.current=false;if(guard())setBusy(false);}
 }
 async function cancel(){
  if(lock.current||!review)return;
  if(!frozen){setReview(null);setNotice('No promise was sent.');return;}
  if(!discardReview){setDiscardReview(true);setNotice('This promise may already be saved. Check active promises; closing only discards this local recovery copy.');return;}
  const guard=()=>mounted.current&&stateKey.current===key;lock.current=true;setBusy(true);
  try{
   const ok=await clearAfter(frozen,guard);
   if(!guard())return;
   if(ok){setFrozen(null);setReview(null);setDiscardReview(false);setNotice('Recovery copy closed. Any saved promise was left unchanged.');}
   else setNotice('The saved recovery copy changed. Reload before closing it.');
  }catch{if(guard())setNotice('Could not remove the recovery copy. It was kept.');}
  finally{lock.current=false;if(guard())setBusy(false);}
 }
 return {ready,busy,review,frozen,notice,discardReview,start,confirm,cancel,reload:()=>{if(!lock.current)setRetry(v=>v+1)}};
}
