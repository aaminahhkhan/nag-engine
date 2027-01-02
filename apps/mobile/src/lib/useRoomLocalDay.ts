import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

export function roomLocalDay(now = new Date()): string {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')].join('-');
}

/** Room keepsakes and furniture use the device's local calendar. */
export function useRoomLocalDay() {
  const [day, setDay] = useState(roomLocalDay);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function syncDay() {
      clearTimeout(timer);
      const now = new Date();
      setDay(roomLocalDay(now));
      const nextDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(syncDay, nextDay.getTime() - now.getTime() + 25);
    }
    syncDay();
    const subscription = AppState.addEventListener('change', status => {
      if (status === 'active') syncDay();
      else clearTimeout(timer);
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);
  return [day, setDay] as const;
}
