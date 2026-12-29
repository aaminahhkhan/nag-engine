import { useEffect, useEffectEvent } from 'react';
import { BackHandler, Platform } from 'react-native';

/** Route Android Back through the active room interaction's own exit. */
export function useRoomAndroidBack(dismiss: (() => void) | null) {
  const active = dismiss !== null;
  const onBack = useEffectEvent(() => {
    if (!dismiss) return false;
    dismiss();
    return true;
  });
  useEffect(() => {
    if (Platform.OS !== 'android' || !active) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => onBack());
    return () => listener.remove();
  }, [active]);
}
