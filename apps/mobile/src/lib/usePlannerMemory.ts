import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { MemoryEntry } from '@foundation/core';

export function usePlannerMemory(userId: string) {
  const key = `@lifequest/planner-memory/v1/${userId}`;
  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const latest = useRef<MemoryEntry[]>([]);
  const lock = useRef(false);
  useEffect(() => {
    let active=true;
    void AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      const saved: unknown = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(saved) || saved.some(v => !v || typeof v.id!=='string' || typeof v.text!=='string'
        || typeof v.updatedAt!=='string' || typeof v.useInChat!=='boolean')) throw new Error('Invalid memory');
      latest.current=saved;
      setEntries(saved);
      setReady(true);
    }).catch(() => { if (active) setError('Memory could not load. No data was replaced.'); });
    return () => { active=false; };
  },[key]);
  const write = useCallback(async(change:(before: MemoryEntry[])=>MemoryEntry[]) => {
    if (!ready || lock.current) return false;
    lock.current=true; setBusy(true); setError('');
    try {
      const next=change(latest.current);
      if (next===latest.current) return true;
      await AsyncStorage.setItem(key,JSON.stringify(next));
      latest.current=next; setEntries(next);
      return true;
    } catch {
      setError('Memory could not save. Try again.');
      return false;
    } finally {
      lock.current=false; setBusy(false);
    }
  },[ready,key]);
  return { entries, ready, error, busy, write };
}
