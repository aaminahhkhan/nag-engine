import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import * as Crypto from 'expo-crypto';
import {decodeDeviceChatHistory,deviceChatKey,displayOnlyChatRow,updateDeviceChatHistory,type DeviceChatHistory,type DeviceChatRow} from '@foundation/core';
import storage from './accountStorage';
type LiveMessage={from:'you'|'x';text:string;recall?:readonly unknown[]};
const lock=<T,>(key:string,fn:()=>Promise<T>)=>Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,fn):fn();

export function useDeviceChatHistory(owner:string,messages:readonly LiveMessage[],draft:string,restoreDraft:(draft:string)=>void){
 const key=deviceChatKey(owner),latest=useRef({owner,messages,draft,restoreDraft});latest.current={owner,messages,draft,restoreDraft};
 const [revision,bump]=useState(0);
 const [mode,setMode]=useState<'loading'|'off'|'on'|'damaged'|'stale'>('loading'),[past,setPast]=useState<DeviceChatRow[]>([]),[notice,setNotice]=useState(''),[saving,setSaving]=useState(false);
 const mounted=useRef<string|null>(null),raw=useRef<string|null>(null),desired=useRef<DeviceChatHistory|null>(null),cursor=useRef(0),lastDraft=useRef(''),sessionIds=useRef(new Set<string>()),running=useRef(false),state=useRef(mode);state.current=mode;
 const generation=useRef(0);
 const guard=(g:number)=>mounted.current===key&&latest.current.owner===owner&&generation.current===g;
 const setState=(next:typeof mode)=>{state.current=next;setMode(next);};
 async function load(initial=false){
  if(running.current)return;
  const g=++generation.current;running.current=true;setState('loading');setSaving(true);setNotice('');
  try{
   const bytes=await storage.getItem(key);
   if(!guard(g))return;
   const decoded=decodeDeviceChatHistory(bytes,owner);raw.current=bytes;desired.current=decoded;cursor.current=latest.current.messages.length;
   if(bytes!==null&&!decoded){setPast([]);setState('damaged');setNotice('The saved chat could not be read. Its copy was left untouched.');return;}
   setPast(decoded?.messages.filter(m=>!sessionIds.current.has(m.id))??[]);
   lastDraft.current=initial&&decoded?.draft&&!latest.current.draft?decoded.draft:latest.current.draft;
   setState(decoded?'on':'off');
   if(initial&&decoded?.draft&&!latest.current.draft)latest.current.restoreDraft(decoded.draft);
   if(!initial)setNotice('Saved chat reloaded. Your current open conversation is separate.');
  }catch{if(guard(g)){setState('stale');setNotice('Could not open saved chat. You can still talk to X.');}}
  finally{running.current=false;if(guard(g))setSaving(false);}
 }
 useEffect(()=>{mounted.current=key;running.current=false;sessionIds.current.clear();raw.current=null;desired.current=null;cursor.current=0;setPast([]);void load(true);return()=>{++generation.current;mounted.current=null;}},[key]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const changed=(e:StorageEvent)=>{
   if(e.key!==key||e.newValue===raw.current||mounted.current!==key||state.current==='loading')return;
   setPast([]);setState('stale');setNotice('The saved chat changed in another window. Reload it before saving more messages.');
  };
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
 },[key]);


 async function flush(){
  if(running.current||state.current!=='on'||!desired.current)return;
  const g=generation.current;running.current=true;setSaving(true);
  try{
   await lock(key,async()=>{
    while(guard(g)&&state.current==='on'&&desired.current){
     const next=JSON.stringify(desired.current),expected=raw.current;
     if(next===expected)return;
     if(!await storage.compareAndSetItem(key,expected,next,()=>guard(g)&&state.current==='on')){
      if(guard(g)){setPast([]);setState('stale');setNotice('The saved chat changed elsewhere. Reload its copy; your current conversation still works.');}return;
     }
     if(!guard(g))return;
     raw.current=next;
    }
   });
  }catch{if(guard(g)){setState('stale');setNotice('Could not save the local copy. Current messages are still visible. Reload saved chat before trying again.');}}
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

 async function change(action:'enable'|'clear'|'disable'|'remove-damaged'){
  if(running.current||!mounted.current||action==='enable'&&state.current!=='off'||(action==='clear'||action==='disable')&&state.current!=='on'||action==='remove-damaged'&&state.current!=='damaged')return false;
  const g=generation.current,expected=raw.current;
  const next:DeviceChatHistory|null=action==='enable'?{version:1,owner,messages:[],draft:latest.current.draft}:action==='clear'?{version:1,owner,messages:[],draft:desired.current?.draft??''}:null;
  const startCursor=latest.current.messages.length,startDraft=latest.current.draft;running.current=true;setSaving(true);setNotice('');
  try{
   const ok=await lock(key,()=>next?storage.compareAndSetItem(key,expected,JSON.stringify(next),()=>guard(g)):expected===null?Promise.resolve(guard(g)):storage.compareAndRemoveItem(key,expected,()=>guard(g)));
   if(!guard(g))return false;
   if(!ok){setState('stale');setNotice('The saved chat changed elsewhere. Reload before changing it.');return false;}
   raw.current=next?JSON.stringify(next):null;desired.current=next;cursor.current=startCursor;lastDraft.current=startDraft;setPast([]);
   setState(next?'on':'off');
   if(action==='clear')setNotice('Saved messages removed. Your unsent draft stays; open messages remain until you restart.');
   if(action==='disable'||action==='remove-damaged')setNotice('Saved copy removed. Open messages remain here until you restart.');
   bump(n=>n+1);
   return true;
  }catch{if(guard(g))setNotice('Could not change the saved copy. Nothing was deliberately cleared.');return false;}
  finally{running.current=false;if(guard(g))setSaving(false);}
 }
 return {mode,past,saving,notice,draftSaved:mode==='on'&&!saving&&desired.current?.draft===draft,change,reload:()=>void load(false)};
}
