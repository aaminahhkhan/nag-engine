import { useEffect, useState } from 'react';

const sampleInterval = 5 * 60_000;

export function roomDaylight(now = new Date()): number {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const dawn = (minutes - 330) / 150; // 05:30 to 08:00
  const dusk = (1230 - minutes) / 210; // 17:00 to 20:30
  return Math.max(0, Math.min(dawn, dusk, 1));
}

/** Device-local ambient light. Paused while the room is out of view. */
export function useRoomDaylight(visible: boolean): number {
  const [daylight, setDaylight] = useState(roomDaylight);

  useEffect(() => {
    if (!visible) return;
    let timer: ReturnType<typeof setTimeout>;
    const sample = () => {
      const now = new Date();
      setDaylight(roomDaylight(now));
      timer = setTimeout(sample, sampleInterval - now.getTime() % sampleInterval);
    };
    sample();
    return () => clearTimeout(timer);
  }, [visible]);

  return daylight;
}
