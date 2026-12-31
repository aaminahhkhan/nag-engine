import {useCallback,useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import storage from './accountStorage';
import {applyAchievementNoteReview,decodeAchievementNotes,type AchievementNotes,type AchievementNoteReview} from '@foundation/core';

const keyFor=(owner:string)=>'@lifequest/achievement-notes/v1/'+owner;
type Snapshot={owner:string;book:AchievementNotes|null;error:string};
const blank=(owner:string):Snapshot=>({owner,book:null,error:''});

/** Separate exact-owner written archive. Photo evidence and its optional
 * backup never read this key, and account deletion/export explicitly own it. */
export function useAchievementNotes(owner:string){
 const [snapshot,setSnapshot]=useState(()=>blank(owner)),[busy,setBusy]=useState(false);
 const scope=useRef({owner,generation:0,alive:true});scope.current.owner=owner;
 const locked=useRef(false),bytes=useRef<string|null>(null),key=keyFor(owner);
 const reload=useCallback(async()=>{
   if(locked.current)return;
   const generation=++scope.current.generation;
   const current=()=>scope.current.alive&&scope.current.owner===owner&&scope.current.generation===generation;
   setSnapshot(blank(owner));
   try{
    const raw=await storage.getItem(key);if(!current())return;
    const book=decodeAchievementNotes(raw,owner);
    if(!book){setSnapshot({owner,book:null,error:'Could not read the saved written memories. The original bytes were kept. Export Plans and notes or retry.'});return;}
    bytes.current=raw;setSnapshot({owner,book,error:''});
   }catch{if(current())setSnapshot({owner,book:null,error:'Could not open your written memories. Try again.'});}
 },[owner,key]);
 useEffect(()=>{scope.current.alive=true;void reload();return()=>{scope.current.alive=false;scope.current.generation++;};},[reload]);
 const save=async(review:AchievementNoteReview):Promise<{ok:true}|{ok:false;error:string}>=>{
   if(locked.current||snapshot.owner!==owner||!snapshot.book)return {ok:false,error:'Reload your written memories before saving.'};
   const generation=scope.current.generation,current=()=>scope.current.alive&&scope.current.owner===owner&&scope.current.generation===generation;
   if(!current())return {ok:false,error:'The account changed. Nothing was saved.'};
   locked.current=true;setBusy(true);
   try{
    const result=applyAchievementNoteReview(review,snapshot.book,owner,new Date().toISOString());if('error'in result)return {ok:false,error:result.error};
    const expected=bytes.current,next=JSON.stringify(result.book);
    const commit=()=>storage.compareAndSetItem(key,expected,next,current);
    const saved=Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?await navigator.locks.request('lifequest:'+key,commit):await commit();
    if(!saved||!current()){
      if(current())setSnapshot(s=>({...s,error:'The saved written memories changed or are unavailable. Reload before trying again; nothing was overwritten.'}));
      return {ok:false,error:'The saved written memories changed or are unavailable. Reload before trying again; nothing was overwritten.'};
    }
    bytes.current=next;setSnapshot({owner,book:result.book,error:''});return {ok:true};
   }catch{return {ok:false,error:'Could not save this written memory. Your review remains open.'};}
   finally{locked.current=false;if(current())setBusy(false);}
 };
 return {...(snapshot.owner===owner?snapshot:blank(owner)),busy,reload,save};
}
