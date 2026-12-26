import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from './accountStorage';
import { interactWithRoom, roomLivingFromUnknown, roomFurnitureReply, roomFurnitureStatus, ROOM_LIVING_DEFAULT,
  type RoomLivingAction, type RoomLivingState } from '@foundation/core';

function todayLocal(today = new Date()): string {
  return [today.getFullYear(), String(today.getMonth()+1).padStart(2,'0'),
    String(today.getDate()).padStart(2,'0')].join('-');
}
function readRoomLiving(raw: string | null): RoomLivingState {
  if (raw === null) return ROOM_LIVING_DEFAULT;
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== 'object' || !parsed || Array.isArray(parsed)) throw Error('Invalid room settings');
  return roomLivingFromUnknown(parsed);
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
  const session=useRef<{key:string;tail:Promise<unknown>}|null>(null);
  const [readyKey,setReadyKey]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [line,setLine]=useState('Make yourself comfortable.');
  const recent=useRef<string[]>([]);
  useEffect(()=>{
    const scope={key,tail:Promise.resolve()};
    session.current=scope;
    setReadyKey(null);
    recent.current=[];
    setError('');
    setLine('Make yourself comfortable.');
    void AsyncStorage.getItem(key).then(raw=>{
      if(session.current!==scope)return;
      setState(readRoomLiving(raw));
      setReadyKey(key);
    }).catch(()=>{
      if(session.current!==scope)return;
      setError('Could not load saved room settings. Reopen the room to retry.');
    });
    return ()=>{if(session.current===scope)session.current=null;};
  },[key]);
  const interact=useCallback((action:RoomLivingAction,speakerAvailable=true)=>{
    const scope=session.current;
    if(readyKey!==key||scope?.key!==key)return Promise.resolve(undefined);
    const active=()=>session.current===scope;
    const apply=async()=>{
      if(!active())return undefined;
      const raw=await AsyncStorage.getItem(key);
      const localDay=todayLocal();
      const result=interactWithRoom(readRoomLiving(raw),action,localDay);
      if(!active())return undefined;
      if(result.changed&&!(await AsyncStorage.compareAndSetItem(key,raw,JSON.stringify(result.state),active))) {
        const latest=readRoomLiving(await AsyncStorage.getItem(key));
        if(active()) {
          setState(latest);
          setError('Room settings changed in another window. Try touching the object again.');
        }
        return undefined;
      }
      if(!active())return undefined;
      setError('');
      setDay(localDay);
      setState(result.state);
      const reply=result.line?(speakerAvailable?roomFurnitureReply(action,result,recent.current):roomFurnitureStatus(action,result)):'';
      if(reply){if(speakerAvailable)recent.current=[...recent.current.slice(-39),reply];setLine(reply);}
      return {...result,line:reply};
    };
    // Serialize the read and write across active web tabs. The byte compare also
    // protects the account queue and detects conflicts on browsers without locks.
    const pending=scope.tail.then(()=>
      Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks
        ? navigator.locks.request('lifequest:'+key,apply) : apply(),
    ).catch(()=>{
      if(active())setError('Could not update this object. Saved room settings were left untouched.');
      return undefined;
    });
    scope.tail=pending;
    return pending;
  },[key,readyKey]);
  const ready=readyKey===key;
  return {state:ready?state:ROOM_LIVING_DEFAULT,interact,line,error,ready,wateredToday:ready&&state.wateredOn===day};
}
