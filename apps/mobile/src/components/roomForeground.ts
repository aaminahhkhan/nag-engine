import { AppState, Platform } from 'react-native';

export function readRoomForeground() {
  return Platform.OS === 'web' && typeof document !== 'undefined'
    ? document.visibilityState !== 'hidden'
    : AppState.currentState == null || AppState.currentState === 'active';
}

/** Subscribe directly so timers can be cancelled before React renders. */
export function observeRoomForeground(sync: (foreground: boolean) => void) {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const onVisibilityChange = () => sync(readRoomForeground());
    document.addEventListener('visibilitychange', onVisibilityChange);
    onVisibilityChange();
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }
  const sub = AppState.addEventListener('change', next => sync(next === 'active'));
  sync(readRoomForeground());
  return () => sub.remove();
}
