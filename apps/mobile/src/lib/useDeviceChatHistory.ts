import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import * as Crypto from 'expo-crypto';
import {decodeDeviceChatHistory,deviceChatKey,displayOnlyChatRow,updateDeviceChatHistory,removeSavedChatRows,type DeviceChatHistory,type DeviceChatRow} from '@foundation/core';
import storage from './accountStorage';
type LiveMessage={from:'you'|'x';text:string;recall?:readonly unknown[]};
export type DeviceChatHistoryAction='enable'|'clear'|'disable'|'remove-damaged'|'remove-selected';
type SavedChatSummary={messages:number;hasDraft:boolean};
const summaryOf=(copy:DeviceChatHistory):SavedChatSummary=>({messages:copy.messages.length,hasDraft:!!copy.draft});
const lock=<T,>(key:string,fn:()=>Promise<T>)=>Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,fn):fn();

export function useDeviceChatHistory(owner:string,messages:readonly LiveMessage[],draft:string,restoreDraft:(draft:string)=>void){
 const key=deviceChatKey(owner),latest=useRef({owner,messages,draft,restoreDraft});latest.current={owner,messages,draft,restoreDraft};
 const [revision,bump]=useState(0);
 const [mode,setMode]=useState<'loading'|'off'|'on'|'damaged'|'stale'>('loading'),[past,setPast]=useState<DeviceChatRow[]>([]),[savedRows,setSavedRows]=useState<DeviceChatRow[]>([]),[notice,setNotice]=useState(''),[saving,setSaving]=useState(false);
 const mounted=useRef<string|null>(null),raw=useRef<string|null>(null),desired=useRef<DeviceChatHistory|null>(null),cursor=useRef(0),lastDraft=useRef(''),sessionIds=useRef(new Set<string>()),running=useRef(false),state=useRef(mode);state.current=mode;
 const generation=useRef(0),reviewRef=useRef(0),peerEpoch=useRef(0);
 const [reviewEpoch,setReviewEpoch]=useState(0),[summary,setSummary]=useState<SavedChatSummary|null>(null);
 // A confirmation is valid only for the exact verified local copy. A reload,
 // peer storage event or committed automatic write expires the old review.
 const invalidateReview=()=>{setReviewEpoch(++reviewRef.current);};
 const guard=(g:number)=>mounted.current===key&&latest.current.owner===owner&&generation.current===g;
 const setState=(next:typeof mode)=>{state.current=next;setMode(next);if(next!=='on'){setSavedRows([]);setPast([]);}};
 const reflectVerified=(copy:DeviceChatHistory|null)=>{
  const rows=copy?.messages??[],earlier=rows.filter(row=>!sessionIds.current.has(row.id));
  setSavedRows(before=>before.length===rows.length&&before.every((row,i)=>row===rows[i])?before:rows);
  setPast(before=>before.length===earlier.length&&before.every((row,i)=>row===earlier[i])?before:earlier);
  setSummary(copy?summaryOf(copy):null);
 };
 async function load(initial=false){
  if(running.current)return;
  const g=++generation.current,observed=peerEpoch.current;invalidateReview();running.current=true;setState('loading');setSaving(true);setNotice('');setSummary(null);
  try{
   const bytes=await storage.getItem(key);
   if(!guard(g))return;
   if(peerEpoch.current!==observed){setPast([]);setState('stale');setNotice('The saved chat changed while opening it. Reload again before reviewing its copy.');return;}
   const decoded=decodeDeviceChatHistory(bytes,owner);raw.current=bytes;desired.current=decoded;cursor.current=latest.current.messages.length;
   if(bytes!==null&&!decoded){setPast([]);setState('damaged');setNotice('The saved chat could not be read. Its copy was left untouched.');return;}
   reflectVerified(decoded);
   lastDraft.current=initial&&decoded?.draft&&!latest.current.draft?decoded.draft:latest.current.draft;
   setState(decoded?'on':'off');
   if(initial&&decoded?.draft&&!latest.current.draft)latest.current.restoreDraft(decoded.draft);
   if(!initial)setNotice('Saved chat reloaded. Your current open conversation is separate.');
  }catch{if(guard(g)){setState('stale');setNotice('Could not open saved chat. You can still talk to X.');}}
  finally{running.current=false;if(guard(g))setSaving(false);}
 }
 useEffect(()=>{mounted.current=key;running.current=false;sessionIds.current.clear();raw.current=null;desired.current=null;cursor.current=0;reflectVerified(null);void load(true);return()=>{++generation.current;mounted.current=null;}},[key]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const changed=(e:StorageEvent)=>{
   if((e.key!==key&&e.key!==null)||mounted.current!==key)return;
   if(state.current==='loading'){++peerEpoch.current;invalidateReview();return;}
   if(e.newValue===raw.current)return;
   ++peerEpoch.current;invalidateReview();setSummary(null);setPast([]);setState('stale');setNotice('The saved chat changed in another window. Reload it before saving more messages.');
  };
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
 },[key]);


 async function flush(){
  if(running.current||state.current!=='on'||!desired.current)return;
  const g=generation.current;running.current=true;setSaving(true);
  try{
   await lock(key,async()=>{
    while(guard(g)&&state.current==='on'&&desired.current){
     const candidate=desired.current,next=JSON.stringify(candidate),expected=raw.current;
     if(next===expected)return;
     if(!await storage.compareAndSetItem(key,expected,next,()=>guard(g)&&state.current==='on')){
      if(guard(g)){invalidateReview();setSummary(null);setPast([]);setState('stale');setNotice('The saved chat changed elsewhere. Reload its copy; your current conversation still works.');}return;
     }
     if(!guard(g))return;
     raw.current=next;invalidateReview();if(state.current==='on')reflectVerified(candidate);
    }
   });
  }catch{if(guard(g)){invalidateReview();setSummary(null);setState('stale');setNotice('Could not save the local copy. Current messages are still visible. Reload saved chat before trying again.');}}
  finally{running.current=false;if(guard(g)){setSaving(false);if(state.current==='on'&&desired.current&&JSON.stringify(desired.current)!==raw.current)void flush();}}
 }

 useEffect(()=>{
  if(state.current!=='on'||!desired.current)return;
  const added=messages.slice(cursor.current).map(m=>displayOnlyChatRow(m,Crypto.randomUUID(),new Date()));
  cursor.current=messages.length;
  for(const row of added)sessionIds.current.add(row.id);
  const changedDraft=draft!==lastDraft.current;lastDraft.current=draft;
  if(added.length||changedDraft){desired.current=updateDeviceChatHistory(desired.current,added,changedDraft?draft:desired.current.draft);void flush();}
 },[messages,draft,mode,revision]);

 async function change(action:DeviceChatHistoryAction,expectedReview?:number,selectedIds?:readonly string[]){
  if(running.current||mounted.current!==key||action==='enable'&&state.current!=='off'||(action==='clear'||action==='disable'||action==='remove-selected')&&state.current!=='on'||action==='remove-damaged'&&state.current!=='damaged')return false;
  if(action!=='enable'&&expectedReview!==reviewRef.current){setNotice('The saved copy changed. Start a new removal review.');return false;}
  const g=generation.current,expected=raw.current,version=reviewRef.current,openedMode=state.current;
  const exact=()=>guard(g)&&reviewRef.current===version&&state.current===openedMode;
  const previous=decodeDeviceChatHistory(expected,owner);
  if((action==='clear'||action==='remove-selected')&&!previous)return false;
  const selected=action==='remove-selected'&&previous?removeSavedChatRows(previous,selectedIds??[]):null;
  if(action==='remove-selected'&&!selected){setNotice('The exact selected messages could not be verified. Nothing was removed.');return false;}
  const next:DeviceChatHistory|null=action==='enable'?{version:1,owner,messages:[],draft:latest.current.draft}:action==='clear'?{version:1,owner,messages:[],draft:previous!.draft}:action==='remove-selected'?selected:null;
  const startCursor=latest.current.messages.length,startDraft=latest.current.draft;running.current=true;setSaving(true);setNotice('');
  try{
   const ok=await lock(key,()=>next?storage.compareAndSetItem(key,expected,JSON.stringify(next),exact):expected===null?Promise.resolve(exact()):storage.compareAndRemoveItem(key,expected,exact));
   if(!guard(g))return false;
   if(!ok){invalidateReview();setSummary(null);setPast([]);setState('stale');setNotice('The saved chat changed elsewhere. Reload before changing it.');return false;}
   // Success belongs to the bytes this action actually committed. If another
   // tab changed the copy before the continuation ran, do not display our
   // older bytes as the latest verified history.
   if(!exact()){invalidateReview();setSummary(null);setPast([]);setState('stale');setNotice('The reviewed change was saved, but the copy changed again. Reload to check the current copy.');return true;}
   raw.current=next?JSON.stringify(next):null;desired.current=next;cursor.current=startCursor;lastDraft.current=startDraft;reflectVerified(next);
   invalidateReview();setState(next?'on':'off');
   if(action==='clear')setNotice('Saved messages removed. Your saved unsent draft stays; open messages remain until you restart.');
   if(action==='remove-selected')setNotice('Selected saved messages removed. Your other messages and draft stay; open messages remain until you restart.');
   if(action==='disable'||action==='remove-damaged')setNotice('Saved copy removed. Open messages remain here until you restart.');
   bump(n=>n+1);
   return true;
  }catch{if(guard(g))setNotice('Could not change the saved copy. Nothing was deliberately cleared.');return false;}
  finally{running.current=false;if(guard(g))setSaving(false);}
 }
 // A reviewed download does not change the history. Check the actual bytes
 // under the same account lock before the browser download, and again after
 // the native folder picker. Never accept a merely cached selected row.
 async function verifySavedSelection(ids:readonly string[],expectedReview:number,expectedRows:readonly DeviceChatRow[]){
  if(running.current||mounted.current!==key||state.current!=='on'||expectedReview!==reviewRef.current)return false;
  const g=generation.current,expected=raw.current,observed=peerEpoch.current;
  const exact=()=>guard(g)&&!running.current&&state.current==='on'&&reviewRef.current===expectedReview&&peerEpoch.current===observed&&raw.current===expected;
  try{return await lock(key,async()=>{
   if(!exact())return false;
   const bytes=await storage.getItem(key),decoded=decodeDeviceChatHistory(bytes,owner);
   if(!exact())return false;
   if(bytes!==expected||!decoded){invalidateReview();setSummary(null);setState('stale');setNotice('Saved messages changed. Reload the device copy before making a private file.');return false;}
   if(!ids.length||new Set(ids).size!==ids.length||expectedRows.length!==ids.length)return false;
   const byId=new Map(decoded.messages.map(row=>[row.id,row]));
   return ids.every(id=>{const row=byId.get(id),reviewed=expectedRows.find(candidate=>candidate.id===id);return !!row&&!!reviewed&&row.from===reviewed.from&&row.text===reviewed.text&&row.at===reviewed.at;});
  });}catch{if(exact()){invalidateReview();setSummary(null);setState('stale');setNotice('Could not verify the saved device copy. Reload before making a private file.');}return false;}
 }
 return {verifySavedSelection,mode,past,savedRows,saving,notice,reviewEpoch,summary,draftSaved:mode==='on'&&!saving&&desired.current?.draft===draft,change,reload:()=>void load(false)};
}
