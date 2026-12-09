import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readStudyLamp, studyLampStorageKey } from '@foundation/core';

const pending = new Map<string, Promise<void>>();

export function useStudyLamp(account: string) {
  const key = studyLampStorageKey(account);
  const [saved, setSaved] = useState<{key: string; lit: boolean} | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  useEffect(() => {
    if (!key) return;
    let active = true;
    setError('');
    void (pending.get(key) ?? Promise.resolve()).catch(() => {}).then(() => AsyncStorage.getItem(key)).then(raw => {
      if (active) setSaved({ key, lit: readStudyLamp(raw) });
    }).catch(() => { if (active) setError('Couldn’t load the lamp setting.'); });
    return () => { active = false; };
  }, [key]);
  const lit = !!key && saved?.key === key && saved.lit;
  const ready = !!key && saved?.key === key;
  async function toggle() {
    if (!key || !ready || lock.current) return;
    lock.current = true;
    setSaving(true);
    setError('');
    const write = AsyncStorage.setItem(key, lit ? 'unlit' : 'lit');
    pending.set(key, write);
    try {
      await write;
      setSaved(current => current?.key === key ? { key, lit: !lit } : current);
    } catch {
      setError('Couldn’t save the lamp setting. Try again.');
    } finally {
      if (pending.get(key) === write) pending.delete(key);
      lock.current = false;
      setSaving(false);
    }
  }
  return { lit, ready, saving, error, toggle };
}
