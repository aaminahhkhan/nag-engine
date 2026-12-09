import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PUZZLE_BOX_HINTS, type Hand, type RpsRound } from '@foundation/core';
import { worldPalette as color } from '../theme/worldPalette';

import type { RoomGameStore } from '../lib/useRoomGames';

export type RoomGame = 'airplane' | 'rps' | 'puzzle';
const hands = ['rock', 'paper', 'scissors'] as const;
function Pick({ label, onPress, selected, disabled }: {
  label: string; onPress: () => void; selected?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled}
    onPress={onPress} style={[styles.button, selected && styles.selected, disabled && styles.disabled]}>
    <Text style={[styles.buttonText, selected && styles.selectedText]}>{label}</Text>
  </Pressable>;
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
export default function RoomGames({game, store}: { game: Exclude<RoomGame,'airplane'>; store:RoomGameStore }) {
  if(!store.ready)return <Text style={styles.copy}>{store.error||'Opening your games…'}</Text>;
  return <View style={styles.game}>
    {game==='rps' ? <Hands store={store}/> : <Puzzle store={store}/>}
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
});
