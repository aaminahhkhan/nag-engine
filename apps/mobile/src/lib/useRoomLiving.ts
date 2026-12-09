import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { interactWithRoom, roomLivingFromUnknown, ROOM_LIVING_DEFAULT,
  type RoomLivingAction, type RoomLivingState } from '@foundation/core';

const pending=new Map<string,Promise<void>>();
export function useRoomLiving(ownerKey:string, localDay:string, enabled:boolean) {
  const key='@lifequest/room-living/v1/'+ownerKey;
  const [saved,setSaved]=useState<{key:string;state:RoomLivingState}|null>(null);
  const latest=useRef<typeof saved>(null);
  const [error,setError]=useState('');
  const [line,setLine]=useState('“Make yourself at home.” — X');
  useEffect(()=>{
    if(!enabled||!ownerKey)return;
    let active=true;
    setError('');
    setLine('“Make yourself at home.” — X');
    void (pending.get(key)??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.getItem(key)).then(raw=>{
      if(!active)return;
      let data:unknown=null;
      try {data=JSON.parse(raw??'null');} catch {setError('Some room choices couldn’t be read.');}
      latest.current={key,state:roomLivingFromUnknown(data)};
      setSaved(latest.current);
    }).catch(()=>{if(active)setError('Your room choices couldn’t load.');});
    return()=>{active=false;};
  },[key,ownerKey,enabled]);
  const ready=enabled&&saved?.key===key;
  const state=ready?saved!.state:ROOM_LIVING_DEFAULT;
  function interact(action:RoomLivingAction) {
    if(!ready||latest.current?.key!==key||!/^\d{4}-\d{2}-\d{2}$/.test(localDay))return;
    const result=interactWithRoom(latest.current.state,action,localDay);
    setLine(result.line);
    if(!result.changed)return;
    latest.current={key,state:result.state};
    setSaved(latest.current);
    setError('');
    const write=(pending.get(key)??Promise.resolve()).catch(()=>{}).then(()=>AsyncStorage.setItem(key,JSON.stringify(result.state)));
    pending.set(key,write);
    void write.catch(()=>{if(latest.current?.key===key)setError('This room choice couldn’t save on this device.');})
      .finally(()=>{if(pending.get(key)===write)pending.delete(key);});
  }
  return {state,interact,line,error,ready,localDay};
}
export type RoomLiving = ReturnType<typeof useRoomLiving>;
