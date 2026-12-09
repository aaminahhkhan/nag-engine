import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { worldPalette } from '../theme/worldPalette';

type GameState = 'ready' | 'playing' | 'finished';
const DURATION = 25;
const SQUARES = 9;
// Stars drift between different visible places in the actual room sky and
// window. The illustrated backdrop stays visible throughout the activity.
const starLocations = [
  {left:'18%',top:'22%'},{left:'29%',top:'16%'},{left:'48%',top:'24%'},
  {left:'13%',top:'31%'},{left:'37%',top:'33%'},{left:'59%',top:'29%'},
  {left:'22%',top:'40%'},{left:'46%',top:'44%'},{left:'68%',top:'38%'},
] as const;
function nextStar(index: number, turn: number): number {
  return (index * 7 + turn * 5 + 3) % SQUARES;
}
export default function FallingStarsPanel({ ownerKey, onClose }: {
  ownerKey: string; onClose: () => void;
}) {
  const [phase, setPhase] = useState<GameState>('ready');
  const [seconds, setSeconds] = useState(DURATION);
  const [score, setScore] = useState(0);
  const [missed, setMissed] = useState(0);
  const [turn, setTurn] = useState(0);
  const [star, setStar] = useState(4);
  const [best, setBest] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const shine = useRef(new Animated.Value(.64)).current;
  useEffect(()=>{
    if(phase!=='playing')return;
    const animation=Animated.loop(Animated.sequence([
      Animated.timing(shine,{toValue:1,duration:430,useNativeDriver:true,isInteraction:false}),
      Animated.timing(shine,{toValue:.64,duration:460,useNativeDriver:true,isInteraction:false}),
    ]));
    animation.start();
    return ()=>animation.stop();
  },[phase,shine]);
  const deadlineRef = useRef(0);
  const clockRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const key = '@lifequest/falling-stars/v1/' + ownerKey;

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      const n = Number(raw);
      setBest(raw !== null && Number.isSafeInteger(n) && n >= 0 ? n : 0);
      setLoaded(true);
    }).catch(() => { if (active) setError('Could not load your best score.'); });
    return () => { active = false; };
  }, [key]);
  useEffect(() => {
    if (phase !== 'playing') return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setSeconds(left);
      if (left === 0) {
        setPhase('finished');
      } else {
        setTurn(previous => previous + 1);
        setStar(previous => nextStar(previous, left));
      }
    };
    clockRef.current = setInterval(tick, 1000);
    return () => {
      if (clockRef.current) clearInterval(clockRef.current);
      clockRef.current = null;
    };
  }, [phase]);
  useEffect(() => {
    if (phase !== 'finished' || score <= best) return;
    setBest(score);
    if (loaded) AsyncStorage.setItem(key, String(score))
      .catch(() => setError('Could not save your best score.'));
  }, [phase, score, best, key, loaded]);

  function start() {
    setScore(0); setMissed(0); setTurn(0); setStar(4);
    setSeconds(DURATION);
    deadlineRef.current = Date.now() + DURATION * 1000;
    setPhase('playing');
  }
  function tap(index: number) {
    if (phase !== 'playing' || Date.now() >= deadlineRef.current) return;
    if (index !== star) { setMissed(n => n + 1); return; }
    setScore(n => n + 1);
    setTurn(n => n + 1);
    setStar(current => nextStar(current, turn + 1));
  }
  function button(label: string, fn: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" disabled={disabled} onPress={fn}
      style={({pressed}) => [styles.button, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>;
  }
  return <View style={styles.root} pointerEvents="box-none" accessibilityLabel="Catch falling stars inside X's room">
    {phase==='playing' && <Animated.View style={[
      styles.starLocation,{left:starLocations[star].left,top:starLocations[star].top,opacity:shine},
    ]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Catch glowing star"
        onPress={()=>tap(star)} style={({pressed})=>[styles.catchStar,pressed&&styles.pressed]}>
        <Text style={styles.star}>✦</Text>
      </Pressable>
    </Animated.View>}
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>Falling stars</Text>
      {button('‹ Back', onClose)}
    </View>
    <View style={styles.dock}>
      <View style={styles.scoreRow}>
        <Text style={styles.score}>Caught {score}</Text>
        <Text style={styles.score}>{seconds}s</Text>
        <Text style={styles.score}>Best {best}</Text>
      </View>
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {phase === 'ready' && <>
        <Text style={styles.dialogue}>X: “Watch the room. Catch the bright one before it moves.”</Text>
        {button(loaded ? 'Start catching' : 'Loading best score…', start, !loaded)}
      </>}
      {phase === 'playing' && <>
        <Text style={styles.instruction}>Tap each glowing star as it appears in the room.</Text>
        {button('Stop round',()=>setPhase('finished'))}
      </>}
      {phase === 'finished' && <>
        <Text accessibilityLiveRegion="polite" style={styles.dialogue}>
          X: “{score >= 15 ? 'You were actually pretty good at that.' :
            score >= 6 ? 'Not bad. The stars are faster than they look.' :
            "Well, you've got room to improve."}”
        </Text>
        {button('Play again',start)}
      </>}
      <Text style={styles.foot}>No Coins or XP. Your best is saved only for this account.</Text>
    </View>
  </View>;
}
const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill,zIndex:65 },
  header: {position:'absolute',top:50,left:10,right:10,minHeight:50,
    flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  title: {fontSize:16,fontWeight:'800',color:worldPalette.cream,
    backgroundColor:'#172735eb',borderRadius:8,paddingHorizontal:9,paddingVertical:6},
  starLocation: {position:'absolute',width:58,height:58,zIndex:5,
    alignItems:'center',justifyContent:'center'},
  catchStar: {width:58,height:58,alignItems:'center',justifyContent:'center'},
  star: {color:'#ffeda5',fontSize:36,textShadowColor:'#ffe8a7',
    textShadowOffset:{width:0,height:0},textShadowRadius:10},
  dock: {position:'absolute',bottom:13,left:10,right:10,gap:8,
    padding:11,backgroundColor:'#152735f0',borderWidth:1,
    borderColor:'#ae936e',borderRadius:13},
  scoreRow: {flexDirection:'row',justifyContent:'space-between',gap:5},
  score: {color:'#f7dca2',fontSize:13,fontWeight:'800'},
  instruction: {color:'#e9dac5',fontSize:12,lineHeight:18},
  dialogue: {color:'#f1ddbf',fontSize:13,lineHeight:18},
  button: {minHeight:41,borderRadius:9,paddingHorizontal:11,paddingVertical:7,
    backgroundColor:worldPalette.panel,borderWidth:1,borderColor:'#ae936e',
    justifyContent:'center',alignItems:'center'},
  buttonText: {fontSize:12,fontWeight:'700',color:worldPalette.cream},
  disabled: {opacity:.5},pressed:{opacity:.7},
  error:{color:'#ffb7ac',fontSize:12},
  foot:{color:'#d1c0a8',fontSize:11},
});
