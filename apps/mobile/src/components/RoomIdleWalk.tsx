import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { WardrobeItemId } from '@foundation/core';
import WalkingRoomSprite from './WalkingRoomSprite';
import OutfittedX from './XOutfitLayer';
import { roomPoseLayout } from './roomPoseLayout';

const chair = require('../../assets/room-props/x-attic-chair.png');
const chairFloor = { x: .825, y: .688 };
const rugFloor = { x: .5375, y: .76 };
type Spot = 'chair' | 'rug';
type Beat = 'rise' | 'walk' | 'sit';

export default function RoomIdleWalk({ from, size: room, outfit, onArrive }: {
  from: Spot;
  size: { width: number; height: number };
  outfit?: WardrobeItemId | null;
  onArrive: (spot: Spot) => void;
}) {
  const [beat, setBeat] = useState<Beat>(from === 'chair' ? 'rise' : 'walk');
  const progress = useMemo(() => new Animated.Value(0), [beat]);
  const stride = useRef(new Animated.Value(0)).current;
  const ready = room.width > 0 && room.height > 0;
  const towardRug = from === 'chair';
  const target = towardRug ? 'rug' : 'chair';

  useEffect(() => {
    if (!ready) return;
    const step = Animated.loop(Animated.sequence([1, 0].map(toValue => Animated.timing(stride, {
      toValue, duration: 145, useNativeDriver: true, isInteraction: false,
    }))));
    if (beat === 'walk') step.start();
    const motion = Animated.timing(progress, {
      toValue: 1, duration: beat === 'walk' ? 810 : 290, easing: Easing.linear,
      useNativeDriver: true, isInteraction: false,
    });
    let active = true;
    motion.start(({ finished }) => {
      if (!active || !finished) return;
      if (beat === 'rise') setBeat('walk');
      else if (beat === 'walk' && target === 'chair') setBeat('sit');
      else onArrive(target);
    });
    return () => {
      active = false;
      motion.stop();
      step.stop();
    };
  }, [beat, onArrive, progress, ready, stride, target]);

  const width = room.width * .245;
  const height = room.height * .216;
  const start = towardRug ? chairFloor : rugFloor;
  const end = towardRug ? rugFloor : chairFloor;
  const angle = progress.interpolate({ inputRange: [0, 1], outputRange:
    beat === 'rise' ? ['0deg', '-9deg'] : ['-9deg', '0deg'] });
  const label = beat === 'rise' ? 'X is getting up from the chair'
    : beat === 'sit' ? 'X sits down in the chair' : 'X walks toward the ' + target;

  return <View pointerEvents="none" style={StyleSheet.absoluteFill}>
    {beat === 'walk' ? <Animated.View testID="room-idle-actor" accessible accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.actor, {
        width, height, left: start.x * room.width - width / 2, top: start.y * room.height - height,
        transform: [
          { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, (end.x - start.x) * room.width] }) },
          { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, (end.y - start.y) * room.height] }) },
        ],
      }]}>
      <WalkingRoomSprite width={width} height={height} stride={stride} facing={towardRug ? -1 : 1} outfit={outfit}/>
    </Animated.View> : <Animated.View testID="room-idle-actor" accessible accessibilityRole="image"
      accessibilityLabel={label} style={[styles.actor, roomPoseLayout.chair, { transform: [
        { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: beat === 'rise' ? [0, -5] : [-5, 0] }) },
        { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: beat === 'rise' ? [0, 6] : [6, 0] }) },
        { rotate: angle },
      ] }]}>
      <OutfittedX source={chair} outfit={outfit} pose="seated" style={styles.sprite}/>
    </Animated.View>}
  </View>;
}

const styles = StyleSheet.create({
  actor: { position: 'absolute', zIndex: 2 },
  sprite: { width: '100%', height: '100%' },
});
