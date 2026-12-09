import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { airplaneFrame, playRps, tallyRps, type AirplaneFlight, type Hand, type RpsRound, type RpsScore } from '@foundation/core';
import { worldPalette as color } from '../theme/worldPalette';

export type RoomGame = 'airplane' | 'rps';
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

function Plane({ reduceMotion }: { reduceMotion: boolean }) {
  const [aim, setAim] = useState<number>(aimModes[1].value);
  const [power, setPower] = useState<number>(powerModes[1].value);
  const [breeze, setBreeze] = useState(0);
  const [attempt, setAttempt] = useState<{ angleDeg: number; power: number; wind: number } | null>(null);
  const [frame, setFrame] = useState<AirplaneFlight | null>(null);
  const [best, setBest] = useState(0);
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
        setBest(previous => Math.max(previous, next.score));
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
      {frame?.finished ? (frame.score >= 95 ? 'Right by the basket! ' : 'It’s down. ') + `Score ${frame.score} · Best ${best}`
        : inFlight ? 'In the air…' : breeze === 0 ? 'The air is still.' : breeze < 0 ? 'Breeze blows left.' : 'Breeze blows right.'}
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

function Hands() {
  const [seed] = useState(() => Math.floor(Math.random() * 0x7fffffff));
  const [game, setGame] = useState<{ index: number; round: RpsRound | null; score: RpsScore }>({
    index: 0, round: null, score: { wins: 0, losses: 0, draws: 0 },
  });
  function play(hand: Hand) {
    setGame(previous => {
      const round = playRps(hand, previous.index, seed);
      return { index: previous.index + 1, round, score: tallyRps(previous.score, round) };
    });
  }
  const {round, score} = game;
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

export default function RoomGames({game, reduceMotion}: { game: RoomGame; reduceMotion: boolean }) {
  return game === 'rps' ? <Hands/> : <Plane reduceMotion={reduceMotion}/>;
}

const styles = StyleSheet.create({
  game: { gap: 7 },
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
