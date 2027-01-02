import type {ExactAccountSource} from '@foundation/core/src/planner/accountLocalStorage';
import AsyncStorage from './accountStorage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { readAchievementCard, sameAchievementCard, type AchievementProofCard } from '@foundation/core';

const prefixFor=(owner:string)=>'@lifequest/achievement-proof/v1/'+encodeURIComponent(owner)+'/';
// Serialize a reviewed transfer and local mutations of the same photo across
// same-origin browser tabs. Without Web Locks, recheck the exact bytes just
// before the remote call and rely on the device-local serialized storage queue.
function recordLock<T>(key:string,run:()=>Promise<T>):Promise<T>{
 return Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks
  ?navigator.locks.request('lifequest:achievement-proof:'+key,run):run();
}
type Snapshot={owner:string;cards:AchievementProofCard[];ready:boolean;error:string};
const empty=(owner:string):Snapshot=>({owner,cards:[],ready:false,error:''});

/** Each photo/card has its own account-keyed row. A failed write cannot replace
 * other cards, and a deleted or corrupt card cannot reset the entire archive. */
export function useAchievementProof(owner:string) {
  const [snapshot,setSnapshot]=useState(()=>empty(owner));
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const generation=useRef(0);
  const currentOwner=useRef(owner);currentOwner.current=owner;
  const bytes=useRef(new Map<string,string>());
  const reload=useCallback(async()=>{
    if(lock.current)return;
    const token=++generation.current;
    setSnapshot(empty(owner));
    try{
      const prefix=prefixFor(owner);
      const keys=(await AsyncStorage.getAllKeys()).filter(key=>key.startsWith(prefix));
      const values=await AsyncStorage.multiGet(keys);
      const cards:AchievementProofCard[]=[];
      let damaged=0;const recoveredBytes=new Map<string,string>();
      for(const [key,raw] of values){
        try{
          const card=readAchievementCard(raw?JSON.parse(raw):null);
          if(!card||prefix+card.id!==key){damaged++;continue;}
          cards.push(card);recoveredBytes.set(card.id,raw!);
        }catch{damaged++;}
      }
      if(generation.current===token){bytes.current=recoveredBytes;setSnapshot({owner,cards:cards.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),
        ready:true,error:damaged?'Some saved memories couldn’t be opened; their original data was kept.':''});}
    }catch{
      if(generation.current===token)setSnapshot({...empty(owner),error:'Could not open this device’s memories. Try again.'});
    }
  },[owner]);
  useEffect(()=>{void reload();return()=>{generation.current++;};},[reload]);

  async function save(card:AchievementProofCard){
    if(lock.current||snapshot.owner!==owner||!snapshot.ready)return false;
    lock.current=true;setBusy(true);
    const token=generation.current;
    const current=()=>generation.current===token&&currentOwner.current===owner;
    try{
      const key=prefixFor(owner)+card.id;
      return await recordLock(key,async()=>{
      if(!current())return false;
      if(await AsyncStorage.getItem(key)!==null){
        if(generation.current===token)setSnapshot(s=>({...s,error:'This memory already exists. Open your saved cards.'}));
        return false;
      }
      if(!await AsyncStorage.compareAndSetItem(key,null,JSON.stringify(card),current)){
        if(generation.current===token)setSnapshot(s=>({...s,error:'This memory changed while saving. Reload your memories.'}));return false;
      }
      if(generation.current===token){bytes.current.set(card.id,JSON.stringify(card));setSnapshot(s=>({...s,cards:[card,...s.cards],error:''}));}
      return current();
      });
    }catch{
      if(generation.current===token)setSnapshot(s=>({...s,error:'Could not save the photo and note. Your draft is still open. Try a smaller image or free device storage.'}));
      return false;
    }finally{lock.current=false;if(current())setBusy(false);}
  }

  async function remove(id:string){
    if(lock.current||snapshot.owner!==owner||!snapshot.ready||!snapshot.cards.some(c=>c.id===id))return false;
    lock.current=true;setBusy(true);
    const token=generation.current;
    const current=()=>generation.current===token&&currentOwner.current===owner;
    try{
      const key=prefixFor(owner)+id;
      return await recordLock(key,async()=>{
      if(!current())return false;
      const expected=bytes.current.get(id);
      if(expected===undefined||!await AsyncStorage.compareAndRemoveItem(key,expected,current)){
        if(generation.current===token)setSnapshot(s=>({...s,error:'The saved memory changed. Reload before removing it; no other copy was touched.'}));return false;
      }
      if(generation.current===token){bytes.current.delete(id);setSnapshot(s=>({...s,cards:s.cards.filter(c=>c.id!==id),error:''}));}
      return current();
      });
    }catch{
      if(generation.current===token)setSnapshot(s=>({...s,error:'Could not remove the memory. Try again.'}));
      return false;
    }finally{lock.current=false;if(current())setBusy(false);}
  }

  /** A reviewed reference or upload may hold an old in-memory image after another tab deletes
   * or changes the saved original. Permission to share that reviewed copy is
   * contingent on the exact local record still being present. Local references
   * also receive the exact source bytes for the account-queue CAS. */
  async function transferCurrent<T>(card:AchievementProofCard,transfer:(current:()=>boolean,verifyLocal:()=>Promise<boolean>,source:ExactAccountSource)=>Promise<T>):Promise<{ok:true;value:T}|{ok:false}>{
    if(lock.current||snapshot.owner!==owner||!snapshot.ready)return {ok:false};
    const local=snapshot.cards.find(c=>c.id===card.id),expected=bytes.current.get(card.id);
    if(!local||expected===undefined||!sameAchievementCard(local,card))return {ok:false};
    lock.current=true;setBusy(true);
    const token=generation.current,key=prefixFor(owner)+card.id;
    const current=()=>generation.current===token&&currentOwner.current===owner;
    let stale=false;
    const verifyLocal=async()=>{
      if(!current())return false;
      const raw=await AsyncStorage.getItem(key);
      if(!current())return false;
      if(raw!==expected){stale=true;return false;}
      return true;
    };
    try{
      return await recordLock(key,async()=>{
        if(!await verifyLocal())return {ok:false} as const;
        try{
          const value=await transfer(current,verifyLocal,{key,expected});
          return current()?{ok:true,value} as const:{ok:false} as const;
        }catch(e){if(stale||!current())return {ok:false} as const;throw e;}
      });
    }finally{
      lock.current=false;
      if(current()){
        if(stale)setSnapshot(s=>({...s,error:'The saved memory changed or was removed. Reload before using it; nothing was changed or sent.'}));
        setBusy(false);
      }
    }
  }

  return {...(snapshot.owner===owner?snapshot:empty(owner)),busy,save,remove,reload,transferCurrent};
}
