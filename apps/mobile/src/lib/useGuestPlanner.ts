import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import {AppState,Platform} from 'react-native';
import {useCallback,useEffect,useRef,useState} from 'react';
import {beginGuestImport,confirmGuestImport,createGuestPlanTask,decodeGuestPlan,editGuestTask,guestTaskSame,guestPlanCopy,reviewGuestTiming,removeGuestTask,reopenGuestImport,toggleGuestTaskOnDay,upsertGuestTask,type GuestPlanStore,type GuestTaskInput,type GuestPlanTask,type GuestImportReview,type GuestTimingReview,type GuestPlanCopy} from '@foundation/core';
const ID_KEY='@lifequest/guest-installation/v1',MODE_KEY='@lifequest/guest-mode/v1',planKey=(id:string)=>'@lifequest/guest-plan/v1/'+id;
const tabMode=(fallback:string|null)=>{if(Platform.OS!=='web'||typeof window==='undefined')return fallback;try{const stored=window.sessionStorage.getItem(MODE_KEY);if(stored==='1'||stored==='0')return stored;const initial=fallback==='1'?'1':'0';window.sessionStorage.setItem(MODE_KEY,initial);return initial;}catch{return fallback;}};
const writeTabMode=(enabled:boolean)=>{if(Platform.OS==='web'&&typeof window!=='undefined')try{window.sessionStorage.setItem(MODE_KEY,enabled?'1':'0');}catch{}};
const localDay=(now=new Date())=>now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(now.getDate()).padStart(2,'0');
async function locked<T>(key:string,work:()=>Promise<T>):Promise<T>{
 return Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks?navigator.locks.request('lifequest:'+key,work):work();
}
export type GuestCopyReview={copy:GuestPlanCopy;installation:string;sourceBytes:string|null;day:string;includeImported:boolean};
/** Distinguish a transient storage operation from a corrupt or unavailable copy. */
export class GuestCopyWaitingError extends Error{}
export function useGuestPlanner(){
 const storeRef=useRef<GuestPlanStore|null>(null),rawRef=useRef<string|null>(null),idRef=useRef<string|null>(null),generation=useRef(0),writeLock=useRef(false),alive=useRef(true),loadedOnce=useRef(false),loadingRef=useRef(false);
 const [ready,setReady]=useState(false),[guestMode,setGuestMode]=useState(false),[store,setStore]=useState<GuestPlanStore|null>(null),[error,setError]=useState<string|null>(null),[damaged,setDamaged]=useState(false),[saving,setSaving]=useState(false),[loading,setLoading]=useState(false),[loadRevision,setLoadRevision]=useState(0),[today,setToday]=useState(localDay);
 const load=useCallback(async(preserveMode=false)=>{
  const token=++generation.current;loadingRef.current=true;setLoading(true);if(!loadedOnce.current)setReady(false);
  try{
   const id=await locked(ID_KEY,async()=>{let i=await AsyncStorage.getItem(ID_KEY);if(!i){i=Crypto.randomUUID();await AsyncStorage.setItem(ID_KEY,i);}return i;});
   const raw=await AsyncStorage.getItem(planKey(id)),next=decodeGuestPlan(raw,id),mode=await AsyncStorage.getItem(MODE_KEY);
   if(!alive.current||token!==generation.current)return;
   idRef.current=id;rawRef.current=raw;storeRef.current=next;setStore(next);setDamaged(false);setToday(localDay());setLoadRevision(n=>n+1);if(!preserveMode||!loadedOnce.current)setGuestMode(tabMode(mode)==='1');setError(null);
  }catch(e){if(alive.current&&token===generation.current){storeRef.current=null;setDamaged(true);setError(e instanceof Error?e.message:'The offline plan could not be read.');}}
  finally{if(alive.current&&token===generation.current){loadedOnce.current=true;loadingRef.current=false;setLoading(false);setReady(true);}}
 },[]);
 useEffect(()=>{alive.current=true;void load();return()=>{alive.current=false;generation.current++;};},[load]);
 useEffect(()=>{
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const changed=(e:StorageEvent)=>{// A peer's plan update must not unmount a local unsent editor or navigate this tab.
   if(e.key===null||e.key===ID_KEY||(idRef.current&&e.key===planKey(idRef.current)))void load(true);};
  window.addEventListener('storage',changed);return()=>window.removeEventListener('storage',changed);
 },[load]);
 useEffect(()=>{const refresh=()=>setToday(localDay());const timer=setInterval(refresh,15000);const sub=AppState.addEventListener('change',state=>{if(state==='active')refresh();});return()=>{clearInterval(timer);sub.remove();};},[]);
 const commit=useCallback(async(change:(s:GuestPlanStore)=>GuestPlanStore,guard:()=>boolean=()=>true):Promise<boolean>=>{
  const current=storeRef.current,id=idRef.current,token=generation.current,expected=rawRef.current;
  if(!current||!id||!ready||damaged||writeLock.current||loadingRef.current)return false;
  if(!guard()){setToday(localDay());setError('The local date changed. Review the current plan again.');return false;}
  writeLock.current=true;setSaving(true);setError(null);
  try{
   const next=change(current);
   if(next===current)return true;
   const bytes=JSON.stringify(next);
   const result=await locked(planKey(id),async()=>{
    if(!alive.current||token!==generation.current||idRef.current!==id)return false;
    if(await AsyncStorage.getItem(planKey(id))!==expected)return false;
    if(!alive.current||token!==generation.current||!guard())return false;
    await AsyncStorage.setItem(planKey(id),bytes);return true;
   });
   if(!alive.current)return false;
   // An exact durable write remains successful even if a different tab reloads
   // the latest plan before this continuation; do not create a duplicate on retry.
   if(token!==generation.current)return result;
   if(!result){setToday(localDay());setError('The offline plan changed in another window or the date changed. Reload it and review again; nothing was overwritten.');return false;}
   rawRef.current=bytes;storeRef.current=next;setStore(next);return true;
  }catch(e){if(alive.current)setError(e instanceof Error?e.message:'Could not save the offline plan.');return false;}
  finally{writeLock.current=false;if(alive.current)setSaving(false);}
 },[ready,damaged]);
 const checkTiming=(s:GuestPlanStore,input:GuestTaskInput,review:GuestTimingReview,excludeId?:string)=>{
  if(review.day!==localDay()||reviewGuestTiming(s.tasks,input,review.day,excludeId).signature!==review.signature)
   throw Error('The saved times or local date changed. Review the current plan again.');
 };
 const addTask=useCallback((input:GuestTaskInput,review:GuestTimingReview)=>commit(s=>{
  checkTiming(s,input,review);return upsertGuestTask(s,createGuestPlanTask(input,Crypto.randomUUID(),new Date().toISOString()));
 },()=>review.day===localDay()),[commit]);
 const editTask=useCallback((reviewed:GuestPlanTask,input:GuestTaskInput,review:GuestTimingReview)=>commit(s=>{
  checkTiming(s,input,review,reviewed.id);return editGuestTask(s,reviewed,input);
 },()=>review.day===localDay()),[commit]);
 const toggleTask=useCallback((reviewed:GuestPlanTask,reviewDay=today)=>commit(s=>{
  if(reviewDay!==localDay())throw Error('The day changed. Review today’s plan first.');
  if(!s.tasks.some(t=>guestTaskSame(t,reviewed)))throw Error('This task changed. Review it again before checking it.');
  return toggleGuestTaskOnDay(s,reviewed.id,reviewDay);
 },()=>reviewDay===localDay()),[commit,today]);
 const removeTask=useCallback((task:GuestPlanTask|string)=>commit(s=>{if(typeof task==='string')return removeGuestTask(s,task);if(!s.tasks.some(t=>guestTaskSame(t,task)))throw Error('This saved task changed. Review it again before deleting.');return removeGuestTask(s,task.id);}),[commit]);
 const beginImport=useCallback((review:GuestImportReview)=>commit(s=>beginGuestImport(s,review)),[commit]);
 const finishImport=useCallback((review:GuestImportReview)=>commit(s=>confirmGuestImport(s,review,new Date().toISOString())),[commit]);
 const resetImport=useCallback((review:GuestImportReview)=>commit(s=>reopenGuestImport(s,review)),[commit]);
 const enterGuest=useCallback(async()=>{try{await AsyncStorage.setItem(MODE_KEY,'1');writeTabMode(true);setGuestMode(true);return true;}catch{setError('Could not open the local planner.');return false;}},[]);
 const leaveGuest=useCallback(async()=>{try{await AsyncStorage.removeItem(MODE_KEY);writeTabMode(false);setGuestMode(false);return true;}catch{setError('Could not leave the local planner.');return false;}},[]);
 const prepareCopy=useCallback((includeImported:boolean):GuestCopyReview=>{
  const installation=idRef.current,sourceBytes=rawRef.current,day=localDay();
  if(!guestMode||damaged)throw Error('The local plan is unavailable. Open or reload the offline plan before reviewing a copy.');
  if(!ready||loadingRef.current||writeLock.current)throw new GuestCopyWaitingError('Wait for the saved local plan before reviewing a copy.');
  if(!installation||!storeRef.current)throw Error('The saved local plan could not be verified. Reload it before reviewing a copy.');
  return {copy:guestPlanCopy(sourceBytes,installation,day,includeImported),installation,sourceBytes,day,includeImported};
 },[guestMode,ready,damaged,store,loading,saving,loadRevision]);
 const verifyCopy=useCallback(async(review:GuestCopyReview):Promise<boolean>=>{
  const token=generation.current,id=review.installation;
  const same=()=>alive.current&&guestMode&&idRef.current===id&&!writeLock.current&&!loadingRef.current&&generation.current===token&&rawRef.current===review.sourceBytes;
  if(!same())return false;
  return locked(planKey(id),async()=>{
   if(!same()||await AsyncStorage.getItem(ID_KEY)!==id)return false;
   const bytes=await AsyncStorage.getItem(planKey(id));
   return same()&&bytes===review.sourceBytes&&await AsyncStorage.getItem(ID_KEY)===id&&same();
  });
 },[guestMode]);
 const reload=useCallback(()=>load(true),[load]);
 return {ready,loading,loadRevision,guestMode,today,tasks:store?.tasks??[],pendingImports:store?.pendingImports??[],importArchive:store?.importArchive??[],error,damaged,saving,addTask,editTask,toggleTask,removeTask,beginImport,finishImport,resetImport,enterGuest,leaveGuest,reload,prepareCopy,verifyCopy:verifyCopy};
}
export type GuestPlannerState=ReturnType<typeof useGuestPlanner>;
