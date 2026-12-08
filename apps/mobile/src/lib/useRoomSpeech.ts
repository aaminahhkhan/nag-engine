import { useCallback, useEffect, useRef, useState } from 'react';
import { queueRoomSpeech, roomLineReadingMs, type RoomSpeechLine } from '@foundation/core';

export function useRoomSpeech() {
  const [queue, setQueue] = useState<RoomSpeechLine[]>([]);
  const shown = queue[0] ?? null;
  const seen = useRef(new Set<string>());
  const enqueue = useCallback((...lines: RoomSpeechLine[]) => {
    const fresh = lines.filter(line => {
      if (seen.current.has(line.id)) return false;
      seen.current.add(line.id);
      return true;
    });
    if (fresh.length) setQueue(current => queueRoomSpeech(current,fresh));
  },[]);
  const clear = useCallback(() => setQueue([]),[]);
  useEffect(() => {
    if (!shown) return;
    // The current object stays the same when another beat is queued, so it
    // keeps its allocated reading time instead of restarting or being replaced.
    const timer = setTimeout(() => setQueue(current=>current[0]?.id === shown.id ? current.slice(1) : current),
      roomLineReadingMs(shown.text));
    return () => clearTimeout(timer);
  },[shown]);
  return {shown,enqueue,clear};
}
