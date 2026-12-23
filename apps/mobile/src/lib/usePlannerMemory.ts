import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { importManagedMemory, reconcileManagedMemory, retainManagedMemory, type MemoryEntry, type MemorySyncView } from '@foundation/core';
import { readCloudMemory } from './memoryCloud';

type StoredMemory={version:2;entries:MemoryEntry[];managedIds:string[]};
const empty=():StoredMemory=>({version:2,entries:[],managedIds:[]});
function decode(raw:string|null):StoredMemory{
  const parsed:unknown=raw?JSON.parse(raw):[];
  const saved:StoredMemory|null=Array.isArray(parsed)?{version:2,entries:parsed,managedIds:[]}:(parsed as StoredMemory|null);
  if(!saved||saved.version!==2||!Array.isArray(saved.entries)||!Array.isArray(saved.managedIds)||
    saved.entries.some(v=>!v||typeof v.id!=='string'||typeof v.text!=='string'||typeof v.updatedAt!=='string'||typeof v.useInChat!=='boolean')||
    saved.managedIds.some(id=>typeof id!=='string'||!saved.entries.some(note=>note.id===id))||
    new Set(saved.managedIds).size!==saved.managedIds.length)throw Error('Invalid memory');
  return saved;
}

/** One atomic local record contains both the notes and imported-copy identity.
 * Legacy arrays load without loss; editing a copied note makes it independent
 * instead of having a future cloud revocation delete the owner's new text. */
export function usePlannerMemory(userId:string,today:string){
  const key='@lifequest/planner-memory/v1/'+userId;
  const [stored,setStored]=useState<StoredMemory>(empty);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const [syncNotice,setSyncNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const latest=useRef<StoredMemory>(empty());
  const lock=useRef(false);
  const alive=useRef(true);
  const currentKey=useRef(key);
  currentKey.current=key;
  useEffect(()=>{
    let active=true;alive.current=true;
    setReady(false);setStored(empty());setError('');setSyncNotice('');
    void AsyncStorage.getItem(key).then(raw=>{
      if(!active)return;
      latest.current=decode(raw);setStored(latest.current);setReady(true);
    }).catch(()=>{if(active)setError('Memory could not load. No data was replaced.');});
    return()=>{active=false;alive.current=false;};
  },[key]);

  const commit=useCallback(async(change:(before:StoredMemory)=>StoredMemory)=>{
    if(!ready||lock.current||currentKey.current!==key)return false;
    lock.current=true;setBusy(true);setError('');
    try{
      const next=change(latest.current);
      if(next===latest.current)return true;
      await AsyncStorage.setItem(key,JSON.stringify(next));
      if(alive.current&&currentKey.current===key){latest.current=next;setStored(next);}
      return true;
    }catch{
      if(alive.current&&currentKey.current===key)setError('Memory could not save. Try again.');
      return false;
    }finally{lock.current=false;if(alive.current&&currentKey.current===key)setBusy(false);}
  },[key,ready]);

  const write=useCallback((change:(before:MemoryEntry[])=>MemoryEntry[])=>commit(before=>{
    const next=change(before.entries);
    if(next===before.entries)return before;
    return {...before,entries:next,managedIds:retainManagedMemory(before.entries,next,before.managedIds)};
  }),[commit]);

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

  return {entries:stored.entries,managedIds:stored.managedIds,ready,error,syncNotice,busy,write,importCloud,reconcileCloud};
}
