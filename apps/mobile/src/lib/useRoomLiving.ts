import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { interactWithRoom, roomLivingFromUnknown, ROOM_LIVING_DEFAULT,
  type RoomLivingAction, type RoomLivingState } from '@foundation/core';

function todayLocal(): string {
  const today = new Date();
  return [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'),
    String(today.getDate()).padStart(2,'0')].join('-');
}
export function useRoomLiving(ownerKey: string) {
  const key='@lifequest/room-living/v1/'+ownerKey;
  const [state,setState]=useState<RoomLivingState>(ROOM_LIVING_DEFAULT);
  const [readyKey,setReadyKey]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [line,setLine]=useState('X: “There are little things to do around here.”');
  useEffect(()=>{
    let active=true;
    setReadyKey(null);
    setError('');
    void AsyncStorage.getItem(key).then(raw=>{
      if(!active)return;
      let parsed:unknown=null;
      if(raw) {
        try { parsed=JSON.parse(raw) as unknown; }
        catch { setError('Some room settings could not be read. Defaults are displayed.'); }
      }
      setState(roomLivingFromUnknown(parsed));
      setReadyKey(key);
    }).catch(()=>{
      if(!active)return;
      setError('Could not load saved room settings. Try again after reopening the room.');
      setReadyKey(null);
    });
    return ()=>{active=false;};
  },[key]);
  useEffect(()=>{
    if(readyKey!==key)return;
    void AsyncStorage.setItem(key,JSON.stringify(state)).catch(()=>{
      setError('Could not save room changes on this device.');
    });
  },[key,readyKey,state]);
  const interact=useCallback((action:RoomLivingAction):string|undefined=>{
    if(readyKey!==key)return undefined;
    const result=interactWithRoom(state,action,todayLocal());
    if(result.changed)setState(result.state);
    setLine(result.line);
    return result.line;
  },[key,readyKey,state]);
  return {state,interact,line,error,ready:readyKey===key};
}
