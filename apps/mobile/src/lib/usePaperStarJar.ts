import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from './accountStorage';
import { emptyPaperStarMemory, keepPaperStar, markPaperStarTeaser, paperStarStorageKey, readWritablePaperStarMemory,
  type PaperStarMemory, type PaperStarOrigin } from '@foundation/core';

export function usePaperStarJar(account: string) {
  const key = paperStarStorageKey(account);
  const activeJar = useRef<{ key: string; read: number } | null>(null);
  const [loaded, setLoaded] = useState<{ key: string; memory: PaperStarMemory | null } | null>(null);

  const refresh = useCallback(() => {
    const scope = activeJar.current;
    if (!key || scope?.key !== key) return;
    const read = ++scope.read;
    const publish = (memory: PaperStarMemory | null) => {
      if (activeJar.current === scope && scope.read === read) setLoaded({ key, memory });
    };
    void AsyncStorage.getItem(key)
      .then(raw => publish(readWritablePaperStarMemory(raw)))
      .catch(() => publish(null));
  }, [key]);

  useLayoutEffect(() => {
    if (!key) return;
    activeJar.current = { key, read: 0 };
    setLoaded(null);
    refresh();
    const browser = Platform.OS === 'web' && typeof window !== 'undefined' ? window : null;
    const onStorage = (event: StorageEvent) => {
      if (event.key === key && event.storageArea === browser?.localStorage) refresh();
    };
    browser?.addEventListener('storage', onStorage);
    return () => {
      browser?.removeEventListener('storage', onStorage);
      activeJar.current = null;
    };
  }, [key, refresh]);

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
      if (!before) {
        refresh();
        throw Error('Saved paper stars could not be read');
      }
      const after = change(before);
      if (after !== before && !await AsyncStorage.compareAndSetItem(key, raw, JSON.stringify(after), isCurrent)) {
        throw Error('Saved paper stars changed');
      }
      if (!isCurrent()) throw Error('The room changed');
      refresh();
      return after;
    };
    const locks = Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.locks : undefined;
    return locks ? locks.request('lifequest:' + key, update) : update();
  }

  return {
    ready,
    refresh,
    error: memory === null,
    memory: memory ?? emptyPaperStarMemory,
    markTeaser: (origin: PaperStarOrigin) => save(before => markPaperStarTeaser(before, origin)),
    keep: (ownsJar: boolean, origin: PaperStarOrigin) => save(before => keepPaperStar(before, ownsJar, origin)),
  };
}
