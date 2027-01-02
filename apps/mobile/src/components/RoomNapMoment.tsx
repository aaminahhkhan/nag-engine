import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { roomPoseLayout } from './roomPoseLayout';
import type {WardrobeItemId} from '@foundation/core';
import OutfittedX from './XOutfitLayer';
import { observeRoomForeground, readRoomForeground } from './roomForeground';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';

const sleepingX = require('../../assets/room-moments/nap-back.webp');
const sittingX = require('../../assets/room-moments/nap-sit-up.webp');
const awakeX = require('../../assets/room-props/x-attic-idle.png');
type Phase = 'asleep' | 'stirring' | 'awake';
type Reply = 'comfy' | 'nothing';
const naturalNapMs = 3800;
const stirringMs = 1050;

export default function RoomNapMoment({foreground,reduceMotion,onEnd,outfit,replay}:{
  foreground:boolean;reduceMotion:boolean;onEnd:(awake:boolean)=>void;outfit?:WardrobeItemId|null;replay:boolean;
}) {
  const [phase, setPhase] = useState<Phase>('asleep');
  const [nudged, setNudged] = useState(false);
  const [letSleep, setLetSleep] = useState(false);
  const [reply, setReply] = useState<Reply | null>(null);
  const dismiss = useCallback(() => onEnd(phase === 'awake'), [onEnd, phase]);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => back.remove();
  }, [dismiss]);

  const panelRef = usePanelKeyboard(replay ? 'room-nap-moment' : null, dismiss,
    [phase, letSleep, reply].join(':'));
  const breath = useRef(new Animated.Value(.38)).current;
  const rise = useRef(new Animated.Value(0)).current;
  const keepReplayFocus = useCallback(() => {
    if (!replay || Platform.OS !== 'web') return;
    const panel = panelRef.current as unknown as HTMLElement | null;
    const active = panel?.ownerDocument.activeElement;
    if (!panel || !active || !panel.contains(active) || !active.matches('[data-testid^="nap-phase-"]')) return;
    // Back remains actionable during sleep, stirring and the reply.
    panel.querySelector<HTMLElement>('[data-testid="nap-replay-exit"]')?.focus({preventScroll:true});
  }, [panelRef, replay]);

  useEffect(()=>{
    if(phase === 'awake') return;
    let remaining = phase === 'asleep' ? naturalNapMs : stirringMs;
    let startedAt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let finished = false;
    function pause() {
      if (timer === undefined) return;
      clearTimeout(timer);
      timer = undefined;
      remaining = Math.max(0, remaining - (performance.now() - startedAt));
    }
    const stopObserving = observeRoomForeground(visible => {
      if (!visible) { pause(); return; }
      if (finished || timer !== undefined) return;
      startedAt = performance.now();
      timer = setTimeout(() => {
        if (!readRoomForeground()) { pause(); return; }
        timer = undefined;
        finished = true;
        keepReplayFocus();
        setPhase(phase === 'asleep' ? 'stirring' : 'awake');
      }, remaining);
    });
    return () => { stopObserving(); pause(); };
  },[phase,keepReplayFocus]);

  useEffect(()=>{
    if(!foreground || reduceMotion || phase !== 'asleep') return;
    const quiet = Animated.loop(Animated.sequence([
      Animated.timing(breath,{toValue:.92,duration:1150,useNativeDriver:true,isInteraction:false}),
      Animated.timing(breath,{toValue:.38,duration:1400,useNativeDriver:true,isInteraction:false}),
    ]));
    quiet.start();
    return () => quiet.stop();
  },[breath,foreground,phase,reduceMotion]);

  useEffect(()=>{
    if(phase !== 'awake' || reduceMotion) return;
    rise.setValue(0);
    const gettingUp = Animated.timing(rise,{toValue:1,duration:300,useNativeDriver:true,isInteraction:false});
    gettingUp.start();
    return () => gettingUp.stop();
  },[phase,reduceMotion,rise]);

  function nudge() {
    if(phase !== 'asleep' || letSleep || !readRoomForeground()) return;
    keepReplayFocus();
    setNudged(true);
    setPhase('stirring');
  }

  function answer(choice: Reply) {
    keepReplayFocus();
    setReply(choice);
  }

  const line = phase === 'stirring' ? (nudged ? 'Mm. I’m up…' : '…Hm?')
    : phase !== 'awake' ? ''
    : reply === 'comfy' ? 'I was. Might nap here again.'
    : reply === 'nothing' ? 'Good. Then you definitely didn’t hear me snore.'
    : nudged ? 'Oh. I was only going to close my eyes for a second.'
    : 'You were here the whole time? …Did I snore?';

  return <View ref={panelRef} pointerEvents={replay?'auto':'box-none'} style={styles.layer} testID="rug-nap-moment"
    accessibilityViewIsModal={replay} onAccessibilityEscape={dismiss}
    role={replay && Platform.OS==='web' ? 'dialog' : undefined} aria-modal={replay || undefined}
    accessibilityLabel={replay ? 'X’s mat nap' : undefined}>
    {phase !== 'awake' && <View pointerEvents="none" style={styles.groundShadow}/>}
    {phase === 'awake' ? <Animated.View style={[styles.awake,
      !reduceMotion && {opacity:rise.interpolate({inputRange:[0,1],outputRange:[.7,1]})}]}
      accessible accessibilityRole="image" accessibilityLabel="X is awake and standing on the rug"><OutfittedX source={awakeX} outfit={outfit} style={styles.full}/></Animated.View>
      : <Pressable style={styles.figure} accessibilityRole="button" testID="nap-phase-figure"
        accessibilityLabel={phase === 'asleep' ? (letSleep ? 'X is asleep on his back' : 'X is asleep on his back. Wake X gently') : 'X is sitting up on the rug'}
        disabled={phase !== 'asleep' || letSleep} onPress={nudge}>
        <Image source={phase === 'asleep' ? sleepingX : sittingX} style={styles.sprite} resizeMode="contain" accessible={false} />
      </Pressable>}
    {phase === 'asleep' && !reduceMotion && <Animated.Text accessible={false} aria-hidden
      style={[styles.breath,{opacity:breath}]}>z</Animated.Text>}
    {!!line && <View pointerEvents="none" style={[styles.speech, phase === 'stirring' && styles.stirSpeech]}>
      <Text style={styles.speechText} accessibilityLiveRegion="polite">{line}</Text>
    </View>}
    <View style={styles.actions}>
      {phase === 'awake' && reply === null && <>
        <Pressable accessibilityRole="button" style={styles.button} testID="nap-phase-comfy" onPress={()=>answer('comfy')}>
          <Text style={styles.label}>You looked comfy</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.button} testID="nap-phase-nothing" onPress={()=>answer('nothing')}>
          <Text style={styles.label}>I didn’t see a thing</Text>
        </Pressable>
      </>}
      {phase === 'asleep' && !letSleep && <Pressable accessibilityRole="button" style={styles.button}
        testID="nap-phase-let-sleep" onPress={()=>{keepReplayFocus();setLetSleep(true);}}>
        <Text style={styles.label}>Let him sleep</Text>
      </Pressable>}
      {phase === 'asleep' && letSleep && <Text style={styles.quiet} accessibilityLiveRegion="polite">Letting him sleep</Text>}
      {(replay || phase === 'awake') && <Pressable accessibilityRole="button"
        testID="nap-replay-exit" style={[styles.button, phase === 'awake' && styles.exit]} onPress={dismiss}>
        <Text style={styles.label}>Back to room</Text>
      </Pressable>}
    </View>
  </View>;
}

const styles=StyleSheet.create({
  full:{width:'100%',height:'100%'},
  layer:{position:'absolute',top:0,right:0,bottom:0,left:0,zIndex:4},
  figure:{position:'absolute',...roomPoseLayout.nap},
  sprite:{width:'100%',height:'100%',transform:[{scaleX:-1}]},
  groundShadow:{position:'absolute',left:'44%',bottom:'21.4%',width:'26%',height:'4%',
    borderRadius:28,backgroundColor:'#271a22',opacity:.27,transform:[{rotate:'-24deg'}]},
  awake:{position:'absolute',...roomPoseLayout.rug},
  breath:{position:'absolute',left:'66%',bottom:'37%',color:'#fae3aa',fontSize:14,fontWeight:'800',
    textShadowColor:'#402e25',textShadowRadius:3},
  speech:{position:'absolute',bottom:'43%',left:'12%',maxWidth:'76%',paddingHorizontal:8,paddingVertical:6,
    backgroundColor:'#f3e2c4',borderColor:'#382d28',borderWidth:2,borderRadius:8},
  stirSpeech:{bottom:'36%',left:'44%',maxWidth:'60%'},
  speechText:{fontSize:14,lineHeight:19,color:'#2a211e',fontWeight:'600'},
  actions:{position:'absolute',bottom:'6%',left:12,right:12,flexDirection:'row',flexWrap:'wrap',gap:7,justifyContent:'center'},
  button:{ ...buttonArt.tile, minHeight:44,justifyContent:'center',
    paddingHorizontal:9
  },
  quiet:{color:'#f5e8c7',fontSize:13,padding:8,backgroundColor:'#302921',borderRadius:6},
  exit:{ ...buttonArt.primary },
  label:{ ...buttonArt.label, fontSize:13 },
});

