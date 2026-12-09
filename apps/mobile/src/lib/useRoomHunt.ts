import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { huntProgress, initialHunt, inspectHuntSpot, ROOM_HUNT_CLUES, type HuntSpot, type HuntState } from '@foundation/core';

const pending = new Map<string, Promise<void>>();
type Save = { key: string; state: HuntState | null };

function read(raw: string | null): HuntState | null {
  if (!raw) return null;
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value)) return null;
  const found = ROOM_HUNT_CLUES.filter(clue => value.includes(clue.id)).map(clue => clue.id);
  return { found, finished: found.length === ROOM_HUNT_CLUES.length };
}

export function useRoomHunt(account: string, enabled: boolean) {
  const key = '@lifequest/room-hunt/v1/' + account;
  const [saved, setSaved] = useState<Save | null>(null);
  const draft = useRef<Save | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!enabled || !account) return;
    let active = true;
    setError('');
    void (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(() => AsyncStorage.getItem(key)).then(raw => {
      let state: HuntState | null;
      try { state = read(raw); } catch { state = null; }
      if (active) { draft.current = {key,state}; setSaved(draft.current); }
    }).catch(() => {
      if (active) setError('Your clue list couldn’t load.');
    });
    return () => { active = false; };
  }, [account, enabled, key]);
  function save(state: HuntState) {
    draft.current = {key,state};
    setSaved(draft.current);
    setError('');
    const write = (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(() => AsyncStorage.setItem(key,JSON.stringify(state.found)));
    pending.set(key,write);
    void write.catch(() => {
      if (draft.current?.key === key) setError('Clues couldn’t save on this device.');
    }).finally(() => {
      if (pending.get(key) === write) pending.delete(key);
    });
  }
  function begin() {
    if (enabled && draft.current?.key === key && !draft.current.state) save(initialHunt());
  }
  function inspect(spot: HuntSpot) {
    const current = draft.current;
    if (!enabled || current?.key !== key || !current.state) return null;
    const result = inspectHuntSpot(current.state, spot);
    if (!result.discovered.length) return null;
    save(result.state);
    return { id: result.discovered[0].id, complete: result.state.finished };
  }
  const state = saved?.key === key ? saved.state : null;
  const progress = state ? huntProgress(state) : null;
  const ready = enabled && saved?.key === key;
  const has = (spot: HuntSpot) => ROOM_HUNT_CLUES.some(clue => clue.spot === spot && state?.found.includes(clue.id));
  return { ready, progress, state, begin, inspect, has, error };
}
