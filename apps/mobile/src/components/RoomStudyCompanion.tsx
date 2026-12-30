import {useEffect, useRef, useState} from 'react';
import {Animated, Easing, Platform, StyleSheet, View} from 'react-native';
import type {PlayerCompanionId} from '@foundation/core';
import PlayerCompanionArt from './PlayerCompanionArt';

export default function RoomStudyCompanion({
  id, name, roomWidth, roomHeight, visible, moving,
}: {
  id: PlayerCompanionId;
  name: string;
  roomWidth: number;
  roomHeight: number;
  visible: boolean;
  moving: boolean;
}) {
  const [progress] = useState(() => new Animated.Value(0));
  const settled = useRef(false);
  useEffect(() => {
    if (!moving || settled.current) return;
    let walk: Animated.CompositeAnimation | undefined;
    const timer = setTimeout(() => {
      walk = Animated.timing(progress, {
        toValue: 1,
        duration: 1300,
        easing: Easing.linear,
        useNativeDriver: Platform.OS !== 'web',
        isInteraction: false,
      });
      walk.start(({finished}) => {
        if (finished) settled.current = true;
      });
    }, 4500);
    return () => {
      clearTimeout(timer);
      walk?.stop();
    };
  }, [moving, progress]);

  if (!visible || roomWidth === 0 || roomHeight === 0) return null;
  const scale = 1.5;
  const size = 16 * scale;
  const hop = id === 'moss' ? 5 * scale : 2 * scale;
  return <Animated.View
    accessible accessibilityRole="image" accessibilityLabel={name + ' in X’s room'}
    testID="room-study-companion" pointerEvents="none"
    style={[styles.companion, {
      left: roomWidth * .67 - size / 2, top: roomHeight * .65 - 15 * scale, width: size, height: size,
      transform: [
        {translateX: progress.interpolate({inputRange:[0,1],outputRange:[0,-roomWidth * .09]})},
        {translateY: progress.interpolate({inputRange:[0,1],outputRange:[0,-roomHeight * .023]})},
      ],
    }]}>
    <View style={styles.shadow} />
    <Animated.View testID="room-study-companion-body" style={{transform:[{translateY:progress.interpolate({
      inputRange:[0,.16,.33,.50,.67,.84,1], outputRange:[0,-hop,0,-hop,0,-hop,0],
    })}]}}>
      <PlayerCompanionArt id={id} scale={scale} />
    </Animated.View>
  </Animated.View>;
}

const styles = StyleSheet.create({
  companion: {position:'absolute'},
  shadow: {position:'absolute',bottom:0,left:'15%',right:'15%',height:4,borderRadius:5,backgroundColor:'#25132870'},
});
