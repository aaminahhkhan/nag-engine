import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { roomPoseLayout } from './roomPoseLayout';
import { useEffect, useRef, type ComponentRef } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {windowMomentLine,type WardrobeItemId} from '@foundation/core';
import OutfittedX from './XOutfitLayer';
import { observeRoomForeground, readRoomForeground } from './roomForeground';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';

const figure = require('../../assets/room-props/x-attic-idle.png');

export default function RoomWindowMoment({trust,onEnd,outfit,replay}:{
  trust:number;onEnd:()=>void;outfit?:WardrobeItemId|null;replay:boolean;
}) {
  const returnButton = useRef<ComponentRef<typeof Pressable>>(null);
  const panelRef = usePanelKeyboard(replay ? 'room-window-moment' : null, onEnd);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onEnd();
      return true;
    });
    return () => back.remove();
  }, [onEnd]);

  useEffect(() => {
    if (replay) return;
    let remaining = 8000;
    let startedAt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function pause() {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      remaining = Math.max(0, remaining - (performance.now() - startedAt));
    }
    const unsubscribe = observeRoomForeground(visible => {
      if (!visible) { pause(); return; }
      if (timer !== undefined) return;
      startedAt = performance.now();
      timer = setTimeout(() => {
        if (!readRoomForeground()) { pause(); return; }
        timer = undefined;
        if (Platform.OS === 'web') {
          const button = returnButton.current as unknown as HTMLElement | null;
          if (button?.matches?.(':focus-visible')) return;
        }
        onEnd();
      }, remaining);
    });
    return () => { unsubscribe(); pause(); };
  }, [onEnd, replay]);

  return <View ref={panelRef} pointerEvents={replay?'auto':'box-none'} style={styles.layer} testID="window-moment"
    accessibilityViewIsModal={replay} onAccessibilityEscape={onEnd}
    role={replay && Platform.OS==='web' ? 'dialog' : undefined} aria-modal={replay || undefined}
    accessibilityLabel={replay ? 'A quiet moment by the window' : undefined}>
    <View style={styles.figure} accessible accessibilityRole="image" accessibilityLabel="X turns toward the rainy window">
      <OutfittedX source={figure} outfit={outfit} resizeMode="stretch" style={styles.sprite}/>
    </View>
    <Text style={styles.speech} accessibilityLiveRegion="polite">{windowMomentLine(trust)}</Text>
    <Pressable ref={returnButton} accessibilityRole="button" onPress={onEnd} style={styles.stay}>
      <Text style={styles.label}>Back to room</Text>
    </Pressable>
  </View>;
}
const styles=StyleSheet.create({
  layer:{position:'absolute',top:0,bottom:0,left:0,right:0,zIndex:4},
  figure:{position:'absolute',...roomPoseLayout.window},
  sprite:{width:'100%',height:'100%',transform:[{scaleX:-1}]},
  speech:{position:'absolute',top:'36%',left:'13%',maxWidth:'65%',padding:8,borderRadius:8,
    color:'#322720',backgroundColor:'#ecd8b3',borderColor:'#6c513d',borderWidth:2,fontSize:14},
  stay:{ ...buttonArt.tile, position:'absolute',bottom:'10%',alignSelf:'center',minHeight:44,justifyContent:'center',
    paddingHorizontal:10,
  },
  label:{ ...buttonArt.label, fontSize:14 },
});

