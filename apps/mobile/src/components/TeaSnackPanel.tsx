import { useEffect, useRef, useState } from 'react';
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
export default function TeaSnackPanel({ ownerKey, side = 'chair', onClose }: {
  ownerKey: string; side?: 'chair'|'cupboard'; onClose: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('choose');
  const [choice, setChoice] = useState<Choice>('tea');
  const [memory, setMemory] = useState<TeaMemory>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [quiet, setQuiet] = useState(false);
  const finished = useRef(false);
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
    // A rapid double-tap must not count two shared moments.
    if (!ready || finished.current) return;
    finished.current = true;
    setMemory(previous => ({ sessions: previous.sessions + 1, lastServed: choice }));
    setPhase('finished');
  }
  function action(label: string, press: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" disabled={disabled} onPress={press}
      style={({pressed}) => [styles.action, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>;
  }
  // The cups and snacks live on the actual illustrated desk or cupboard
  // stool. Their dialogue and actions are a small bottom overlay, not a game
  // card replacing the entire world.
  return <View style={styles.root} pointerEvents="box-none">
    {ready && phase !== 'choose' && <View pointerEvents="none" accessible accessibilityRole="image"
      accessibilityLabel={choice==='tea'?'Two cups of tea resting on the room furniture':'Snacks resting on the room furniture'}
      style={[styles.table, side==='chair'?styles.deskTable:styles.stoolTable]}>
      {choice==='tea'?<>
        <View style={styles.cup}><Text style={styles.cupIcon}>♨</Text></View>
        <View style={styles.cup}><Text style={styles.cupIcon}>♨</Text></View>
      </>:<>
        <View style={styles.plate}><Text style={styles.plateText}>✦</Text></View>
        <View style={styles.plate}><Text style={styles.plateText}>✦</Text></View>
      </>}
    </View>}
    <View pointerEvents="auto" style={styles.sheet} accessibilityLabel="Tea and snacks with X">
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>A little break with X</Text>
        {action('‹ Back', onClose)}
      </View>
      <ScrollView showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}>
        {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
        {!ready && <Text style={styles.intro}>Setting the table…</Text>}
        {ready && phase === 'choose' && <>
          <Text style={styles.intro}>What should we put on the table? No scores or Coins here.</Text>
          <View style={styles.row}>
            {action('Make tea', () => {setChoice('tea');setPhase('serving');})}
            {action('Bring snacks', () => {setChoice('snack');setPhase('serving');})}
          </View>
          {memory.lastServed && <Text style={styles.caption}>
            Last time: {memory.lastServed} · {memory.sessions} moments shared
          </Text>}
        </>}
        {ready && phase === 'serving' && <>
          <Text style={styles.heading}>{choice === 'tea' ? 'The cups are on the desk.' : 'Snacks for two.'}</Text>
          <Text accessibilityLiveRegion="polite" style={styles.dialogue}>X: “{xLines[choice][memory.sessions % xLines[choice].length]}”</Text>
          <View style={styles.row}>
            {action('Sit beside X', () => setPhase('sharing'))}
            {action('Something else', () => setPhase('choose'))}
          </View>
        </>}
        {ready && phase === 'sharing' && <>
          <Text accessibilityLiveRegion="polite" style={styles.dialogue}>{quiet
            ? 'X goes back to his cup. Neither of you needs to fill the silence.'
            : 'X: “You did enough today. You can sit for a minute.”'}</Text>
          <View style={styles.row}>
            {action(quiet ? 'Say something' : 'Sit quietly', () => setQuiet(v => !v))}
            {action('Finish together', finish)}
          </View>
        </>}
        {ready && phase === 'finished' && <>
          <Text accessibilityLiveRegion="polite" style={styles.dialogue}>X: “…thanks. That was nice.”</Text>
          <Text style={styles.caption}>You've shared {memory.sessions} little moments.</Text>
          {action('Share another', () => {finished.current=false;setPhase('choose');setQuiet(false);})}
        </>}
      </ScrollView>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  root: { ...StyleSheet.absoluteFill, zIndex: 65 },
  table: { position:'absolute', width:110, height:62, flexDirection:'row',
    gap:6, alignItems:'center', justifyContent:'center' },
  deskTable: { left:'14%', top:'47%' },
  stoolTable: { left:'69%', top:'53%', width:100 },
  cup: { width:37,height:37,borderRadius:20,backgroundColor:'#f0dbac',
    borderWidth:4,borderColor:'#bd9d72',alignItems:'center',justifyContent:'center' },
  cupIcon: { fontSize:19,color:'#64462e',fontWeight:'900' },
  plate: { width:36,height:36,borderRadius:19,backgroundColor:'#e4ce9c',
    borderWidth:4,borderColor:'#b6946e',alignItems:'center',justifyContent:'center' },
  plateText: { fontSize:19,color:'#73552d' },
  sheet: { position:'absolute',left:10,right:10,bottom:15,maxHeight:'58%',
    paddingBottom:5,backgroundColor:'#1a2935f0',borderWidth:1,
    borderColor:'#b5936c',borderRadius:14 },
  header: { flexDirection:'row',alignItems:'center',justifyContent:'space-between',
    gap:8,paddingHorizontal:11,minHeight:49 },
  title: { fontSize:15,fontWeight:'800',color:worldPalette.cream,flexShrink:1 },
  content: { padding:12,paddingTop:2,paddingBottom:15,gap:9 },
  intro: { color:'#e9d8c0',fontSize:13,lineHeight:19 },
  heading: { color:'#f2d29f',fontWeight:'800',fontSize:14 },
  dialogue: { color:'#f5e2bf',fontSize:13,lineHeight:19 },
  caption: { color:'#d2bda7',fontSize:12,lineHeight:17 },
  error: { color:'#ffb7ac',fontSize:13 },
  row: { flexDirection:'row',gap:8,flexWrap:'wrap',justifyContent:'flex-start' },
  action: { minHeight:41,backgroundColor:worldPalette.panel,borderColor:'#ab8d6b',
    borderWidth:1,borderRadius:9,justifyContent:'center',paddingHorizontal:10,paddingVertical:7 },
  actionText: { color:worldPalette.cream,fontSize:12,fontWeight:'700',textAlign:'center' },
  disabled: { opacity:.45 },pressed:{ opacity:.7 },
});
