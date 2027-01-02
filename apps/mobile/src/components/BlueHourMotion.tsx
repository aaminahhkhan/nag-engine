import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { boundedCubicOut, startBoundedMotion, type MotionEnvironment } from '../lib/boundedMotion';

const motionQuery = '(prefers-reduced-motion: reduce)';

function canAnimateOnWeb() {
  return Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

export function useBlueHourMotion() {
  // Start still on native until the OS setting is known.
  const [enabled, setEnabled] = useState(() => canAnimateOnWeb() && !window.matchMedia(motionQuery).matches);
  useEffect(() => {
    if (canAnimateOnWeb()) {
      const media = window.matchMedia(motionQuery);
      const update = () => setEnabled(!media.matches);
      update();
      media.addEventListener('change', update);
      return () => media.removeEventListener('change', update);
    }
    if (Platform.OS === 'web') return;
    let live = true;
    let receivedEvent = false;
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => {
      receivedEvent = true;
      if (live) setEnabled(!reduced);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (live && !receivedEvent) setEnabled(!reduced);
    }).catch(() => undefined);
    return () => { live = false; sub.remove(); };
  }, []);
  return enabled;
}

/**
 * RN Web Animated.timing uses Date.now() internally. Returning to a tab,
 * a system clock correction or a QA clock rebase can make its cubic easing
 * extrapolate far outside the screen. Use a monotonic visual clock on web
 * and keep the native animation driver for actual device transitions.
 */
function browserMotionEnvironment(): MotionEnvironment {
  return {
    now: () => window.performance.now(),
    visible: () => document.visibilityState !== 'hidden',
    requestFrame: callback => window.requestAnimationFrame(callback),
    cancelFrame: id => window.cancelAnimationFrame(id),
    onInterrupt: settle => {
      document.addEventListener('visibilitychange', settle);
      const events = ['blur', 'focus', 'pagehide', 'pageshow'] as const;
      for (const event of events) window.addEventListener(event, settle);
      return () => {
        document.removeEventListener('visibilitychange', settle);
        for (const event of events) window.removeEventListener(event, settle);
      };
    },
  };
}

export function animateBlueHourValue(value: Animated.Value, to: number, duration: number, nativeDriver: boolean) {
  if (Platform.OS === 'web') {
    // A browser without a monotonic frame source remains usable; never
    // reintroduce the civil-clock fallback for that exceptional environment.
    if (typeof window === 'undefined' || typeof document === 'undefined' ||
        typeof window.performance?.now !== 'function' || typeof window.requestAnimationFrame !== 'function' ||
        typeof window.cancelAnimationFrame !== 'function') {
      value.setValue(to);
      return () => {};
    }
    let active = true;
    let stop = () => {};
    value.stopAnimation(from => {
      if (active) stop = startBoundedMotion(from, to, duration, next => value.setValue(next), browserMotionEnvironment());
    });
    return () => { active = false; stop(); };
  }
  const tween = Animated.timing(value, {
    toValue: to, duration, easing: boundedCubicOut, useNativeDriver: nativeDriver,
  });
  tween.start();
  return () => tween.stop();
}

export function BlueHourReveal({ children, trigger, style, still = false, enter = false, testID }: {
  children: ReactNode; trigger: string; style?: StyleProp<ViewStyle>; still?: boolean; enter?: boolean; testID?: string;
}) {
  const allowed = useBlueHourMotion() && !still;
  const previous = useRef<string | undefined>(enter ? undefined : trigger);
  const phase = useRef(new Animated.Value(1)).current;
  useLayoutEffect(() => {
    const changed = previous.current !== trigger;
    previous.current = trigger;
    if (!changed || !allowed) {
      phase.setValue(1);
      return;
    }
    phase.setValue(0);
    return animateBlueHourValue(phase, 1, 185, Platform.OS !== 'web');
  }, [allowed, phase, trigger]);
  return <Animated.View testID={testID} style={[style, allowed && {
    opacity: phase.interpolate({inputRange:[0,1],outputRange:[.76,1],extrapolate:'clamp'}),
    transform:[{translateY:phase.interpolate({inputRange:[0,1],outputRange:[5,0],extrapolate:'clamp'})}],
  }]}>{children}</Animated.View>;
}

export function BlueHourProgress({ count, total, fillTestID='agenda-progress-fill' }: { count: number; total: number; fillTestID?:string }) {
  const allowed = useBlueHourMotion();
  const target = Math.max(0, Math.min(100, total ? count * 100 / total : 0));
  const fill = useRef(new Animated.Value(target)).current;
  useEffect(() => {
    if (!allowed) {
      fill.setValue(target);
      return;
    }
    return animateBlueHourValue(fill, target, 280, false);
  }, [allowed, fill, target]);
  return <View accessibilityRole="progressbar" accessibilityLabel="Today’s task progress"
    accessibilityValue={{min:0,max:total,now:count}} aria-valuemin={0} aria-valuemax={total} aria-valuenow={count} style={styles.track}>
    <Animated.View testID={fillTestID} style={[styles.fill, {
      width: allowed ? fill.interpolate({inputRange:[0,100],outputRange:['0%','100%'],extrapolate:'clamp'}) : `${target}%`,
    }]}/>
  </View>;
}

const glints = [{ x:-8, y:-5, size:4 },{ x:26, y:-4, size:4 },{ x:24, y:21, size:3 }];
export function RewardGlint({ label }: { label: string }) {
  const allowed = useBlueHourMotion();
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!allowed) return;
    const stop = animateBlueHourValue(phase, 1, 480, Platform.OS !== 'web');
    return () => { stop(); phase.setValue(0); };
  }, [allowed, phase]);
  return <View style={styles.reward} testID="confirmed-reward-glint">
    <View style={styles.pixels} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.starAcross}/><View style={styles.starDown}/><View style={styles.starCenter}/>
      {allowed && glints.map(({x,y,size})=><Animated.View key={x} testID="reward-glint-particle"
        style={[styles.glint,{width:size,height:size,opacity:phase.interpolate({inputRange:[0,.12,1],outputRange:[0,1,0],extrapolate:'clamp'}),
          transform:[{translateX:phase.interpolate({inputRange:[0,1],outputRange:[0,x-8],extrapolate:'clamp'})},
            {translateY:phase.interpolate({inputRange:[0,1],outputRange:[0,y-8],extrapolate:'clamp'})}]}]}/>)}
    </View>
    <Text accessibilityLiveRegion="polite" style={styles.rewardLabel}>{label}</Text>
  </View>;
}

const styles = StyleSheet.create({
  track:{height:8,borderRadius:4,overflow:'hidden',backgroundColor:meaning.done.surface},
  fill:{height:8,backgroundColor:meaning.done.ink,borderBottomWidth:2,borderBottomColor:'#3c7052'},
  reward:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:9,paddingHorizontal:12,
    borderColor:blue.tileBorder,borderWidth:1,borderRadius:6,backgroundColor:blue.tile},
  pixels:{width:20,height:20},
  starAcross:{position:'absolute',top:7,left:2,width:16,height:6,backgroundColor:blue.gold},
  starDown:{position:'absolute',top:2,left:7,width:6,height:16,backgroundColor:blue.gold},
  starCenter:{position:'absolute',top:8,left:8,width:4,height:4,backgroundColor:blue.cream},
  glint:{position:'absolute',left:8,top:8,backgroundColor:blue.gold},
  rewardLabel:{color:blue.cream,lineHeight:20,fontWeight:'700',flex:1},
});
