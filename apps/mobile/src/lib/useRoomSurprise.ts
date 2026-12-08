import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { enterRoomSurprise, readSurpriseLedger, type RoomMomentKind, type RoomMomentContext, type PaperStarOrigin } from '@foundation/core';

export function useRoomSurprise(open: boolean, account: string, day: string, context:RoomMomentContext) {
  const [scene, setScene] = useState<{ kind: RoomMomentKind; origin: PaperStarOrigin } | null>(null);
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
      if (active && next.moment) setScene({kind:next.moment,origin:{kind:'natural',id:day+':'+next.ledger.shownAtVisit}});
    }).catch(() => {});
    return () => {active = false;};
  },[open,account,day]);
  return {playing:scene?.kind ?? null, origin:scene?.origin ?? null,
    start:(kind:RoomMomentKind)=>setScene({kind,origin:{kind:'replay'}}),stop:()=>setScene(null)};
}
