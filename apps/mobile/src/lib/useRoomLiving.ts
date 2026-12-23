import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { interactWithRoom, roomLivingFromUnknown, roomFurnitureReply, roomFurnitureStatus, ROOM_LIVING_DEFAULT,
  type RoomLivingAction, type RoomLivingState } from '@foundation/core';

function todayLocal(today = new Date()): string {
  return [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'),
    String(today.getDate()).padStart(2,'0')].join('-');
}
export function useRoomLiving(ownerKey: string) {
  const key='@lifequest/room-living/v1/'+ownerKey;
  const [day,setDay]=useState(todayLocal);
  useEffect(()=>{
    let timer:ReturnType<typeof setTimeout>;
    function syncDay() {
      clearTimeout(timer);
      const now=new Date();
      setDay(todayLocal(now));
      const nextDay=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1);
      timer=setTimeout(syncDay,nextDay.getTime()-now.getTime()+25);
    }
    syncDay();
    const subscription=AppState.addEventListener('change',status=>{if(status==='active')syncDay();});
    return ()=>{clearTimeout(timer);subscription.remove();};
  },[]);
  const [state,setState]=useState<RoomLivingState>(ROOM_LIVING_DEFAULT);
  const current=useRef(ROOM_LIVING_DEFAULT);
  const [readyKey,setReadyKey]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [line,setLine]=useState('Make yourself comfortable.');
  const recent=useRef<string[]>([]);
  useEffect(()=>{
    let active=true;
    setReadyKey(null);
    recent.current=[];
    setError('');
    void AsyncStorage.getItem(key).then(raw=>{
      if(!active)return;
      let parsed:unknown=null;
      if(raw) {
        try { parsed=JSON.parse(raw) as unknown; }
        catch { setError('Saved room settings could not be read. Nothing was overwritten. Reopen the room to retry.'); return; }
      }
      current.current=roomLivingFromUnknown(parsed);
      setState(current.current);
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
  const interact=useCallback((action:RoomLivingAction,speakerAvailable=true)=>{
    if(readyKey!==key)return undefined;
    const localDay=todayLocal();
    setDay(localDay);
    const result=interactWithRoom(current.current,action,localDay);
    if(result.changed){current.current=result.state;setState(result.state);}
    const reply=result.line?(speakerAvailable?roomFurnitureReply(action,result,recent.current):roomFurnitureStatus(action,result)):'';
    if(reply){if(speakerAvailable)recent.current=[...recent.current.slice(-39),reply];setLine(reply);}
    return {...result,line:reply};
  },[key,readyKey]);
  const ready=readyKey===key;
  return {state:ready?state:ROOM_LIVING_DEFAULT,interact,line,error,ready,wateredToday:ready&&state.wateredOn===day};
}
