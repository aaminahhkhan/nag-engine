import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { enterRoomSurprise, readSurpriseLedger, type RoomMomentKind, type RoomMomentContext } from '@foundation/core';

export function useRoomSurprise(open: boolean, account: string, day: string, context:RoomMomentContext) {
  const [playing, setPlaying] = useState<RoomMomentKind | null>(null);
  const roomContext=useRef(context);
  roomContext.current=context;
  const startedForVisit = useRef(false);
  useEffect(() => {
    if (!open || !account || !/^\d{4}-\d{2}-\d{2}$/.test(day) || startedForVisit.current) return;
    startedForVisit.current = true;
    let active = true;
    const key = '@lifequest/room-surprise/v1/' + account;
    void AsyncStorage.getItem(key).then(async raw => {
      if (!active) return;
      const next = enterRoomSurprise(readSurpriseLedger(raw),day,account,roomContext.current);
      await AsyncStorage.setItem(key,JSON.stringify(next.ledger));
      if (active && next.moment) setPlaying(next.moment);
    }).catch(() => {});
    return () => {active = false;};
  },[open,account,day]);
  return {playing, start:(kind:RoomMomentKind)=>setPlaying(kind),stop:()=>setPlaying(null)};
}
