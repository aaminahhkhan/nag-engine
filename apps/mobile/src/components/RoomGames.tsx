import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { airplaneFrame, PUZZLE_BOX_HINTS, type AirplaneFlight, type Hand, type RpsRound } from '@foundation/core';
import { worldPalette as color } from '../theme/worldPalette';

import type { RoomGameStore } from '../lib/useRoomGames';

export type RoomGame = 'airplane' | 'rps' | 'puzzle';
const hands = ['rock', 'paper', 'scissors'] as const;
const powerModes = [
  { name: 'Soft', value: 0.38 },
  { name: 'Steady', value: 0.68 },
  { name: 'Strong', value: 1 },
] as const;
const aimModes = [
  { name: 'Low', value: 20 },
  { name: 'Middle', value: 36 },
  { name: 'High', value: 52 },
] as const;

function Pick({ label, onPress, selected, disabled }: {
  label: string; onPress: () => void; selected?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
    onPress={onPress} style={[styles.button, selected && styles.selected, disabled && styles.disabled]}>
    <Text style={[styles.buttonText, selected && styles.selectedText]}>{label}</Text>
  </Pressable>;
}

function Plane({ reduceMotion, store }: { reduceMotion: boolean; store:RoomGameStore }) {
  const [aim, setAim] = useState<number>(aimModes[1].value);
  const [power, setPower] = useState<number>(powerModes[1].value);
  const [breeze, setBreeze] = useState(0);
  const [attempt, setAttempt] = useState<{ angleDeg: number; power: number; wind: number } | null>(null);
  const [frame, setFrame] = useState<AirplaneFlight | null>(null);
  const duty=useRef(store.recordFlight);duty.current=store.recordFlight;
  const inFlight = !!attempt && !frame?.finished;
  useEffect(() => {
    if (!attempt) return;
    let request = 0;
    const began = performance.now();
    function render(now: number) {
      if (!attempt) return;
      const next = airplaneFrame({ ...attempt, elapsedMs: now - began });
      setFrame(next);
      if (next.finished) {
        duty.current(next.score);
      } else if (!reduceMotion) {
        request = requestAnimationFrame(render);
      } else {
        // Evaluate the very same flight at each step without displaying motion.
        render(now + 16);
      }
    }
    request = requestAnimationFrame(render);
    return () => cancelAnimationFrame(request);
  }, [attempt, reduceMotion]);
  function throwPlane() {
    if (inFlight) return;
    const flight = { angleDeg: aim, power, wind: breeze };
    setFrame(airplaneFrame({ ...flight, elapsedMs: 0 }));
    setAttempt(flight);
  }
  return <View style={styles.game}>
    <Text style={styles.copy}>“Aim for the basket. Not my lamp.”</Text>
    <View style={styles.course} accessible={false}>
      <Text style={styles.courseLabel}>THE PAPER BASKET</Text>
      <View style={styles.floor}/>
      <View style={styles.basket}/>
      <Text aria-hidden style={[styles.plane, {
        left: `${100 * (frame?.x ?? 0.1)}%`, top: `${100 * (frame?.y ?? 0.77)}%`,
        transform: [{ translateX: -9 }, { translateY: -12 }, { rotate: `${frame?.rotationDeg ?? 0}deg` }],
      }]}>➤</Text>
    </View>
    <Text accessibilityLiveRegion="polite" style={styles.result}>
      {frame?.finished ? (frame.score >= 95 ? 'Right by the basket! ' : 'It’s down. ') + `Score ${frame.score} · Best ${store.data?.airplaneBest??0}`
        : inFlight ? 'In the air…' : store.data?.airplaneBest ? `Best ${store.data.airplaneBest} / 100 on this device.` : breeze === 0 ? 'The air is still.' : breeze < 0 ? 'Breeze blows left.' : 'Breeze blows right.'}
    </Text>
    <View style={styles.options}>
      {aimModes.map(item => <Pick key={item.name} label={item.name + ' aim'} selected={aim === item.value} disabled={inFlight}
        onPress={() => setAim(item.value)} />)}
    </View>
    <View style={styles.options}>
      {powerModes.map(item => <Pick key={item.name} label={item.name} selected={power === item.value} disabled={inFlight}
        onPress={() => setPower(item.value)} />)}
    </View>
    <View style={styles.options}>
      <Pick label={frame?.finished ? 'Throw again' : 'Throw'} onPress={throwPlane} disabled={inFlight}/>
      <Pick label="Change breeze" onPress={() => {setBreeze(current => current === 0 ? 0.8 : current > 0 ? -0.8 : 0); setFrame(null); setAttempt(null);}} disabled={inFlight}/>
    </View>
  </View>;
}

function Hands({store}: {store:RoomGameStore}) {
  const [round,setRound]=useState<RpsRound|null>(null);
  const score=store.data?.score??{wins:0,losses:0,draws:0};
  const play=(hand:Hand)=>setRound(store.play(hand));
  return <View style={styles.game}>
    <Text style={styles.copy}>“One round while the tea cools?”</Text>
    <View style={styles.options}>
      {hands.map(hand => <Pick key={hand} label={hand[0].toUpperCase() + hand.slice(1)} onPress={() => play(hand)}/>)}
    </View>
    <View style={styles.resultBox} accessibilityLiveRegion="polite">
      <Text style={styles.result}>{round
        ? `You: ${round.player} · X: ${round.x} · ${round.result === 'win' ? 'You won' : round.result === 'lose' ? 'X won' : 'Draw'}`
        : 'Pick your hand.'}</Text>
      {round && <Text style={styles.copy}>“{round.xLine}”</Text>}
      <Text style={styles.copy}>You {score.wins} · X {score.losses} · Draws {score.draws}</Text>
    </View>
  </View>;
}

const symbols = [
  ['●','◔','◐','◕'], ['○','◔','◑','●'], ['·','✧','✦','✶'],
] as const;
function Puzzle({store}: {store:RoomGameStore}) {
  const [hint,setHint]=useState<number|null>(null);
  const puzzle=store.data?.puzzle;
  if(!puzzle)return null;
  return <View style={styles.game}>
    <Text style={styles.copy}>“The marks on the lid are clues. Three dials, one little latch.”</Text>
    <View style={styles.puzzleBox}>
      <View style={styles.puzzleLid}/>
      {puzzle.opened ? <View style={styles.puzzleInside}>
        <Text style={styles.brass} accessible={false}>✶</Text>
        <Text style={styles.result}>The brass star</Text>
      </View> : <View style={styles.dials}>
        {puzzle.dials.map((dial,index)=><Pressable key={index} accessibilityRole="button"
          accessibilityLabel={`Dial ${index+1}, position ${dial}`} onPress={()=>store.rotate(index as 0|1|2)}
          style={styles.dial}><Text style={styles.brass}>{symbols[index][dial]}</Text>
          <Text style={styles.dialNumber}>{dial}</Text></Pressable>)}
      </View>}
    </View>
    {puzzle.opened ? <Text accessibilityLiveRegion="polite" style={styles.result}>The latch opened. The brass star is in your keepsake album.</Text> : <>
      <Text style={styles.copy} accessibilityLiveRegion="polite">{puzzle.attempts?'Not quite. The dials stay where you left them.':'Turn a dial to change its symbol.'}</Text>
      <View style={styles.options}>
        <Pick label="Try opening" onPress={store.open}/>
        <Pick label="Read a clue" onPress={()=>setHint(value=>value===null?0:(value+1)%3)}/>
      </View>
      {hint!==null && <Text style={styles.result}>Dial {hint+1}: {PUZZLE_BOX_HINTS[hint]}</Text>}
    </>}
  </View>;
}
export default function RoomGames({game, reduceMotion, store}: { game: RoomGame; reduceMotion: boolean; store:RoomGameStore }) {
  if(!store.ready)return <Text style={styles.copy}>{store.error||'Opening your games…'}</Text>;
  return <View style={styles.game}>
    {game==='rps' ? <Hands store={store}/> : game==='puzzle' ? <Puzzle store={store}/> : <Plane reduceMotion={reduceMotion} store={store}/>}
    {!!store.error && <Text style={styles.result} accessibilityLiveRegion="polite">{store.error}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  game: { gap: 7 },
  puzzleBox:{minHeight:120,backgroundColor:'#633b25',borderColor:'#34221c',borderWidth:3,borderBottomWidth:9,
    overflow:'hidden',borderRadius:7,padding:9},
  puzzleLid:{height:10,backgroundColor:'#a06f42',borderBottomColor:'#dba16e',borderBottomWidth:3},
  dials:{flexDirection:'row',justifyContent:'space-evenly',alignItems:'center',gap:8,paddingTop:12},
  dial:{width:56,height:62,alignItems:'center',justifyContent:'center',borderRadius:25,backgroundColor:'#37281f',
    borderWidth:3,borderColor:'#ad8151'},
  brass:{fontSize:25,color:'#ffdda0',fontWeight:'700'},
  dialNumber:{fontSize:12,color:'#e9c987'},
  puzzleInside:{alignItems:'center',paddingTop:8,gap:4,backgroundColor:'#36261e'},
  copy: { color: color.paper, fontSize: 14, lineHeight: 20 },
  result: { color: color.amber, fontSize: 14, lineHeight: 20, fontWeight: '700' },
  resultBox: { gap: 4, padding: 9, borderColor: '#56696f', borderWidth: 1, borderRadius: 6 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  button: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center', backgroundColor: color.panel,
    borderColor: '#667b82', borderWidth: 1, borderRadius: 6 },
  buttonText: { color: color.cream, fontSize: 14, fontWeight: '700' },
  selected: { backgroundColor: color.amber, borderColor: color.amber },
  selectedText: { color: color.ink },
  disabled: { opacity: 0.6 },
  course: { height: 96, position: 'relative', overflow: 'hidden', borderWidth: 1,
    borderColor: '#726047', borderRadius: 6, backgroundColor: '#343d46' },
  courseLabel: { position: 'absolute', top: 6, right: 8, color: '#e9d7a9', fontSize: 10, letterSpacing: 1 },
  floor: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '12%', backgroundColor: '#70513b', borderTopWidth: 2, borderColor: '#b08b63' },
  basket: { position: 'absolute', left: '77%', bottom: '12%', width: '10%', height: 14,
    backgroundColor: '#a7724d', borderTopColor: '#edc687', borderTopWidth: 3, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
  plane: { position: 'absolute', color: '#fce9ba', fontSize: 20, lineHeight: 24 },
});
