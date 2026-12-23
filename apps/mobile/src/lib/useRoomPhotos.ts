import {useEffect,useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {decodeRoomPhotoAlbum,earnRoomPhotos,emptyRoomPhotoAlbum,viewRoomPhoto,type RoomPhotoAlbum,type RoomPhotoId} from '@foundation/core';

const writes=new Map<string,Promise<RoomPhotoAlbum>>();
function update(key:string,change:(album:RoomPhotoAlbum)=>RoomPhotoAlbum){
  const next=(writes.get(key)??Promise.resolve()).catch(()=>{}).then(async()=>{
    const before=decodeRoomPhotoAlbum(await AsyncStorage.getItem(key));
    const after=change(before);
    if(after!==before)await AsyncStorage.setItem(key,JSON.stringify(after));
    return after;
  });
  writes.set(key,next);
  const clean=()=>{if(writes.get(key)===next)writes.delete(key);};
  void next.then(clean,clean);return next;
}
/** Per-account private storage; no cloud writes or trust/coin mutation. */
export function useRoomPhotos(owner:string,level:number|null,trust:number|null){
  const key=owner.trim()?'@lifequest/room-photos/v1/'+owner:null;
  const [loaded,setLoaded]=useState<{key:string;album:RoomPhotoAlbum}|null>(null);
  const [failure,setFailure]=useState<string|null>(null);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!key)return;
    let active=true;setFailure(null);
    void update(key,album=>earnRoomPhotos(album,level,trust)).then(album=>{
      if(active)setLoaded({key,album});
    }).catch(()=>{if(active){setFailure(key);setLoaded(before=>before?.key===key?null:before);}});
    return()=>{active=false;};
  },[key,level,trust,retry]);
  const ready=!!key&&loaded?.key===key&&failure!==key;
  const view=async(id:RoomPhotoId)=>{
    if(!key||!ready)throw new Error('Photo album is not ready');
    let first=false;
    const album=await update(key,before=>{first=!before.viewed.includes(id);return viewRoomPhoto(before,id);});
    setLoaded(before=>before?.key===key?{key,album}:before);
    return first;
  };
  return {ready,album:ready?loaded!.album:emptyRoomPhotoAlbum(),error:failure===key&&key?'Could not read saved photos. Your existing album has not been reset.':'',retry:()=>setRetry(n=>n+1),view};
}
