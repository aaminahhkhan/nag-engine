import AsyncStorage from './accountStorage';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readAchievementCard, type AchievementProofCard } from '@foundation/core';

const prefixFor=(owner:string)=>'@lifequest/achievement-proof/v1/'+encodeURIComponent(owner)+'/';
type Snapshot={owner:string;cards:AchievementProofCard[];ready:boolean;error:string};
const empty=(owner:string):Snapshot=>({owner,cards:[],ready:false,error:''});

/** Each photo/card has its own account-keyed row. A failed write cannot replace
 * other cards, and a deleted or corrupt card cannot reset the entire archive. */
export function useAchievementProof(owner:string) {
  const [snapshot,setSnapshot]=useState(()=>empty(owner));
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const generation=useRef(0);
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
    try{
      const key=prefixFor(owner)+card.id;
      if(await AsyncStorage.getItem(key)!==null){
        if(generation.current===token)setSnapshot(s=>({...s,error:'This memory already exists. Open your saved cards.'}));
        return false;
      }
      if(!await AsyncStorage.compareAndSetItem(key,null,JSON.stringify(card),()=>generation.current===token)){
        if(generation.current===token)setSnapshot(s=>({...s,error:'This memory changed while saving. Reload your memories.'}));return false;
      }
      if(generation.current===token){bytes.current.set(card.id,JSON.stringify(card));setSnapshot(s=>({...s,cards:[card,...s.cards],error:''}));}
      return true;
    }catch{
      if(generation.current===token)setSnapshot(s=>({...s,error:'Could not save the photo and note. Your draft is still open. Try a smaller image or free device storage.'}));
      return false;
    }finally{lock.current=false;setBusy(false);}
  }

  async function remove(id:string){
    if(lock.current||snapshot.owner!==owner||!snapshot.ready||!snapshot.cards.some(c=>c.id===id))return false;
    lock.current=true;setBusy(true);
    const token=generation.current;
    try{
      const expected=bytes.current.get(id);
      if(expected===undefined||!await AsyncStorage.compareAndRemoveItem(prefixFor(owner)+id,expected,()=>generation.current===token)){
        if(generation.current===token)setSnapshot(s=>({...s,error:'The saved memory changed. Reload before removing it; no other copy was touched.'}));return false;
      }
      if(generation.current===token){bytes.current.delete(id);setSnapshot(s=>({...s,cards:s.cards.filter(c=>c.id!==id),error:''}));}
      return true;
    }catch{
      if(generation.current===token)setSnapshot(s=>({...s,error:'Could not remove the memory. Try again.'}));
      return false;
    }finally{lock.current=false;setBusy(false);}
  }

  return {...(snapshot.owner===owner?snapshot:empty(owner)),busy,save,remove,reload};
}
