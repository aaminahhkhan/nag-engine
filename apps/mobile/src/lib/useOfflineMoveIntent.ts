import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import * as Crypto from 'expo-crypto';
import {readAgendaReadback,parseOfflineStatusSnapshot,parseOneOffEditReview,decodeReviewedOneOffEdit,makeOfflineMoveIntent,offlineMoveReviewSeed,readOfflineMoveQueue,validOfflineMoveQueue,OFFLINE_MOVE_LIMIT,type AgendaReadback,type OfflineMoveQueue,type OfflineMoveIntent,type ChatMoveSeed} from '@foundation/core';
import storage from './accountStorage';
import {supabase} from './supabase';

type Props={owner:string;today:string|null;zone:string|null;online:boolean;snapshot:AgendaReadback|null;onReview:(seed:ChatMoveSeed,note:OfflineMoveIntent)=>void;onRecover:(note:OfflineMoveIntent)=>void};
const exact=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const webLock=<T,>(key:string,operation:()=>Promise<T>)=>Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,operation):operation();

/** This queue contains only private intentions. It never submits a task
 * mutation; the normal reviewed editor and its existing exact receipt do. */
export function useOfflineMoveIntent(props:Props){
 const key='@lifequest/offline-move-intent/v1/'+props.owner,current=useRef(props);current.current=props;
 const [queue,setQueue]=useState<OfflineMoveQueue|null>(null),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[reload,setReload]=useState(0);
 const [damaged,setDamaged]=useState(false),[confirmDamaged,setConfirmDamaged]=useState(false);
 const scope=JSON.stringify([props.owner,props.today,props.zone,props.online]),scopeRef=useRef(scope);scopeRef.current=scope;
 const generation=useRef(0),opened=useRef(false),locked=useRef(false),raw=useRef<string|null>(null);
 const invalidate=()=>{generation.current++;opened.current=false;locked.current=false;setQueue(null);setReady(false);setBusy(false);setDamaged(false);setConfirmDamaged(false);setNotice('Offline move notes changed in another window. Reload before editing.');};
 useEffect(()=>{
  const token=++generation.current;opened.current=false;locked.current=false;raw.current=null;
  setQueue(null);setReady(false);setBusy(false);setDamaged(false);setConfirmDamaged(false);setNotice('');
  void storage.getItem(key).then(bytes=>{
   if(token!==generation.current)return;raw.current=bytes;opened.current=true;const value=readOfflineMoveQueue(bytes,props.owner);
   if(!value){setDamaged(true);setNotice('Saved move notes could not be read. Nothing was overwritten.');return;}
   setQueue(value);setReady(true);
  }).catch(()=>{if(token===generation.current)setNotice('Could not read move notes. Nothing was sent.');});
  return()=>{generation.current++;opened.current=false;};
 },[key,reload]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const listener=(event:StorageEvent)=>{if(event.key===key||event.key===null)invalidate();};
  window.addEventListener('storage',listener);return()=>window.removeEventListener('storage',listener);
 },[key]);
 const active=(token:number)=>token===generation.current&&opened.current&&current.current.owner===props.owner;
 const readExact=async(token:number)=>{
  const value=await storage.getItem(key);
  if(!active(token))return null;
  if(value!==raw.current){invalidate();return null;}
  return readOfflineMoveQueue(value,props.owner);
 };
 const persist=async(token:number,next:OfflineMoveQueue,guard:()=>boolean=()=>true)=>{
  if(!active(token)||!guard()||!validOfflineMoveQueue(next,props.owner))return false;
  const before=raw.current,after=next.items.length?JSON.stringify(next):null,live=()=>active(token)&&guard();
  const saved=after===null?(before===null?live():await storage.compareAndRemoveItem(key,before,live)):await storage.compareAndSetItem(key,before,after,live);
  if(!active(token))return false;
  if(!saved){invalidate();return false;}
  raw.current=after;setQueue(next);return true;
 };
 const act=async(operation:(token:number)=>Promise<void>,allowDamaged=false)=>{
  if(locked.current||!opened.current||(!ready&&!allowDamaged))return;
  const token=generation.current;locked.current=true;setBusy(true);setNotice('');
  try{await webLock(key,()=>active(token)?operation(token):Promise.resolve());}
  catch{if(active(token))setNotice('Could not confirm the move note. Any saved copy remains on this device.');}
  finally{if(active(token)){locked.current=false;setBusy(false);}}
 };
 const capture=(occurrenceId:string,destination:OfflineMoveIntent['destination'])=>act(async token=>{
  const origin=current.current,guard=()=>active(token)&&scopeRef.current===scope;
  if(origin.online||!origin.today||!origin.zone){setNotice('A move note needs the current offline profile calendar.');return;}
  const saved=readAgendaReadback(await storage.getItem('@lifequest/agenda-readback/v1/'+props.owner),props.owner);
  if(!guard()||!exact(saved,origin.snapshot)){if(active(token))setNotice('The confirmed Agenda copy changed. Refresh it first.');return;}
  const note=makeOfflineMoveIntent(saved,props.owner,origin.today,origin.zone,Crypto.randomUUID(),occurrenceId,destination),q=await readExact(token);
  if(!q||!guard())return;
  if(!note){setNotice('Choose a different valid date or exact clock for a saved pending one-off.');return;}
  if(q.items.some(item=>item.source.id===occurrenceId)){setNotice('A move note for this task already exists. Review or discard it first.');return;}
  if(q.items.length>=OFFLINE_MOVE_LIMIT){setNotice('Review a saved move note first. Nothing was replaced.');return;}
  if(await persist(token,{...q,items:[...q.items,note]},guard))setNotice('Move note saved on this device. The task and its reminders are unchanged.');
 });
 const remove=(id:string,confirmed=false)=>act(async token=>{
  const q=await readExact(token);
  if(!q)return;
  if(await persist(token,{...q,items:q.items.filter(i=>i.id!==id)}))setNotice(confirmed?'The live move was confirmed and its local note was cleared.':'The local move note is closed. Removing a note does not change a task.');
 });
 const review=(id:string)=>act(async token=>{
  const origin=current.current,guard=()=>active(token)&&scopeRef.current===scope;
  if(!origin.online||!origin.today||!origin.zone||!supabase){setNotice('Connect to review the live task. Nothing was sent.');return;}
  const q=await readExact(token),note=q?.items.find(i=>i.id===id);
  if(!note||!guard())return;
  // An ordinary editor can have a durable lost-response recovery. Never
  // replace it or let a different task receipt close this note.
  const pendingBytes=await storage.getItem('@lifequest/one-off-edit-review/v1/'+props.owner);
  if(!guard())return;
  if(pendingBytes!==null){
   const pending=decodeReviewedOneOffEdit(pendingBytes,props.owner),src=pending?.source;
   if(!src||pending?.change.action!=='edit'||src.id!==note.source.id||src.task_id!==note.source.task_id||src.day!==note.source.day||src.title!==note.source.title||src.status!==note.source.status||src.clock!==note.source.clock||src.minutes!==note.source.minutes||(src.at===null||note.source.at===null?src.at!==note.source.at:Date.parse(src.at)!==Date.parse(note.source.at))){
    setNotice('Another exact task edit is waiting. Check unfinished edits in Agenda before reviewing this note.');return;
   }
   const latest=await readExact(token);
   if(!guard()||!latest?.items.some(item=>exact(item,note)))return;
   setNotice('An exact edit is waiting for this task. Check its existing receipt before trying anything new.');
   current.current.onRecover(note);return;
  }
  if(note.day!==origin.today||note.zone!==origin.zone){setNotice('The profile day or time zone changed. Discard this note and review the current task.');return;}
  const auth=await supabase.auth.getSession();
  if(!guard())return;if(auth.error||auth.data.session?.user.id!==props.owner){setNotice('Sign in to this account again before reviewing. The local note remains.');return;}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),10000);
  try{
   const args={expected_owner:props.owner,expected_today:origin.today,expected_zone:origin.zone};
   const snapshot=await supabase.rpc('offline_status_snapshot',args).abortSignal(controller.signal);
   if(!guard())return;if(snapshot.error){setNotice('Could not check the current task. Your local note is unchanged.');return;}
   const rows=parseOfflineStatusSnapshot(snapshot.data,props.owner,origin.today,origin.zone);
   const source=await supabase.rpc('review_one_off_edit',{...args,occurrence_id:note.source.id}).abortSignal(controller.signal);
   const after=await supabase.auth.getSession();
   if(!guard())return;if(controller.signal.aborted||source.error||after.error||after.data.session?.user.id!==props.owner){setNotice('Could not verify the current task and account. Reconnect and try again.');return;}
   const live=parseOneOffEditReview(source.data,props.owner,origin.today,origin.zone,note.source.id);
   const seed=rows?offlineMoveReviewSeed(note,props.owner,origin.today,origin.zone,rows,live):null;
   const latest=await readExact(token);
   if(!guard()||!latest?.items.some(item=>exact(item,note)))return;
   if(!seed){setNotice('The saved task changed or is no longer a pending one-off. Nothing moved.');return;}
   setNotice('The live task still matches. Check the proposed date in the normal task editor before saving.');
   current.current.onReview(seed,note);
  }finally{clearTimeout(timer);}
 });
 const discardDamaged=()=>{
  if(!damaged)return;
  if(!confirmDamaged){setConfirmDamaged(true);setNotice('This unreadable local move note cannot be recovered. Discarding it does not undo a task change.');return;}
  void act(async token=>{const before=raw.current;if(before===null||!await storage.compareAndRemoveItem(key,before,()=>active(token))){invalidate();return;}raw.current=null;setQueue({version:1,owner:props.owner,items:[]});setDamaged(false);setConfirmDamaged(false);setReady(true);setNotice('Unreadable local note removed. No task was changed.');},true);
 };
 return {items:ready?queue?.items??[]:[],ready,busy,notice,damaged,confirmDamaged,discardDamaged,retry:()=>setReload(v=>v+1),capture,remove,review};
}
