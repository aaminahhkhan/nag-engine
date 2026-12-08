import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { changeDeskFocus, deskRemaining, readDeskFocus, type DeskAction, type DeskFocus } from '@foundation/core';

export function useDeskFocus(accountId: string) {
  const key = '@lifequest/desk-focus/v1/' + accountId;
  const [state,setState]=useState<DeskFocus>({kind:'idle'});
  const [ready,setReady]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [now,setNow]=useState(Date.now);
  const latest=useRef<DeskFocus>({kind:'idle'});
  const pending=useRef(false);
  useEffect(()=>{
    let active=true;
    setReady(false);
    void AsyncStorage.getItem(key).then(raw=>{
      if (!active) return;
      latest.current=readDeskFocus(raw);
      setState(latest.current);
      setNow(Date.now());
      setReady(true);
    }).catch(()=>{if(active)setError('Couldn’t load the saved timer. Close and reopen the room to retry.');});
    return ()=>{active=false;};
  },[key]);
  const act=useCallback(async(command:DeskAction)=>{
    if (!ready||pending.current) return false;
    const wall=Date.now();
    const before=latest.current;
    const next=changeDeskFocus(before,command,wall);
    if(next===before) return false;
    pending.current=true;
    setSaving(true);
    setError('');
    try {
      await AsyncStorage.setItem(key,JSON.stringify(next));
      latest.current=next;
      setState(next);
      setNow(wall);
      return true;
    } catch {
      setError('Couldn’t save that timer change. Try again.');
      return false;
    } finally {
      pending.current=false;
      setSaving(false);
    }
  },[key,ready]);
  const seconds=Math.ceil(deskRemaining(state,now)/1000);
  const ticking = state.kind==='running' && seconds>0;
  useEffect(()=>{
    if (!ticking) return;
    const update=()=>setNow(Date.now());
    const timer=setInterval(update,500);
    const foreground=AppState.addEventListener('change',next=>{ if(next==='active') update(); });
    return ()=>{clearInterval(timer);foreground.remove();};
  },[state,ticking]); // One interval for this timer, not one new interval each tick.
  return {state,seconds,act,ready,saving,error};
}
