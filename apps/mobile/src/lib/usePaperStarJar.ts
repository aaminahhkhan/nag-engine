import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { emptyPaperStarMemory, keepPaperStar, markPaperStarTeaser, paperStarStorageKey, readPaperStarMemory,
  type PaperStarMemory, type PaperStarOrigin } from '@foundation/core';

const writes = new Map<string, Promise<unknown>>();
function update(key: string, change: (before: PaperStarMemory) => PaperStarMemory) {
  const next = (writes.get(key) ?? Promise.resolve()).catch(() => {}).then(async () => {
    const before = readPaperStarMemory(await AsyncStorage.getItem(key));
    const after = change(before);
    if (after !== before) await AsyncStorage.setItem(key, JSON.stringify(after));
    return after;
  });
  writes.set(key,next);
  const clean = () => { if (writes.get(key) === next) writes.delete(key); };
  void next.then(clean,clean);
  return next;
}

export function usePaperStarJar(account: string) {
  const key = paperStarStorageKey(account);
  const [loaded,setLoaded] = useState<{key:string;memory:PaperStarMemory} | null>(null);
  useEffect(() => {
    if (!key) return;
    let active = true;
    const loading = () => AsyncStorage.getItem(key);
    void (writes.get(key) ?? Promise.resolve()).catch(() => {}).then(loading).then(raw => {
      if(active) setLoaded({key,memory:readPaperStarMemory(raw)});
    }).catch(() => {});
    return () => { active=false; };
  },[key]);
  const ready = key !== null && loaded?.key === key;
  const save = async (change: (before: PaperStarMemory) => PaperStarMemory) => {
    if (!key || !ready) throw new Error('Keepsakes aren’t ready');
    const memory = await update(key,change);
    setLoaded(current=>current?.key===key ? {key,memory} : current);
    return memory;
  };
  return {
    ready,
    memory:ready ? loaded.memory : emptyPaperStarMemory,
    markTeaser:(origin:PaperStarOrigin)=>save(before=>markPaperStarTeaser(before,origin)),
    keep:(ownsJar:boolean,origin:PaperStarOrigin)=>save(before=>keepPaperStar(before,ownsJar,origin)),
  };
}
