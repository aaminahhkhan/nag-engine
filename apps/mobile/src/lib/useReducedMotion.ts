import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

const query = '(prefers-reduced-motion: reduce)';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => Platform.OS === 'web'
    ? typeof window !== 'undefined' && window.matchMedia(query).matches
    : true);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const preference = window.matchMedia(query);
      const change = (event: MediaQueryListEvent) => setReduced(event.matches);
      preference.addEventListener('change', change);
      return () => preference.removeEventListener('change', change);
    }
    let active = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', enabled => {
      active = false;
      setReduced(enabled);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (active) setReduced(enabled);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  return reduced;
}
