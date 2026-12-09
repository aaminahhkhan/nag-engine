import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ROOM_HUNT_CLUES, PUZZLE_BOX_HINTS, addKeepsake, keepsakeProgress, airplaneFrame, huntProgress,
  initialHunt, initialPuzzleBox, inspectHuntSpot, playRps, rotatePuzzleDial,
  tallyRps, tryOpenPuzzleBox,
  type AirplaneFlight, type Hand, type HuntSpot, type HuntState,
  type PuzzleBoxState, type RpsRound, type RpsScore, type KeepsakeAlbum,
} from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';
import RainWindowCanvas from './RainWindowCanvas';
import TeaSnackPanel from './TeaSnackPanel';
import FallingStarsPanel from './FallingStarsPanel';

type Game = 'menu' | 'hands' | 'puzzle' | 'hunt' | 'airplane' | 'rain' | 'keepsakes' | 'tea' | 'falling-stars';
type Side = 'chair' | 'cupboard';
type Save = {
  puzzle: PuzzleBoxState; hunt: HuntState; score: RpsScore;
  rounds: number; airplaneBest: number;
};
const initial: Save = {
  puzzle: initialPuzzleBox(), hunt: initialHunt(),
  score: { wins: 0, losses: 0, draws: 0 }, rounds: 0, airplaneBest: 0,
};
const games: readonly { id: Game; title: string; subtitle: string }[] = [
  { id: 'hands', title: 'Rock, paper, scissors', subtitle: 'Try to beat X.' },
  { id: 'puzzle', title: 'Secret puzzle box', subtitle: 'Three dials, three clues.' },
  { id: 'hunt', title: 'Scavenger hunt', subtitle: 'Find secrets on both room sides.' },
  // Paper airplanes are launched physically from the desk in XRoomScene, not from this menu.
  { id: 'rain', title: 'Rainy window', subtitle: 'Draw in the condensation with your finger.' },
  { id: 'keepsakes', title: 'Room keepsake album', subtitle: 'Little trophies from your time with X.' },
  { id: 'tea', title: 'Tea and snacks with X', subtitle: 'Take a small break together.' },
  { id: 'falling-stars', title: 'Catch falling stars', subtitle: 'A quick reflex game under a starry sky.' },
];
const hands: readonly Hand[] = ['rock', 'paper', 'scissors'];
const spots: Record<Side, readonly HuntSpot[]> = {
  chair: ['desk', 'bookshelf'], cupboard: ['window', 'wardrobe', 'bed'],
};
function safeLoad(raw: string | null): Save {
  if (!raw) return initial;
  try {
    const d = JSON.parse(raw) as Partial<Save>;
    const p = d.puzzle, h = d.hunt, score = d.score;
    if (!p || !Array.isArray(p.dials) || p.dials.length !== 3 ||
      p.dials.some(n => !Number.isInteger(n) || n < 0 || n > 3) ||
      typeof p.opened !== 'boolean' || !Number.isSafeInteger(p.attempts) || p.attempts < 0 ||
      !h || !Array.isArray(h.found) || h.found.some(id => typeof id !== 'string') ||
      !score || ![score.wins, score.losses, score.draws].every(n => Number.isSafeInteger(n) && n >= 0) ||
      !Number.isSafeInteger(d.rounds) || (d.rounds ?? -1) < 0 ||
      !Number.isFinite(d.airplaneBest) || (d.airplaneBest ?? -1) < 0) return initial;
    return d as Save;
  } catch { return initial; }
}
export default function RoomActivities({ ownerKey, side, onClose, onChangeSide }: {
  ownerKey: string; side: Side; onClose: () => void; onChangeSide: () => void;
}) {
  const [game, setGame] = useState<Game>('menu');
  const [data, setData] = useState<Save>(initial);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [round, setRound] = useState<RpsRound | null>(null);
  const [hint, setHint] = useState('');
  const [power, setPower] = useState(0.7);
  const [angle, setAngle] = useState(40);
  const [flight, setFlight] = useState<AirplaneFlight | null>(null);
  const [discovery, setDiscovery] = useState('');
  const key = '@lifequest/room-activities/v1/' + ownerKey;
  const loaded = loadedKey === key;
  const seed = useMemo(() => {
    let h = 127;
    for (const c of ownerKey) h = Math.imul(h, 31) + c.charCodeAt(0) | 0;
    return h;
  }, [ownerKey]);
  useEffect(() => {
    let active = true;
    setLoadedKey(null);
    AsyncStorage.getItem(key).then(raw => {
      if (!active) return;
      setData(safeLoad(raw));
      setLoadedKey(key);
    }).catch(() => {
      if (!active) return;
      setData(initial);
      setLoadedKey(null);
      setError('Could not load offline progress. Check device storage.');
    });
    return () => { active = false; };
  }, [key]);
  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(key, JSON.stringify(data)).catch(() => setError('Unable to save game progress.'));
  }, [data, key, loaded]);
  function chooseHand(hand: Hand) {
    const next = playRps(hand, data.rounds, seed);
    setRound(next);
    setData(p => ({ ...p, rounds: p.rounds + 1, score: tallyRps(p.score, next) }));
  }
  function tryPuzzle() {
    const next = tryOpenPuzzleBox(data.puzzle);
    setData(p => ({ ...p, puzzle: next }));
    setHint(next.opened ? 'The box clicks open. X left a tiny brass star inside.' : 'The lock stays shut. Try again.');
  }
  function discover(spot: HuntSpot) {
    const next = inspectHuntSpot(data.hunt, spot);
    setData(p => ({ ...p, hunt: next.state }));
    setDiscovery(next.discovered.length
      ? next.discovered.map(c => c.hint).join(' ') + (next.state.finished ? ' You found everything!' : '')
      : 'You already searched here.');
  }
  function throwPlane() {
    const next = airplaneFrame({ power, angleDeg: angle, wind: 0.1, elapsedMs: 2500 });
    setFlight(next);
    setData(p => ({ ...p, airplaneBest: Math.max(p.airplaneBest, next.score) }));
  }
  function action(label: string, onPress: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      onPress={onPress} style={({ pressed }) => [styles.action, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>;
  }
  const progress = huntProgress(data.hunt);
  const album = useMemo(() => {
    let book: KeepsakeAlbum = { items: [] };
    if (data.score.wins > 0) book = addKeepsake(book, {
      id: 'first-win', kind: 'milestone', title: 'First victory',
      note: 'X: “I let you win. Obviously.”', earnedAt: 0,
    });
    if (data.puzzle.opened) book = addKeepsake(book, {
      id: 'brass-star', kind: 'discovery', title: 'The brass star',
      note: 'Found inside X’s three-dial puzzle box.', earnedAt: 0,
    });
    if (progress.complete) book = addKeepsake(book, {
      id: 'room-explorer', kind: 'discovery', title: 'Room explorer',
      note: 'Five small secrets, all found.', earnedAt: 0,
    });
    if (data.airplaneBest >= 60) book = addKeepsake(book, {
      id: 'paper-plane', kind: 'paper-star', title: 'Paper pilot',
      note: 'A pretty decent landing. X almost looked impressed.', earnedAt: 0,
    });
    return book;
  }, [data, progress.complete]);
  if (game === 'rain') return <RainWindowCanvas ownerKey={ownerKey} onClose={() => setGame('menu')} />;
  if (game === 'tea') return <TeaSnackPanel ownerKey={ownerKey} onClose={() => setGame('menu')} />;
  if (game === 'falling-stars') return <FallingStarsPanel ownerKey={ownerKey} onClose={() => setGame('menu')} />;
  return <View style={styles.overlay} accessibilityViewIsModal accessibilityLabel="Activities with X">
    <View style={styles.header}>
      <Text accessibilityRole="header" style={styles.title}>
        {game === 'menu' ? 'Play with X' : games.find(g => g.id === game)?.title}
      </Text>
      {action('Close', onClose)}
    </View>
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      {!loaded && !error && <Text style={styles.text}>Loading your room games…</Text>}
      {loaded && <>
        {game !== 'menu' && action('‹ All activities', () => { setGame('menu'); setHint(''); setDiscovery(''); })}
        {game === 'menu' && <>
          <Text style={styles.text}>Little games for quiet moments. Your progress stays on this device.</Text>
          {games.map(g => <Pressable key={g.id} accessibilityRole="button" onPress={() => setGame(g.id)} style={styles.card}>
            <Text style={styles.heading}>{g.title}</Text><Text style={styles.subtle}>{g.subtitle}</Text>
          </Pressable>)}
        </>}
        {game === 'hands' && <>
          <Text style={styles.text}>X: “All right. Best of luck. You'll need it.”</Text>
          <Text style={styles.score}>You {data.score.wins} · X {data.score.losses} · Draws {data.score.draws}</Text>
          <View style={styles.row}>{hands.map(hand => <View key={hand} style={styles.flexAction}>
            {action(hand[0].toUpperCase() + hand.slice(1), () => chooseHand(hand))}
          </View>)}</View>
          {round && <View style={styles.card}>
            <Text style={styles.heading}>You: {round.player} · X: {round.x}</Text>
            <Text style={styles.text}>{round.result === 'win' ? 'You win!' : round.result === 'lose' ? 'X wins!' : 'Draw!'}</Text>
            <Text style={styles.subtle}>X: “{round.xLine}”</Text>
          </View>}
        </>}
        {game === 'puzzle' && <>
          <Text style={styles.text}>An old box rests on the shelf. Tap each dial to rotate through 0–3.</Text>
          <View style={styles.row}>{data.puzzle.dials.map((dial, index) =>
            <Pressable key={index} accessibilityRole="button" accessibilityLabel={'Dial ' + (index + 1) + ': ' + dial}
              disabled={data.puzzle.opened} onPress={() => setData(p => ({
                ...p, puzzle: rotatePuzzleDial(p.puzzle, index as 0 | 1 | 2),
              }))} style={styles.dial}>
              <Text style={styles.dialNumber}>{dial}</Text>
              <Text style={styles.subtle}>Dial {index + 1}</Text>
            </Pressable>)}</View>
          {action('Try opening', tryPuzzle, data.puzzle.opened)}
          {action('Read a clue', () => setHint(PUZZLE_BOX_HINTS[data.puzzle.attempts % PUZZLE_BOX_HINTS.length]))}
          <Text accessibilityLiveRegion="polite" style={styles.text}>{data.puzzle.opened
            ? 'Unlocked! X kept a brass star for you.' : hint || 'A tiny moon is carved into the lid.'}</Text>
          <Text style={styles.subtle}>Attempts: {data.puzzle.attempts}</Text>
        </>}
        {game === 'hunt' && <>
          <Text style={styles.score}>{progress.found} / {progress.total} secrets found</Text>
          <Text style={styles.text}>Search objects on both sides of X's room.</Text>
          <Text style={styles.heading}>Current side: {side === 'chair' ? 'Chair and desk' : 'Cupboard and window'}</Text>
          {spots[side].map(spot => <View key={spot}>{action('Search ' + spot, () => discover(spot))}</View>)}
          {action(side === 'chair' ? 'Go to cupboard side ›' : '‹ Go to chair side', onChangeSide)}
          <Text accessibilityLiveRegion="polite" style={styles.text}>{discovery || (progress.complete
            ? 'You discovered every secret!' : 'X: “Look closely. There are no ordinary corners.”')}</Text>
          <Text style={styles.subtle}>{ROOM_HUNT_CLUES.filter(c => data.hunt.found.includes(c.id))
            .map(c => c.id.replace(/-/g, ' ')).join(' · ')}</Text>
        </>}
        {game === 'keepsakes' && <>
          <Text style={styles.score}>{keepsakeProgress(album).total} / 4 keepsakes found</Text>
          <Text style={styles.text}>These are optional room-game memories. They appear automatically when you reach each milestone.</Text>
          {album.items.map(item => <View key={item.id} style={styles.card}>
            <Text style={styles.heading}>{item.title}</Text><Text style={styles.subtle}>{item.note}</Text>
          </View>)}
          {album.items.length === 0 && <Text style={styles.subtle}>Play with X to discover your first keepsake.</Text>}
        </>}
        {game === 'airplane' && <>
          <Text style={styles.text}>Pick a throwing strength and angle. X will judge the landing.</Text>
          <Text style={styles.heading}>Power: {Math.round(power * 100)}%</Text>
          <View style={styles.row}>{[0.4, 0.7, 1].map(value => <View key={value} style={styles.flexAction}>
            {action(Math.round(value * 100) + '%', () => setPower(value))}</View>)}</View>
          <Text style={styles.heading}>Angle: {angle}°</Text>
          <View style={styles.row}>{[20, 40, 60].map(value => <View key={value} style={styles.flexAction}>
            {action(value + '°', () => setAngle(value))}</View>)}</View>
          {action('Throw airplane ✈', throwPlane)}
          {flight && <View style={styles.card}>
            <Text style={styles.heading}>Landing score: {flight.score} / 100</Text>
            <Text style={styles.text}>X: “{flight.score > 70 ? 'Not bad. Do it again.' : 'That went about as expected.'}”</Text>
          </View>}
          <Text style={styles.subtle}>Your best: {data.airplaneBest} / 100</Text>
        </>}
      </>}
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  overlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 50,
    backgroundColor: '#17232cf9', paddingTop: 8 },
  header: { minHeight: 52, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', gap: 8 },
  title: { color: worldPalette.cream, fontSize: 19, fontWeight: '800', flexShrink: 1 },
  content: { paddingHorizontal: 12, paddingVertical: 12, gap: 12, paddingBottom: 34 },
  text: { color: worldPalette.cream, fontSize: 14, lineHeight: 20 },
  subtle: { color: '#d7bda0', fontSize: 13, lineHeight: 19 },
  error: { color: '#f6b7aa', fontSize: 14 },
  score: { color: '#fae1a8', fontSize: 19, fontWeight: '800', textAlign: 'center' },
  heading: { color: '#f4dab0', fontSize: 16, fontWeight: '800' },
  row: { flexDirection: 'row', gap: 7, justifyContent: 'space-between', alignItems: 'center' },
  flexAction: { flex: 1 },
  action: { backgroundColor: worldPalette.panel, borderColor: '#ae926a', borderWidth: 1,
    borderRadius: 9, paddingHorizontal: 8, paddingVertical: 9, minHeight: 44,
    alignItems: 'center', justifyContent: 'center' },
  actionText: { color: worldPalette.cream, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  disabled: { opacity: 0.5 }, pressed: { opacity: 0.7 },
  card: { padding: 13, gap: 6, borderWidth: 1, borderColor: '#8a6d4f',
    backgroundColor: '#33291f', borderRadius: 12 },
  dial: { flex: 1, minHeight: 94, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#372b1f', borderWidth: 2, borderColor: '#b49a6d', borderRadius: 12 },
  dialNumber: { color: '#f3d69d', fontSize: 30, fontWeight: '900' },
});
