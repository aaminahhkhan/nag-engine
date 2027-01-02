import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import * as Crypto from 'expo-crypto';
import {decodeOfflineStatusQueue,validOfflineStatusQueue,readAgendaReadback,parseOfflineStatusReceipt,OFFLINE_STATUS_LIMIT,type OfflineStatusQueue,type OfflineStatusIntent,type OfflineStatusRequest,type OfflineStatusSource,type AgendaReadback} from '@foundation/core';
import storage from './accountStorage';
import {supabase} from './supabase';

type Props={owner:string;online:boolean;today:string|null;zone:string|null;snapshot:AgendaReadback|null;onConfirmed:()=>void};
const webLock=<T,>(key:string,operation:()=>Promise<T>)=>Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,operation):operation();
const messages={changed:'The saved task changed since you were offline. This intention cannot overwrite it. Check Agenda.',calendar_changed:'The original profile day or time zone has changed. Review that day in Agenda; no check was applied.',day_closed:'The original day is closed. Its saved history stays unchanged.',locked:'The task is temporarily locked. Try again when it is available.'} as const;
const sameRequest=(a:OfflineStatusRequest,b:OfflineStatusRequest)=>a.request_id===b.request_id&&JSON.stringify(a)===JSON.stringify(b);

/** A separate owner-only queue. Nothing is sent just because connectivity
 * returned: capture -> read-only review -> explicit exact apply (or cancel).
 * The canonical receipt is the only proof; the queue never changes a task. */
export function useOfflineTaskStatus(props:Props){
 const key='@lifequest/offline-status-intent/v1/'+props.owner,current=useRef(props);current.current=props;
 const [queue,setQueue]=useState<OfflineStatusQueue|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[damaged,setDamaged]=useState(false),[confirmDamaged,setConfirmDamaged]=useState(false),[notice,setNotice]=useState(''),[reload,setReload]=useState(0);
 const [noticeTarget,setNoticeTarget]=useState<string|null>(null);
 const [review,setReview]=useState<{request:OfflineStatusRequest;scope:string}|null>(null);
 const scope=JSON.stringify([props.owner,props.online,props.today,props.zone]),scopeRef=useRef(scope);scopeRef.current=scope;
 const generation=useRef(0),opened=useRef(false),locked=useRef(false),raw=useRef<string|null>(null);
 const invalidate=()=>{++generation.current;opened.current=false;locked.current=false;setReady(false);setQueue(null);setBusy(false);setReview(null);setDamaged(false);setConfirmDamaged(false);setNotice('Saved offline checks changed in another window. Reload to review them.');};
 useEffect(()=>{
  const token=++generation.current;opened.current=false;locked.current=false;raw.current=null;
  setQueue(null);setReady(false);setBusy(false);setDamaged(false);setConfirmDamaged(false);setNotice('');setReview(null);
  void storage.getItem(key).then(bytes=>{
   if(token!==generation.current)return;
   raw.current=bytes;opened.current=true;const q=decodeOfflineStatusQueue(bytes,props.owner);
   if(!q){setDamaged(true);setNotice('The saved offline check could not be read. Nothing was overwritten.');return;}
   setQueue(q);setReady(true);
  }).catch(()=>{if(token===generation.current)setNotice('Could not open offline checks. Nothing was sent.');});
  return()=>{++generation.current;opened.current=false;};
 },[key,reload]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const peer=(e:StorageEvent)=>{if(e.key===key||e.key===null)invalidate();};
  window.addEventListener('storage',peer);return()=>window.removeEventListener('storage',peer);
 },[key]);
 useEffect(()=>{setReview(null);},[scope]);
 const active=(token:number)=>token===generation.current&&opened.current&&current.current.owner===props.owner;
 const readExact=async(token:number):Promise<OfflineStatusQueue|null>=>{
  const bytes=await storage.getItem(key);
  if(!active(token))return null;
  if(bytes!==raw.current){invalidate();return null;}
  return decodeOfflineStatusQueue(bytes,props.owner);
 };
 const persist=async(token:number,q:OfflineStatusQueue,guard:()=>boolean=()=>true)=>{
  if(!active(token)||!guard()||!validOfflineStatusQueue(q,props.owner))return false;
  const before=raw.current,next=q.items.length?JSON.stringify(q):null;
  const live=()=>active(token)&&guard();
  const success=next!==null?await storage.compareAndSetItem(key,before,next,live):before===null?live():await storage.compareAndRemoveItem(key,before,live);
  if(!active(token))return false;
  if(!success){invalidate();return false;}
  raw.current=next;setQueue(q);return true;
 };
 const act=async(operation:(token:number)=>Promise<void>,allowDamaged=false)=>{
  if(locked.current||!opened.current||(!ready&&!allowDamaged))return;
  const token=generation.current;locked.current=true;setBusy(true);setNotice('');setConfirmDamaged(false);
  try{await webLock(key,()=>active(token)?operation(token):Promise.resolve());}
  catch{if(active(token)){setReview(null);setNotice('Could not confirm this operation. Any saved intention remains on this device.');}}
  finally{if(active(token)){locked.current=false;setBusy(false);}}
 };
 const capture=(source:OfflineStatusSource)=>act(async token=>{
  setNoticeTarget(null);setReview(null);const origin=current.current;
  if(origin.online||origin.today!==source.day||origin.snapshot?.day!==source.day||origin.snapshot.owner!==props.owner||origin.snapshot.zone!==origin.zone||!origin.zone){setNotice('This is not the current confirmed profile day. No intention was recorded.');return;}
  const live=()=>active(token)&&scopeRef.current===scope;
  const bytes=await storage.getItem('@lifequest/agenda-readback/v1/'+props.owner);
  const saved=readAgendaReadback(bytes,props.owner);
  const row=saved?.rows.find(r=>r.id===source.id);
  if(!live()||!saved||saved.day!==source.day||saved.zone!==origin.zone||!row?.offlineSource||JSON.stringify(row.offlineSource)!==JSON.stringify(source)){
   if(active(token))setNotice('Your last confirmed task copy changed. Refresh before recording an intention.');return;
  }
  const q=await readExact(token);if(!q||!live())return;
  if(q.items.some(item=>item.request.source.id===source.id)){setNotice('An intention for this exact task is already saved. Review or discard it first.');return;}
  if(q.items.length>=OFFLINE_STATUS_LIMIT){setNotice('There are 30 saved intentions. Review or discard some before recording another.');return;}
  const request:OfflineStatusRequest={owner_id:props.owner,request_id:Crypto.randomUUID(),day:source.day,zone:origin.zone,desired:source.status==='pending'?'done':'pending',source};
  const item:OfflineStatusIntent={version:1,stage:'local',request};
  if(await persist(token,{...q,items:[...q.items,item]},live))setNotice('Intention recorded on this device. Your saved checkmark, rewards and reminders have not changed.');
 });
 const remove=(id:string)=>act(async token=>{
  setNoticeTarget(id);setReview(null);const q=await readExact(token),item=q?.items.find(i=>i.request.request_id===id);
  if(!q||!item)return;
  if(item.stage!=='local'){setNotice('This request may already have saved. Connect and use Check or Close exact request.');return;}
  if(await persist(token,{...q,items:q.items.filter(i=>i.request.request_id!==id)}))setNotice('Local intention discarded. No task was changed.');
 });
 const send=(id:string,mode:'check'|'apply'|'cancel')=>act(async token=>{
  setNoticeTarget(id);const origin=current.current;
  if(!origin.online||!supabase){setNotice('Connect and refresh Agenda first. Nothing was sent.');return;}
  const q=await readExact(token),item=q?.items.find(i=>i.request.request_id===id);if(!q||!item)return;
  const request=item.request,guard=()=>active(token)&&current.current.online&&scopeRef.current===scope;
  const client=supabase;
  if(mode==='apply'){
   if(!review||review.scope!==scope||!sameRequest(review.request,request)||request.day!==origin.today||request.zone!==origin.zone){
    setReview(null);setNotice('Check the exact saved task again before applying. Nothing was sent.');return;
   }
  }
  setReview(null);
  const auth=await client.auth.getSession();
  if(!guard()||auth.error||auth.data.session?.user.id!==props.owner){if(active(token))setNotice('Account or calendar changed. Nothing was sent.');return;}
  let next=q;
  // Persist the exact request before the first network mutation. After a
  // failed response preserve it; cancel is server-decided, never local.
  if(mode==='apply'&&item.stage==='local'){
   next={...q,items:q.items.map(i=>i===item?{...i,stage:'uncertain'}:i)};
   if(!await persist(token,next,guard))return;
  }
  if(!guard()||await storage.getItem(key)!==raw.current){if(active(token))invalidate();return;}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
   const response=await client.rpc('review_offline_task_status',{p_mode:mode,p_request:request}).abortSignal(controller.signal);
   const after=await client.auth.getSession();
   if(!guard()||after.error||after.data.session?.user.id!==props.owner)return;
   if(controller.signal.aborted){setNotice('The exact result was not confirmed. Keep this intention and check again.');return;}
   const outcome=response.error?null:parseOfflineStatusReceipt(response.data,request);
   if(!outcome){setNotice('The exact result was not confirmed. Keep this intention and check again.');return;}
   if(outcome==='ready'&&mode==='check'){
    // A ready response cannot make an older calendar actionable. An exact
    // saved/cancelled receipt is still valid and handled below.
    if(request.day!==origin.today||request.zone!==origin.zone){setNotice(messages.calendar_changed);return;}
    setReview({request,scope});setNotice('The live task still matches. You decide whether to apply this check.');return;
   }
   if(outcome==='saved'||outcome==='cancelled'){
    const removed=await persist(token,{...next,items:next.items.filter(i=>i.request.request_id!==id)},guard);
    if(!active(token))return;
    if(outcome==='saved'){
     current.current.onConfirmed();setNotice(removed?'The exact task update was confirmed in your account. Refreshing Agenda.':'The exact update was confirmed. A local retry copy remains; check it again to clear it safely.');
    }else setNotice(removed?'The unsaved request was closed. Nothing was changed.':'The server closed the request; the local copy remains.');
    return;
   }
   if(outcome==='calendar_changed'||outcome==='day_closed'||outcome==='changed'){
    if(mode!=='check'){
     // Apply/Cancel returns a terminal saved refusal. Even a delayed
     // apply cannot change this request, so its exact local copy may close.
     const removed=await persist(token,{...next,items:next.items.filter(i=>i.request.request_id!==id)},guard);
     if(active(token))setNotice(messages[outcome]+(removed?' Intention closed.':' The local recovery copy remains.'));
    }else setNotice(messages[outcome]);
   }else if(outcome==='locked')setNotice(messages[outcome]);
   else setNotice('The exact result was not confirmed. Check again.');
  }finally{clearTimeout(timer);}
 });
 const discardDamaged=()=>{
  if(!damaged)return;
  setNoticeTarget(null);
  if(!confirmDamaged){setConfirmDamaged(true);setNotice('This unreadable copy might describe an earlier sent request. Check live Agenda first. Closing the copy cannot undo an update.');return;}
  void act(async token=>{
   const before=raw.current;
   if(before===null||!await storage.compareAndRemoveItem(key,before,()=>active(token))){invalidate();return;}
   if(active(token)){raw.current=null;setQueue({version:1,owner:props.owner,items:[]});setDamaged(false);setReady(true);setNotice('Unreadable local copy closed. No task was changed.');}
  },true);
 };
 return {items:ready?queue?.items??[]:[],ready,busy,damaged,confirmDamaged,notice,noticeTarget,
  reviewedId:review?.scope===scope?review.request.request_id:null,
  capture,remove,check:(id:string)=>send(id,'check'),apply:(id:string)=>send(id,'apply'),cancel:(id:string)=>send(id,'cancel'),
  discardDamaged,retry:()=>setReload(n=>n+1)};
}
