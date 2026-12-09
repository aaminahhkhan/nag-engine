import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { worldPalette } from '../theme/worldPalette';

type Choice = 'tea' | 'snack';
type Phase = 'choose' | 'serving' | 'sharing' | 'finished';
type TeaMemory = Readonly<{ sessions: number; lastServed: Choice | null }>;
const EMPTY: TeaMemory = { sessions: 0, lastServed: null };
const xLines: Record<Choice, readonly string[]> = {
  tea: [
    'You made tea? ...All right. Sit down before it gets cold.',
    'Tea again. You remembered how I take it.',
    "There's room for another cup. Don't announce it to everyone.",
  ],
  snack: [
    'You brought snacks? I suppose I can take a break.',
    "That's my favorite one. I didn't tell you that.",
    'Fine. Half for you, half for me. No arguing.',
  ],
};

function readMemory(raw: string | null): TeaMemory {
  if (!raw) return EMPTY;
  try {
    const value = JSON.parse(raw) as Partial<TeaMemory>;
    if (!Number.isSafeInteger(value.sessions) || (value.sessions ?? -1) < 0 ||
      (value.lastServed !== null && value.lastServed !== 'tea' && value.lastServed !== 'snack')) return EMPTY;
    return value as TeaMemory;
  } catch { return EMPTY; }
}

// All the art is made of deliberate square pixels, not platform-dependent
// emoji. The saucer, tea surface, handle and steam remain in world space.
function PixelCup({ steam }: { steam: Animated.Value }) {
  return <View pointerEvents="none" style={styles.cupWrap}>
    <Animated.View style={[styles.steam, styles.steamLeft, { opacity: steam, transform: [
      { translateY: steam.interpolate({ inputRange: [0, 1], outputRange: [1, -7] }) },
    ] }]} />
    <Animated.View style={[styles.steam, styles.steamRight, { opacity: steam, transform: [
      { translateY: steam.interpolate({ inputRange: [0, 1], outputRange: [0, -5] }) },
    ] }]} />
    <View style={styles.cupHandle} />
    <View style={styles.cupBody}>
      <View style={styles.teaSurface} />
      <View style={styles.cupGlint} />
    </View>
    <View style={styles.saucer} />
  </View>;
}
function PixelSnack() {
  return <View pointerEvents="none" style={styles.plate}>
    <View style={[styles.biscuit, { transform: [{ rotate: '-15deg' }] }]}>
      <View style={styles.biscuitMark} /><View style={styles.biscuitMark} />
    </View>
    <View style={[styles.biscuit, { transform: [{ rotate: '14deg' }] }]}>
      <View style={styles.biscuitMark} /><View style={styles.biscuitMark} />
    </View>
  </View>;
}

export default function TeaSnackPanel({ ownerKey, side = 'chair', onClose }: {
  ownerKey: string; side?: 'chair' | 'cupboard'; onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('choose');
  const [choice, setChoice] = useState<Choice>('tea');
  const [memory, setMemory] = useState<TeaMemory>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [quiet, setQuiet] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(true);
  const finished = useRef(false);
  const serving = useRef(new Animated.Value(0)).current;
  const shared = useRef(new Animated.Value(0)).current;
  const steam = useRef(new Animated.Value(0)).current;
  const key = '@lifequest/tea-with-x/v1/' + ownerKey;

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(enabled => {
      if (active) setReduceMotion(enabled);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    let active = true;
    setReady(false);
    setPhase('choose');
    setQuiet(false);
    finished.current = false;
    serving.setValue(0);
    shared.setValue(0);
    AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      setMemory(readMemory(raw));
      setError('');
      setReady(true);
    }).catch(() => {
      if (active) setError('Cannot load tea-time memories. Storage unavailable.');
    });
    return () => { active = false; };
  }, [key, serving, shared]);

  // Persist only after the saved memory has loaded; never overwrite another
  // account's progress or grant currency for an entirely optional room moment.
  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(key, JSON.stringify(memory))
      .catch(() => setError('Could not save this moment locally.'));
  }, [key, memory, ready]);

  useEffect(() => {
    serving.stopAnimation();
    if (phase === 'choose') { serving.setValue(0); return; }
    if (reduceMotion) { serving.setValue(1); return; }
    Animated.timing(serving, { toValue: 1, duration: 650,
      easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false }).start();
    return () => serving.stopAnimation();
  }, [phase === 'choose', reduceMotion, serving]);

  useEffect(() => {
    shared.stopAnimation();
    if (phase === 'choose' || phase === 'serving') { shared.setValue(0); return; }
    if (reduceMotion) { shared.setValue(1); return; }
    Animated.timing(shared, { toValue: 1, duration: 850,
      easing: Easing.inOut(Easing.cubic), useNativeDriver: true, isInteraction: false }).start();
    return () => shared.stopAnimation();
  }, [phase === 'sharing' || phase === 'finished', reduceMotion, shared]);

  useEffect(() => {
    steam.stopAnimation();
    if (choice !== 'tea' || phase === 'choose' || reduceMotion) {
      steam.setValue(0.48);
      return;
    }
    const cycle = Animated.loop(Animated.sequence([
      Animated.timing(steam, { toValue: 0.95, duration: 1000,
        easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
      Animated.timing(steam, { toValue: 0.2, duration: 1200,
        easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false }),
    ]));
    cycle.start();
    return () => cycle.stop();
  }, [phase === 'choose', choice, reduceMotion, steam]);

  function begin(next: Choice) {
    if (!ready) return;
    setChoice(next);
    setQuiet(false);
    setPhase('serving');
  }
  function finish() {
    if (!ready || finished.current || phase !== 'sharing') return;
    finished.current = true;
    setMemory(previous => ({ sessions: previous.sessions + 1, lastServed: choice }));
    setPhase('finished');
  }
  function again() {
    finished.current = false;
    setQuiet(false);
    setPhase('choose');
  }
  function action(label: string, press: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      onPress={press} style={({ pressed }) =>
        [styles.action, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>;
  }
  const caption = phase === 'finished'
    ? (choice === 'tea' ? 'X sets his cup back down.' : 'Only crumbs are left on the plate.')
    : phase === 'sharing' ? (quiet ? 'The room settles into a comfortable silence.' : 'X takes the other serving.')
      : choice === 'tea' ? 'Two cups of tea on the real room furniture.' : 'A plate of snacks for two.';

  return <View style={styles.root} pointerEvents="box-none">
    {ready && phase !== 'choose' && <View pointerEvents="none" accessible accessibilityRole="image"
      accessibilityLabel={choice === 'tea'
        ? 'Two cups of tea resting on the room furniture'
        : 'Two snacks resting on the room furniture'}
      style={[styles.table, side === 'chair' ? styles.deskTable : styles.stoolTable]}>
      <Animated.View style={[styles.servedTray, { opacity: serving, transform: [
        { translateY: serving.interpolate({ inputRange: [0, 1], outputRange: [-38, 0] }) },
      ] }]}>
        <View style={styles.tray} />
        <View style={styles.servings}>
          {choice === 'tea' ? <>
            <PixelCup steam={steam} />
            <Animated.View style={{ transform: [
              { translateX: shared.interpolate({ inputRange: [0, 1], outputRange: [0, side === 'chair' ? 28 : -25] }) },
              { translateY: shared.interpolate({ inputRange: [0, 1], outputRange: [0, 12] }) },
            ] }}>
              <PixelCup steam={steam} />
            </Animated.View>
          </> : <>
            <PixelSnack />
            <Animated.View style={{ opacity: shared.interpolate({ inputRange: [0, 1], outputRange: [1, 0.2] }) }}>
              <PixelSnack />
            </Animated.View>
          </>}
        </View>
      </Animated.View>
    </View>}

    <View pointerEvents="auto" style={styles.sheet} accessibilityLabel="Tea and snacks with X">
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>A quiet moment</Text>
        {action('‹ Back', onClose)}
      </View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        {!ready && <Text style={styles.intro}>Setting the table…</Text>}
        {ready && phase === 'choose' && <>
          <Text style={styles.intro}>What should we share?</Text>
          <View style={styles.row}>
            {action('Make tea', () => begin('tea'))}
            {action('Bring snacks', () => begin('snack'))}
          </View>
          {memory.lastServed && <Text style={styles.caption}>
            Last time: {memory.lastServed} · {memory.sessions} moments shared
          </Text>}
        </>}
        {ready && phase === 'serving' && <>
          <Text accessibilityLiveRegion="polite" style={styles.dialogue}>
            X: “{xLines[choice][memory.sessions % xLines[choice].length]}”
          </Text>
          <View style={styles.row}>
            {action('Sit beside X', () => setPhase('sharing'))}
            {action('Something else', () => setPhase('choose'))}
          </View>
        </>}
        {ready && phase === 'sharing' && <>
          <Text accessibilityLiveRegion="polite" style={styles.dialogue}>
            {quiet ? 'X sips quietly and looks toward the window.'
              : 'X: “You did enough today. You can sit for a minute.”'}
          </Text>
          <View style={styles.row}>
            {action(quiet ? 'Say something' : 'Sit quietly', () => setQuiet(v => !v))}
            {action('Finish together', finish)}
          </View>
        </>}
        {ready && phase === 'finished' && <>
          <Text accessibilityLiveRegion="polite" style={styles.dialogue}>X: “…thanks. That was nice.”</Text>
          <Text style={styles.caption}>You've shared {memory.sessions} little {memory.sessions === 1 ? 'moment' : 'moments'}.</Text>
          {action('Share another', again)}
        </>}
      </ScrollView>
      {ready && phase !== 'choose' && <Text accessibilityLiveRegion="polite" style={styles.worldCaption}>{caption}</Text>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 65 },
  table: { position: 'absolute', width: 124, height: 74, justifyContent: 'center' },
  // Align the tray with the illustrated desk surface, not the window shelf.
  deskTable: { left: '4%', top: '47.5%' },
  stoolTable: { left: '64%', top: '46%', width: 118 },
  servedTray: { width: '100%', height: '100%', justifyContent: 'flex-end' },
  tray: { position: 'absolute', left: 5, right: 5, bottom: 10, height: 9,
    backgroundColor: '#97653d', borderColor: '#4a3328', borderWidth: 2, borderRadius: 2 },
  servings: { flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'flex-end',
    paddingHorizontal: 4, paddingBottom: 14 },
  cupWrap: { width: 49, height: 49, alignItems: 'center', justifyContent: 'flex-end' },
  cupBody: { width: 32, height: 23, backgroundColor: '#e2d5ba',
    borderColor: '#5c4939', borderWidth: 3, borderRadius: 2, overflow: 'hidden' },
  teaSurface: { position: 'absolute', top: 0, left: 0, right: 0, height: 6,
    backgroundColor: '#ae7241' },
  cupGlint: { position: 'absolute', top: 9, left: 4, height: 8, width: 3, backgroundColor: '#fff4db' },
  saucer: { height: 5, width: 39, backgroundColor: '#e2d5ba', borderColor: '#5c4939', borderWidth: 1 },
  cupHandle: { position: 'absolute', right: 3, bottom: 9, width: 12, height: 15,
    borderWidth: 3, borderColor: '#e2d5ba', borderRadius: 2 },
  steam: { position: 'absolute', width: 4, height: 12, bottom: 32,
    backgroundColor: '#f7e6ce', borderRadius: 2 },
  steamLeft: { left: 16 }, steamRight: { right: 16 },
  plate: { width: 47, height: 35, alignItems: 'center', flexDirection: 'row',
    justifyContent: 'center', gap: 1, backgroundColor: '#e0cba9',
    borderWidth: 3, borderColor: '#7d6249', borderRadius: 18 },
  biscuit: { width: 19, height: 21, backgroundColor: '#bc8248',
    borderWidth: 2, borderColor: '#66472c', alignItems: 'center', justifyContent: 'center',
    gap: 3, borderRadius: 2 },
  biscuitMark: { width: 5, height: 3, backgroundColor: '#6b432c' },
  sheet: { position: 'absolute', left: 10, right: 10, bottom: 12, maxHeight: '48%',
    paddingBottom: 5, backgroundColor: '#18232bdf', borderWidth: 1,
    borderColor: '#8f795d', borderRadius: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 8, paddingHorizontal: 11, minHeight: 48 },
  title: { fontSize: 15, fontWeight: '800', color: worldPalette.cream, flexShrink: 1 },
  content: { paddingHorizontal: 12, paddingTop: 2, paddingBottom: 10, gap: 9 },
  intro: { color: '#e9d8c0', fontSize: 13, lineHeight: 19 },
  dialogue: { color: '#f5e2bf', fontSize: 13, lineHeight: 19 },
  caption: { color: '#d2bda7', fontSize: 12, lineHeight: 17 },
  worldCaption: { paddingHorizontal: 12, paddingBottom: 7, color: '#c3af95',
    fontSize: 11, fontStyle: 'italic' },
  error: { color: '#ffb7ac', fontSize: 13 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-start' },
  action: { minHeight: 44, backgroundColor: worldPalette.panel, borderColor: '#ab8d6b',
    borderWidth: 1, borderRadius: 9, justifyContent: 'center',
    paddingHorizontal: 10, paddingVertical: 7 },
  actionText: { color: worldPalette.cream, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  disabled: { opacity: 0.45 }, pressed: { opacity: 0.7 },
});
