import { useLayoutEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from './accountStorage';
import { emptyPaperStarMemory, keepPaperStar, markPaperStarTeaser, paperStarStorageKey, readWritablePaperStarMemory,
  type PaperStarMemory, type PaperStarOrigin } from '@foundation/core';

export function usePaperStarJar(account: string) {
  const key = paperStarStorageKey(account);
  const activeJar = useRef<{ key: string } | null>(null);
  const [loaded, setLoaded] = useState<{ key: string; memory: PaperStarMemory | null } | null>(null);

  useLayoutEffect(() => {
    if (!key) return;
    const scope = { key };
    activeJar.current = scope;
    setLoaded(null);
    void AsyncStorage.getItem(key).then(raw => {
      if (activeJar.current === scope) setLoaded({ key, memory: readWritablePaperStarMemory(raw) });
    }).catch(() => {
      if (activeJar.current === scope) setLoaded({ key, memory: null });
    });
    return () => { activeJar.current = null; };
  }, [key]);

  const memory = loaded?.key === key ? loaded?.memory : undefined;
  const ready = !!memory;
  async function save(change: (before: PaperStarMemory) => PaperStarMemory) {
    const scope = activeJar.current;
    if (!key || !ready || scope?.key !== key) throw Error('Keepsakes aren’t ready');
    const isCurrent = () => activeJar.current === scope;
    const update = async () => {
      if (!isCurrent()) throw Error('The room changed');
      const raw = await AsyncStorage.getItem(key);
      const before = readWritablePaperStarMemory(raw);
      if (!before) throw Error('Saved paper stars could not be read');
      const after = change(before);
      if (after !== before && !await AsyncStorage.compareAndSetItem(key, raw, JSON.stringify(after), isCurrent)) {
        throw Error('Saved paper stars changed');
      }
      if (!isCurrent()) throw Error('The room changed');
      setLoaded({ key, memory: after });
      return after;
    };
    const locks = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.locks : undefined;
    return locks ? locks.request('lifequest:' + key, update) : update();
  }

  return {
    ready,
    error: memory === null,
    memory: memory ?? emptyPaperStarMemory,
    markTeaser: (origin: PaperStarOrigin) => save(before => markPaperStarTeaser(before, origin)),
    keep: (ownsJar: boolean, origin: PaperStarOrigin) => save(before => keepPaperStar(before, ownsJar, origin)),
  };
}
