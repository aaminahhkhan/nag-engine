import {useEffect,useRef,useState} from 'react';
import AsyncStorage from './accountStorage';
import {decodeRoomPhotoAlbum,earnRoomPhotos,emptyRoomPhotoAlbum,mergeRoomPhotoAlbums,parseRoomPhotoProgress,viewRoomPhoto,type RoomPhotoAlbum,type RoomPhotoId} from '@foundation/core';
import {supabase} from './supabase';
const writes=new Map<string,Promise<RoomPhotoAlbum>>();
function update(key:string,change:(album:RoomPhotoAlbum)=>RoomPhotoAlbum){
 const next=(writes.get(key)??Promise.resolve()).catch(()=>{}).then(async()=>{
  const before=decodeRoomPhotoAlbum(await AsyncStorage.getItem(key));const after=change(before);
  if(after!==before)await AsyncStorage.setItem(key,JSON.stringify(after));return after;
 });writes.set(key,next);const clean=()=>{if(writes.get(key)===next)writes.delete(key);};void next.then(clean,clean);return next;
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
  void update(key,album=>earnRoomPhotos(album,level,trust)).then(async local=>{
   if(!live())return;publish(key,local);
   try{
    let remote=await accountProgress(owner,null,live);if(!remote||!live())return;
    // Recover views made offline, but only for IDs the server itself earned.
    for(const id of local.viewed.filter(id=>remote!.album.earned.includes(id)&&!remote!.album.viewed.includes(id))){
     const marked=await accountProgress(owner,id,live);if(!marked||!live())return;remote=marked;
    }
    const merged=await update(key,album=>mergeRoomPhotoAlbums(album,remote!.album));if(live()){publish(key,merged);syncMessage(key,merged,remote.album);}
   }catch{if(live())setSync({key,info:'Account photo sync could not be confirmed. Your saved photos stay available on this device.'});}
  }).catch(()=>{if(live()){setFailure(key);setLoaded(before=>before?.key===key?null:before);}});
  return()=>{active=false;};
 },[key,owner,level,trust,retry]);
 const ready=!!key&&loaded?.key===key&&failure!==key;
 const view=async(id:RoomPhotoId)=>{
  if(!key||!ready||!current(key))throw Error('Photo album is not ready');
  let localFirst=false;let album=await update(key,before=>{localFirst=!before.viewed.includes(id);return viewRoomPhoto(before,id);});publish(key,album);
  try{
   const remote=await accountProgress(owner,id,()=>current(key));if(remote&&current(key)){album=await update(key,before=>mergeRoomPhotoAlbums(before,remote.album));publish(key,album);syncMessage(key,album,remote.album);if(remote.outcome==='viewed')return localFirst&&remote.firstView;}
  }catch{if(current(key))setSync({key,info:'Account photo sync could not be confirmed. Your saved photos stay available on this device.'});}
  if(!current(key))throw Error('Account changed');return localFirst;
 };
 return {ready,album:ready?loaded!.album:emptyRoomPhotoAlbum(),error:failure===key&&key?'Could not read saved photos. Your existing album has not been reset.':'',syncInfo:sync?.key===key?sync.info:'',retry:()=>setRetry(n=>n+1),view};
}
