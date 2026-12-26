import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import { blueHourHome as blue } from '../theme/blueHourHome';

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
    const tween = Animated.timing(phase, {
      toValue: 1, duration: 185, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web',
    });
    tween.start();
    return () => tween.stop();
  }, [allowed, phase, trigger]);
  return <Animated.View testID={testID} style={[style, allowed && {
    opacity: phase.interpolate({inputRange:[0,1],outputRange:[.76,1]}),
    transform:[{translateY:phase.interpolate({inputRange:[0,1],outputRange:[5,0]})}],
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
    const tween = Animated.timing(fill, {
      toValue: target, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: false,
    });
    tween.start();
    return () => tween.stop();
  }, [allowed, fill, target]);
  return <View accessibilityRole="progressbar" accessibilityLabel="Today’s task progress"
    accessibilityValue={{min:0,max:total,now:count}} aria-valuemin={0} aria-valuemax={total} aria-valuenow={count} style={styles.track}>
    <Animated.View testID={fillTestID} style={[styles.fill, {
      width: allowed ? fill.interpolate({inputRange:[0,100],outputRange:['0%','100%']}) : `${target}%`,
    }]}/>
  </View>;
}

const glints = [{ x:-8, y:-5, size:4 },{ x:26, y:-4, size:4 },{ x:24, y:21, size:3 }];
export function RewardGlint({ label }: { label: string }) {
  const allowed = useBlueHourMotion();
  const phase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!allowed) return;
    const tween = Animated.timing(phase, {
      toValue: 1, duration: 480, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web',
    });
    tween.start();
    return () => { tween.stop(); phase.setValue(0); };
  }, [allowed, phase]);
  return <View style={styles.reward} testID="confirmed-reward-glint">
    <View style={styles.pixels} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.starAcross}/><View style={styles.starDown}/><View style={styles.starCenter}/>
      {allowed && glints.map(({x,y,size})=><Animated.View key={x} testID="reward-glint-particle"
        style={[styles.glint,{width:size,height:size,opacity:phase.interpolate({inputRange:[0,.12,1],outputRange:[0,1,0]}),
          transform:[{translateX:phase.interpolate({inputRange:[0,1],outputRange:[0,x-8]})},
            {translateY:phase.interpolate({inputRange:[0,1],outputRange:[0,y-8]})}]}]}/>)}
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
