import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { enterRoomSurprise, readSurpriseLedger, type RoomMomentKind, type RoomMomentContext, type PaperStarOrigin } from '@foundation/core';

export function useRoomSurprise(open: boolean, account: string, day: string, context:RoomMomentContext) {
  const [scene, setScene] = useState<{ kind: RoomMomentKind; origin: PaperStarOrigin } | null>(null);
  const roomContext=useRef(context);
  roomContext.current=context;
  const startedForVisit = useRef(false);
  const interacted = useRef(false);
  const yieldToInteraction = useCallback(() => { interacted.current = true; }, []);
  const start = useCallback((kind:RoomMomentKind) => {
    yieldToInteraction();
    setScene({kind,origin:{kind:'replay'}});
  },[yieldToInteraction]);
  const stop = useCallback(() => {
    yieldToInteraction();
    setScene(null);
  },[yieldToInteraction]);
  useEffect(() => {
    if (!open || !account || !/^\d{4}-\d{2}-\d{2}$/.test(day) || startedForVisit.current) return;
    let active = true;
    const key = '@lifequest/room-surprise/v1/' + account;
    void AsyncStorage.getItem(key).then(async raw => {
      if (!active || startedForVisit.current) return;
      startedForVisit.current = true;
      const next = enterRoomSurprise(readSurpriseLedger(raw), day, account, {
        ...roomContext.current,
        allowSurprise: !interacted.current,
      });
      // Decide once on the active visit. A late read can't queue a scene behind
      // tea or a game, and a slow write can't cause a late entrance either.
      if (next.moment) {
        const kind=next.moment;
        setScene(current=>current ?? {kind,origin:{kind:'natural',id:day+':'+next.ledger.shownAtVisit}});
      }
      await AsyncStorage.setItem(key,JSON.stringify(next.ledger));
    }).catch(() => {});
    return () => {active = false;};
  },[open,account,day]);
  return {playing:scene?.kind ?? null, origin:scene?.origin ?? null,
    start,stop,yieldToInteraction};
}
