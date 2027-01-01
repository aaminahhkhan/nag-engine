import {useEffect,useRef,useState} from 'react';
import {Platform} from 'react-native';
import AsyncStorage from './accountStorage';
import {decodeRoomPhotoAlbum,earnRoomPhotos,emptyRoomPhotoAlbum,mergeRoomPhotoAlbums,parseRoomPhotoProgress,viewRoomPhoto,type RoomPhotoAlbum,type RoomPhotoId} from '@foundation/core';
import {supabase} from './supabase';
type PhotoUpdate={before:RoomPhotoAlbum;after:RoomPhotoAlbum};
const writes=new Map<string,Promise<PhotoUpdate>>();

function update(key:string,change:(album:RoomPhotoAlbum)=>RoomPhotoAlbum,isCurrent:()=>boolean,signal?:AbortSignal){
 const apply=async():Promise<PhotoUpdate>=>{
  for(let attempt=0;attempt<3;attempt++){
   if(!isCurrent())break;
   const raw=await AsyncStorage.getItem(key);
   if(!isCurrent())break;
   const before=decodeRoomPhotoAlbum(raw);
   const after=change(before);
   if(after===before||await AsyncStorage.compareAndSetItem(key,raw,JSON.stringify(after),isCurrent)){
    return {before,after};
   }
  }
  throw Error('Saved photos changed before this update was applied.');
 };
 const next=(writes.get(key)??Promise.resolve()).catch(()=>{}).then(()=>
  Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks
   ?navigator.locks.request('lifequest:'+key,{signal},apply):apply());
 writes.set(key,next);
 const clean=()=>{if(writes.get(key)===next)writes.delete(key);};
 void next.then(clean,clean);
 return next;
}
const accountId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function accountProgress(owner:string,view:RoomPhotoId|null,isCurrent:()=>boolean){
 if(!supabase||!accountId.test(owner)||!isCurrent())return null; // offline room fixtures are never transmitted
 const before=await supabase.auth.getSession();if(before.error)throw Error('Could not check session');
 if(!isCurrent()||before.data.session?.user.id!==owner)return null;
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),3000);
 try{
  const {data,error}=await supabase.rpc('x_room_photo_progress',{p_view:view,expected_owner:owner}).abortSignal(abort.signal);
  const receipt=parseRoomPhotoProgress(data,owner);if(error||!receipt)throw Error('Unconfirmed photo progress');
  const after=await supabase.auth.getSession();if(!isCurrent()||after.error||after.data.session?.user.id!==owner)return null;
  return receipt;
 }finally{clearTimeout(timer);}
}
/** Ready local album remains usable offline. Only original art IDs earned by
 * the account's canonical progression are synchronized; legacy local earns
 * are preserved and never used to forge a server unlock. */
export function useRoomPhotos(owner:string,level:number|null,trust:number|null){
 const key=owner.trim()?'@lifequest/room-photos/v1/'+owner:null;
 const [loaded,setLoaded]=useState<{key:string;album:RoomPhotoAlbum}|null>(null),[failure,setFailure]=useState<string|null>(null),[sync,setSync]=useState<{key:string;info:string}|null>(null),[retry,setRetry]=useState(0);
 const latest=useRef(key);latest.current=key;const mounted=useRef(false);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const current=(expected:string)=>mounted.current&&latest.current===expected;
 const publish=(expected:string,album:RoomPhotoAlbum)=>{if(current(expected))setLoaded({key:expected,album});};
 const syncMessage=(expected:string,local:RoomPhotoAlbum,remote:RoomPhotoAlbum)=>{if(current(expected))setSync({key:expected,info:local.earned.some(id=>!remote.earned.includes(id))?'Some earlier photos are still saved on this device only.':'Original photo unlocks are saved to your account.'});};
 useEffect(()=>{
  if(!key)return;let active=true;setFailure(null);setSync(null);
  const live=()=>active&&current(key);
  void update(key,album=>earnRoomPhotos(album,level,trust),live).then(async ({after:local})=>{
   if(!live())return;publish(key,local);
   try{
    let remote=await accountProgress(owner,null,live);if(!remote||!live())return;
    // Recover views made offline, but only for IDs the server itself earned.
    for(const id of local.viewed.filter(id=>remote!.album.earned.includes(id)&&!remote!.album.viewed.includes(id))){
     const marked=await accountProgress(owner,id,live);if(!marked||!live())return;remote=marked;
    }
    const {after:merged}=await update(key,album=>mergeRoomPhotoAlbums(album,remote!.album),live);
    if(live()){publish(key,merged);syncMessage(key,merged,remote.album);}
   }catch{if(live())setSync({key,info:'Account photo sync could not be confirmed. Your saved photos stay available on this device.'});}
  }).catch(()=>{if(live()){setFailure(key);setLoaded(before=>before?.key===key?null:before);}});
  return()=>{active=false;};
 },[key,owner,level,trust,retry]);
 const ready=!!key&&loaded?.key===key&&failure!==key;
 const confirmFirstView=async(ownerKey:string,id:RoomPhotoId)=>{
  const active=()=>current(ownerKey);
  try{
   const remote=await accountProgress(owner,id,active);
   if(remote&&active()){
    const {after:merged}=await update(ownerKey,album=>mergeRoomPhotoAlbums(album,remote.album),active);
    if(active()){
     publish(ownerKey,merged);
     syncMessage(ownerKey,merged,remote.album);
     if(remote.outcome==='viewed')return remote.firstView;
    }
   }
  }catch{if(active())setSync({key:ownerKey,info:'Account photo sync could not be confirmed. Your saved photos stay available on this device.'});}
  return true;
 };
 const view=async(id:RoomPhotoId,signal:AbortSignal)=>{
  if(!key||!ready||!current(key))throw Error('Photo album is not ready');
  const active=()=>current(key)&&!signal.aborted;
  const {before,after}=await update(key,album=>viewRoomPhoto(album,id),active,signal);
  if(!active())throw Error('Photo inspection closed');
  publish(key,after);
  // The earned photo opens after the local receipt. Only X's first-view reaction
  // needs to wait for the account receipt, and a repeat view has no new write.
  const reaction=before.viewed.includes(id)?Promise.resolve(false):confirmFirstView(key,id);
  return {reaction};
 };
 return {ready,album:ready?loaded!.album:emptyRoomPhotoAlbum(),error:failure===key&&key?'Could not read saved photos. Your existing album has not been reset.':'',syncInfo:sync?.key===key?sync.info:'',retry:()=>setRetry(n=>n+1),view};
}
