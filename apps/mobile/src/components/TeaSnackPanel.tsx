import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
export default function TeaSnackPanel({ ownerKey, onClose }: {
  ownerKey: string; onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('choose');
  const [choice, setChoice] = useState<Choice>('tea');
  const [memory, setMemory] = useState<TeaMemory>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [quiet, setQuiet] = useState(false);
  const key = '@lifequest/tea-with-x/v1/' + ownerKey;
  useEffect(() => {
    let active = true;
    setReady(false);
    AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      setMemory(readMemory(raw));
      setReady(true);
    }).catch(() => {
      if (active) setError('Cannot load tea-time memories. Storage unavailable.');
    });
    return () => { active = false; };
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(key, JSON.stringify(memory))
      .catch(() => setError('Could not save this moment locally.'));
  }, [key, memory, ready]);
  function finish() {
    setMemory(previous => ({ sessions: previous.sessions + 1, lastServed: choice }));
    setPhase('finished');
  }
  function action(label: string, press: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" disabled={disabled} onPress={press}
      style={({pressed}) => [styles.action, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>;
  }
  return <View style={styles.root}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>Tea and snacks with X</Text>
      {action('‹ Back', onClose)}
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      <Text style={styles.intro}>A quiet moment in X's room. No task, score, or coins required.</Text>
      <View style={styles.table}>
        <View style={styles.tableTop}>
          <View style={styles.cup}><Text style={styles.cupIcon}>{choice === 'tea' ? '♨' : '✦'}</Text></View>
          <View style={styles.plate}><Text style={styles.plateText}>{choice === 'tea' ? 'TEA' : 'SNACK'}</Text></View>
        </View>
        <Text style={styles.caption}>A little table for two</Text>
      </View>
      {!ready && <Text style={styles.intro}>Opening the little tea table…</Text>}
      {ready && phase === 'choose' && <>
        <Text style={styles.heading}>What shall we share?</Text>
        <View style={styles.row}>
          {action('Make tea', () => { setChoice('tea'); setPhase('serving'); })}
          {action('Bring snacks', () => { setChoice('snack'); setPhase('serving'); })}
        </View>
        {memory.lastServed && <Text style={styles.caption}>
          Last time: {memory.lastServed}. You've shared {memory.sessions} little moments.
        </Text>}
      </>}
      {ready && phase === 'serving' && <>
        <Text style={styles.heading}>{choice === 'tea' ? 'The kettle is ready.' : 'Two small plates are set.'}</Text>
        <Text style={styles.dialogue}>X: “{xLines[choice][memory.sessions % xLines[choice].length]}”</Text>
        {action('Sit beside X', () => setPhase('sharing'))}
        {action('Choose something else', () => setPhase('choose'))}
      </>}
      {ready && phase === 'sharing' && <>
        <Text style={styles.heading}>A moment together</Text>
        <Text style={styles.dialogue}>{quiet
          ? 'X turns back to his cup. Neither of you needs to say anything.'
          : 'X: “You did enough today. You can sit for a minute.”'}</Text>
        {action(quiet ? 'Say something' : 'Stay quiet together', () => setQuiet(v => !v))}
        {action('Finish this moment', finish)}
      </>}
      {ready && phase === 'finished' && <>
        <Text style={styles.dialogue}>X: “...Thanks. That was nice.”</Text>
        <Text style={styles.caption}>Little moments together: {memory.sessions}</Text>
        {action('Share another', () => { setPhase('choose'); setQuiet(false); })}
      </>}
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0,
    zIndex: 65, backgroundColor: '#1a242bf9' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    minHeight: 56, paddingHorizontal: 12, gap: 8 },
  title: { fontSize: 18, fontWeight: '800', color: worldPalette.cream, flexShrink: 1 },
  content: { padding: 12, paddingBottom: 35, gap: 12 },
  intro: { color: '#e9d8c0', fontSize: 14, lineHeight: 21 },
  heading: { color: '#f2d29f', fontWeight: '800', fontSize: 17 },
  dialogue: { color: '#3d2b20', backgroundColor: '#f2dfbd', borderRadius: 9,
    borderWidth: 2, borderColor: '#a58357', fontSize: 16, lineHeight: 23, padding: 13 },
  caption: { color: '#d2bda7', fontSize: 12, lineHeight: 19, textAlign: 'center' },
  error: { color: '#ffb7ac', fontSize: 13 },
  table: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 16,
    borderRadius: 12, backgroundColor: '#302821', borderWidth: 1, borderColor: '#86664c' },
  tableTop: { width: '72%', maxWidth: 270, height: 130, borderRadius: 65,
    borderWidth: 5, borderColor: '#c69a65', backgroundColor: '#62422f',
    alignItems: 'center', justifyContent: 'space-evenly', flexDirection: 'row' },
  cup: { width: 65, height: 65, borderRadius: 34, backgroundColor: '#e9dab5',
    borderWidth: 5, borderColor: '#c4a378', alignItems: 'center', justifyContent: 'center' },
  cupIcon: { color: '#65422b', fontSize: 28, fontWeight: '900' },
  plate: { width: 69, height: 69, borderRadius: 36, backgroundColor: '#d0b589',
    borderWidth: 5, borderColor: '#a78d69', alignItems: 'center', justifyContent: 'center' },
  plateText: { color: '#483525', fontSize: 11, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center' },
  action: { minHeight: 44, backgroundColor: worldPalette.panel,
    borderColor: '#ab8d6b', borderWidth: 1, borderRadius: 9,
    justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  actionText: { color: worldPalette.cream, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  disabled: { opacity: 0.45 }, pressed: { opacity: 0.7 },
});
