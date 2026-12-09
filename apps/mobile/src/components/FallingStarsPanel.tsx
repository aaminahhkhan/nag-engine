import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { worldPalette } from '../theme/worldPalette';

type GameState = 'ready' | 'playing' | 'finished';
const DURATION = 25;
const SQUARES = 9;
function nextStar(index: number, turn: number): number {
  const next=(index * 7 + turn * 5 + 3) % SQUARES;
  return next===index?(next+1)%SQUARES:next;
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
  const deadlineRef = useRef(0);
  const lockedStar=useRef<number|null>(null);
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
        lockedStar.current=null;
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
    if (phase !== 'finished' || !loaded || score <= best) return;
    setBest(score);
    if (loaded) AsyncStorage.setItem(key, String(score))
      .catch(() => setError('Could not save your best score.'));
  }, [phase, score, best, key, loaded]);

  function start() {
    if (!loaded) return;
    lockedStar.current=null;
    setScore(0); setMissed(0); setTurn(0); setStar(4);
    setSeconds(DURATION);
    deadlineRef.current = Date.now() + DURATION * 1000;
    setPhase('playing');
  }
  useEffect(()=>{lockedStar.current=null;},[star,turn]);
  function tap(index: number) {
    if (phase !== 'playing' || Date.now() >= deadlineRef.current) return;
    if (index !== star) { setMissed(n => n + 1); return; }
    if(lockedStar.current===index)return;
    lockedStar.current=index;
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
  return <View style={styles.root}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>Catch falling stars</Text>
      {button('‹ Back', onClose)}
    </View>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={styles.instruction}>Tap the bright star before it changes places. A little room game—no coins at stake.</Text>
    <View style={styles.scoreRow}>
      <Text style={styles.score}>Stars {score}</Text>
      <Text style={styles.score}>Time {seconds}s</Text>
      <Text style={styles.score}>Best {best}</Text>
    </View>
    <View style={styles.sky}>
      {Array.from({ length: SQUARES }, (_, index) =>
        <Pressable key={index} accessibilityRole="button"
          accessibilityLabel={index === star && phase === 'playing' ? 'Catch glowing star' : 'Empty sky'}
          disabled={phase !== 'playing'} onPress={() => tap(index)}
          style={({pressed}) => [styles.tile, index === star && phase === 'playing' && styles.lit,
            pressed && styles.pressed]}>
          <Text style={[styles.star, index !== star && styles.dimStar]}>
            {index === star && phase === 'playing' ? '✦' : '·'}
          </Text>
        </Pressable>)}
    </View>
    {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    {phase === 'ready' && <>
      <Text style={styles.dialogue}>X: “Think you can catch them? Twenty-five seconds.”</Text>
      {button(loaded ? 'Start catching' : 'Loading best score…', start, !loaded)}
    </>}
    {phase === 'playing' && <>
      <Text style={styles.status} accessibilityLiveRegion="polite">Missed taps: {missed}</Text>
      {button('Stop round', () => setPhase('finished'))}
    </>}
    {phase === 'finished' && <>
      <Text style={styles.dialogue}>
        X: “{score >= 15 ? 'You were actually pretty good at that.' :
          score >= 6 ? 'Not bad. The stars are faster than they look.' :
          "Well, you've got room to improve."}”
      </Text>
      <Text style={styles.status} accessibilityLiveRegion="polite">
        {score} caught · {missed} misses
      </Text>
      {button('Play again', start)}
    </>}
    <Text style={styles.foot}>Progress saved locally for this account.</Text>
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    zIndex: 65, backgroundColor: '#111c2cfb', paddingHorizontal: 12 },
  content: { paddingBottom: 24, gap: 4 },
  header: { minHeight: 57, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 9 },
  title: { fontSize: 18, fontWeight: '800', color: worldPalette.cream, flexShrink: 1 },
  instruction: { color: '#e9dac5', fontSize: 13, lineHeight: 19, paddingBottom: 8 },
  scoreRow: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap',
    gap: 5, paddingBottom: 8 },
  score: { color: '#f7dca2', fontWeight: '800', fontSize: 14 },
  sky: { width: '100%', alignSelf: 'center', maxWidth: 350, flexDirection: 'row',
    flexWrap: 'wrap', aspectRatio: 1, borderWidth: 3, borderColor: '#8b7193',
    backgroundColor: '#263a59', borderRadius: 12, overflow: 'hidden' },
  tile: { width: '33.333%', height: '33.333%', borderWidth: 1,
    borderColor: '#52637b', alignItems: 'center', justifyContent: 'center' },
  lit: { backgroundColor: '#43547a' },
  star: { color: '#ffecae', fontSize: 55, textShadowColor: '#ffe8a7',
    textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 11 },
  dimStar: { opacity: 0.23, fontSize: 38 },
  dialogue: { padding: 11, backgroundColor: '#e8d7b7', borderRadius: 9,
    color: '#3b2c20', fontSize: 14, lineHeight: 21, marginTop: 12 },
  status: { color: worldPalette.cream, fontSize: 13, textAlign: 'center', padding: 7 },
  button: { minHeight: 44, borderRadius: 9, paddingHorizontal: 13,
    paddingVertical: 8, backgroundColor: worldPalette.panel, borderWidth: 1,
    borderColor: '#ae936e', justifyContent: 'center', alignItems: 'center' },
  buttonText: { fontSize: 13, fontWeight: '700', color: worldPalette.cream },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.7 },
  error: { color: '#ffb7ac', fontSize: 13 },
  foot: { textAlign: 'center', color: '#d1c0a8', fontSize: 12, paddingVertical: 10 },
});
