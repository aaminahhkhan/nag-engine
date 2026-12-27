import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from './accountStorage';
import { importManagedMemory, reconcileManagedMemory, retainManagedMemory, validateMemoryEntry, type MemoryEntry, type MemorySyncView } from '@foundation/core';
import { readCloudMemory } from './memoryCloud';

type StoredMemory={version:2;entries:MemoryEntry[];managedIds:string[]};
const empty=():StoredMemory=>({version:2,entries:[],managedIds:[]});
function decode(raw:string|null):StoredMemory{
  const parsed:unknown=raw?JSON.parse(raw):[];
  const saved:StoredMemory|null=Array.isArray(parsed)?{version:2,entries:parsed,managedIds:[]}:(parsed as StoredMemory|null);
  if(!saved||saved.version!==2||!Array.isArray(saved.entries)||!Array.isArray(saved.managedIds)||
    saved.entries.some(v=>!v||typeof v.id!=='string'||!v.id||typeof v.text!=='string'||
      typeof v.updatedAt!=='string'||!Number.isFinite(Date.parse(v.updatedAt))||typeof v.useInChat!=='boolean'||
      !['study','routine','rest'].includes(v.scope)||!['preference','commitment','temporary'].includes(v.kind)||
      (v.kind==='temporary'?typeof v.expiresOn!=='string':v.expiresOn!==null)||
      // Expired notes remain valid history. A malformed note must never silently
      // become chat context or a rest rule; refuse the blob without replacing it.
      !!validateMemoryEntry(v,v.expiresOn??'2000-01-01'))||
    new Set(saved.entries.map(note=>note.id)).size!==saved.entries.length||
    saved.managedIds.some(id=>typeof id!=='string'||!saved.entries.some(note=>note.id===id))||
    new Set(saved.managedIds).size!==saved.managedIds.length)throw Error('Invalid memory');
  return saved;
}

/** One atomic local record contains both the notes and imported-copy identity.
 * Legacy arrays load without loss; editing a copied note makes it independent
 * instead of having a future cloud revocation delete the owner's new text. */
export function usePlannerMemory(userId:string,today:string,zone:string){
  const key='@lifequest/planner-memory/v1/'+userId;
  const [stored,setStored]=useState<StoredMemory>(empty);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const [syncNotice,setSyncNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const latest=useRef<StoredMemory>(empty());
  const raw=useRef<string|null>(null);
  const lock=useRef(false),generation=useRef(0),opened=useRef(false);
  const [reload,setReload]=useState(0);
  const alive=useRef(true);
  const currentKey=useRef(key);
  currentKey.current=key;
  const calendar=JSON.stringify([today,zone]);
  const calendarRef=useRef(calendar);calendarRef.current=calendar;
  const invalidate=useCallback(()=>{
    ++generation.current;opened.current=false;lock.current=false;
    setReady(false);setBusy(false);setStored(empty());setSyncNotice('');
    setError('Saved memory changed in another window. Reload before editing. Nothing was overwritten.');
  },[]);
  useEffect(()=>{
    const token=++generation.current;alive.current=true;opened.current=false;lock.current=false;
    setReady(false);setBusy(false);setStored(empty());setError('');setSyncNotice('');
    void AsyncStorage.getItem(key).then(bytes=>{
      if(token!==generation.current)return;
      latest.current=decode(bytes);raw.current=bytes;opened.current=true;setStored(latest.current);setReady(true);
    }).catch(()=>{if(token===generation.current)setError('Memory could not load. No data was replaced.');});
    return()=>{++generation.current;opened.current=false;alive.current=false;};
  },[key,reload]);
  useEffect(()=>{
    if(Platform.OS!=='web'||typeof window==='undefined')return;
    const peer=(event:StorageEvent)=>{if(event.key===key||event.key===null)invalidate();};
    window.addEventListener('storage',peer);return()=>window.removeEventListener('storage',peer);
  },[key,invalidate]);

  const verifyCurrent=useCallback(async(expectedSnapshot?:string)=>{
    if(!ready||!opened.current||lock.current||currentKey.current!==key||calendarRef.current!==calendar)return false;
    const token=generation.current;
    try{
      const bytes=await AsyncStorage.getItem(key);
      if(token!==generation.current||!opened.current||lock.current||calendarRef.current!==calendar)return false;
      if(bytes!==raw.current){invalidate();return false;}
      return expectedSnapshot===undefined||JSON.stringify(latest.current.entries)===expectedSnapshot;
    }catch{if(token===generation.current)setError('Could not verify saved memory. No data was replaced.');return false;}
  },[key,ready,invalidate,calendar]);

  const commit=useCallback(async(change:(before:StoredMemory)=>StoredMemory,stillCurrent?:()=>boolean)=>{
    if(!ready||!opened.current||lock.current||currentKey.current!==key)return false;
    const token=generation.current;
    const ownerCurrent=()=>token===generation.current&&opened.current&&currentKey.current===key;
    const current=()=>ownerCurrent()&&calendarRef.current===calendar&&(!stillCurrent||stillCurrent());
    const changed='Your profile day or timezone changed. Review your note again. Nothing was saved.';
    if(!current()){setError(changed);return false;}
    lock.current=true;setBusy(true);setError('');
    try{
      const expected=raw.current;
      const next=change(latest.current);
      const write=async()=>{
        if(!current())return false;
        if(next===latest.current)return await AsyncStorage.getItem(key)===expected&&current();
        return AsyncStorage.compareAndSetItem(key,expected,JSON.stringify(next),current);
      };
      const ok=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,write):await write();
      // A successful write is authoritative even if React observes the new
      // calendar just after the storage operation. A refused stale calendar
      // keeps the current loaded notes and the user's unfinished draft.
      if(!ownerCurrent())return false;
      if(!ok){if(calendarRef.current!==calendar||(stillCurrent&&!stillCurrent()))setError(changed);else invalidate();return false;}
      if(next!==latest.current){raw.current=JSON.stringify(next);latest.current=next;setStored(next);}
      return true;
    }catch{
      if(ownerCurrent())setError('Memory could not save. Try again.');
      return false;
    }finally{if(ownerCurrent()){lock.current=false;setBusy(false);}}
  },[key,ready,invalidate,calendar]);

  const write=useCallback((change:(before:MemoryEntry[])=>MemoryEntry[],stillCurrent?:()=>boolean)=>commit(before=>{
    const next=change(before.entries);
    if(next===before.entries)return before;
    return {...before,entries:next,managedIds:retainManagedMemory(before.entries,next,before.managedIds)};
  },stillCurrent),[commit]);

  const importCloud=useCallback(async(notes:readonly MemoryEntry[],expectedSnapshot:string)=>{
    let stale=false,invalid=false;
    const ok=await commit(before=>{
      if(JSON.stringify(before.entries)!==expectedSnapshot){stale=true;return before;}
      const result=importManagedMemory(before.entries,before.managedIds,notes,today);
      if('error' in result){invalid=true;return before;}
      return {version:2,...result};
    });
    return {ok:ok&&!stale&&!invalid,stale:stale||invalid};
  },[commit,today]);

  const reconcileCloud=useCallback(async(view:MemorySyncView)=>{
    let removed=0;
    const ok=await commit(before=>{
      const result=reconcileManagedMemory(before.entries,before.managedIds,view);
      if(!result.removed)return before;
      removed=result.removed;
      return {version:2,entries:result.entries,managedIds:result.managedIds};
    });
    if(ok&&removed&&alive.current)setSyncNotice('Cloud change: '+removed+' imported '+(removed===1?'copy was':'copies were')+
      ' removed from this device. Independent local notes were kept. Review the cloud to copy updated notes.');
    return ok;
  },[commit]);

  // Only devices that deliberately imported a cloud copy check for its
  // revocation on future foreground/online events. Never upload automatically.
  const checking=useRef(false);
  const pendingCheck=useRef(false);
  const currentRefresh=useRef<(()=>void)|null>(null);
  useEffect(()=>{
    if(!ready||!stored.managedIds.length)return;
    let active=true;
    let retry:ReturnType<typeof setTimeout>|undefined;
    const refresh=async()=>{
      if(!active||!latest.current.managedIds.length)return;
      if(checking.current){pendingCheck.current=true;return;}
      if(lock.current){
        if(!retry)retry=setTimeout(()=>{retry=undefined;void refresh();},250);
        return;
      }
      checking.current=true;
      try{
        const cloud=await readCloudMemory(userId,today);
        if(!active)return;
        if('view' in cloud){
          setSyncNotice(previous=>previous.startsWith('Could not check')?'':previous);
          const ok=await reconcileCloud(cloud.view);
          if(!ok&&lock.current)pendingCheck.current=true;
          else if(!ok)setSyncNotice('Could not remove outdated cloud copies. Refresh cloud memory to retry.');
        }else setSyncNotice('Could not check cloud copies. Changes on another device will be applied when the connection returns.');
      }finally{
        checking.current=false;
        if(pendingCheck.current){pendingCheck.current=false;currentRefresh.current?.();}
      }
    };
    currentRefresh.current=()=>void refresh();
    // Existing imported copies are the only reason to perform a read without
    // another button tap. Do not read cloud data for independent notes.
    void refresh();
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});
    const web=Platform.OS==='web'&&typeof window!=='undefined';
    const onVisible=()=>{if(document.visibilityState==='visible')void refresh();};
    if(web){window.addEventListener('online',refresh);document.addEventListener('visibilitychange',onVisible);}
    return()=>{active=false;currentRefresh.current=null;if(retry)clearTimeout(retry);subscription.remove();
      if(web){window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',onVisible);}
    };
  },[ready,stored.managedIds.length,userId,today,reconcileCloud]);

  return {entries:stored.entries,managedIds:stored.managedIds,ready,error,syncNotice,busy,write,importCloud,reconcileCloud,verifyCurrent,retry:()=>setReload(v=>v+1)};
}
