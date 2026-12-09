import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ROOM_HUNT_CLUES, PUZZLE_BOX_HINTS, addKeepsake, keepsakeProgress, huntProgress,
  initialHunt, initialPuzzleBox, inspectHuntSpot, playRps, rotatePuzzleDial,
  tallyRps, tryOpenPuzzleBox,
  type Hand, type HuntSpot, type HuntState,
  type PuzzleBoxState, type RpsRound, type RpsScore, type KeepsakeAlbum,
} from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';
import RainWindowCanvas from './RainWindowCanvas';
import TeaSnackPanel from './TeaSnackPanel';
import FallingStarsPanel from './FallingStarsPanel';

type Game = 'menu' | 'hands' | 'puzzle' | 'hunt' | 'rain' | 'keepsakes' | 'tea' | 'falling-stars';
type Side = 'chair' | 'cupboard';
type Save = {
  puzzle: PuzzleBoxState;
  hunt: HuntState;
  score: RpsScore;
  rounds: number;
  // Kept for backwards compatibility with existing saved plane achievements.
  // Paper airplanes are now launched in the real room by InRoomPaperAirplane.
  airplaneBest: number;
};
const initial: Save = {
  puzzle: initialPuzzleBox(), hunt: initialHunt(),
  score: { wins: 0, losses: 0, draws: 0 }, rounds: 0, airplaneBest: 0,
};
const names: Record<Exclude<Game, 'menu'>, string> = {
  hands: 'Rock, paper, scissors', puzzle: 'Secret puzzle box', hunt: 'Hidden things',
  rain: 'Rainy window', keepsakes: 'Keepsakes', tea: 'Tea with X',
  'falling-stars': 'Falling stars',
};
type Prop = { game: Exclude<Game, 'menu'>; left: ViewStyle['left']; top: ViewStyle['top']; hint: string };
// These are room-space positions, not list-card locations. Touching an object
// starts its activity without replacing the illustrated X Room with a menu.
const propsBySide: Record<Side, readonly Prop[]> = {
  chair: [
    { game: 'hands', left: '71%', top: '47%', hint: 'Challenge X by his chair' },
    { game: 'puzzle', left: '67%', top: '18%', hint: 'Inspect the secret box on the shelf' },
    { game: 'hunt', left: '52%', top: '69%', hint: 'Search this side of the room' },
    { game: 'rain', left: '17%', top: '23%', hint: 'Draw on the rainy window' },
    { game: 'keepsakes', left: '83%', top: '27%', hint: 'Open the keepsake collection on the shelf' },
    { game: 'tea', left: '26%', top: '52%', hint: 'Share tea at X’s desk' },
    { game: 'falling-stars', left: '48%', top: '19%', hint: 'Watch for falling stars' },
  ],
  cupboard: [
    { game: 'hands', left: '57%', top: '70%', hint: 'Challenge X by the cupboard' },
    { game: 'puzzle', left: '42%', top: '38%', hint: 'Inspect the secret box in the cupboard' },
    { game: 'hunt', left: '24%', top: '72%', hint: 'Search the cupboard side' },
    { game: 'keepsakes', left: '78%', top: '22%', hint: 'Open the keepsake collection' },
    { game: 'tea', left: '73%', top: '52%', hint: 'Pause for a snack by the stool' },
  ],
};
const huntTargets: Record<Side, readonly { spot: HuntSpot; left: ViewStyle['left']; top: ViewStyle['top']; label: string }[]> = {
  chair: [
    { spot: 'desk', left: '20%', top: '53%', label: 'Search the desk' },
    { spot: 'bookshelf', left: '35%', top: '33%', label: 'Search the bookshelf' },
  ],
  cupboard: [
    { spot: 'window', left: '11%', top: '24%', label: 'Search the window corner' },
    { spot: 'wardrobe', left: '48%', top: '38%', label: 'Search the wardrobe' },
    { spot: 'bed', left: '76%', top: '54%', label: 'Search the stool and blanket' },
  ],
};
const hands: readonly Hand[] = ['rock', 'paper', 'scissors'];
// Small original pixel hand silhouettes avoid platform emoji that clash with
// the approved pixel room and X's art. 7x7 cells keep consistent scale.
const handTiles: Record<Hand, readonly string[]> = {
  rock: ['..###..','.#####.','.#####.','.#####.','..###..','..###..','.......'],
  paper: ['.#.#.#.','#######','#######','#######','.#####.','..###..','.......'],
  scissors: ['.#...#.','.#...#.','..#.#..','...#...','..###..','.#####.','..###..'],
};
function PixelHand({hand}:{hand:Hand}) {
  return <View style={styles.pixelHand} pointerEvents="none" accessibilityLabel={hand}>
    {handTiles[hand].map((line,row)=><View key={row} style={styles.pixelRow}>
      {[...line].map((cell,col)=><View key={col} style={[
        styles.pixel, cell==='#' && styles.pixelFilled,
      ]}/>)}
    </View>)}
  </View>;
}

// Small hand-drawn pixel silhouettes act as actual room objects rather than
// floating emoji or dark menu buttons. A transparent 50px hit area stays
// accessible even though the visible artwork is intentionally much smaller.
const roomPropPixels: Record<Exclude<Game, 'menu'>, readonly string[]> = {
  hands: [
    '.........','..xxxxx..','.xxxxxxx.','.xxxxxxx.','.xxxxxxx.',
    '..xxxxx..','...xxx...','...xxx...','.........',
  ],
  puzzle: [
    '.........','..ooooo..','.oxxxxxo.','.oxoooxo.','.oxxoxxo.',
    '.oxoooxo.','.oxxxxxo.','..+++++..','.........',
  ],
  hunt: [
    '.........','..ooo....','.oxxo....','.oxxo....','..ooo+...',
    '....+....','.....+...','......+..','.........',
  ],
  rain: [
    '.........','..x...x..','..x...x..','..x.o.x..','..o.x.o..',
    '.....o...','...o.....','.........','.........',
  ],
  keepsakes: [
    '.........','..ooooo..','..ooxxo..','..oxoxo..','..ooxxo..',
    '..ooooo..','..+++++..','.........','.........',
  ],
  tea: [
    '.........','..o.o....','...o.....','.xxxxxo..','.xoooxxo.',
    '.xoooxxo.','..xxxxx..','...+++...','.........',
  ],
  'falling-stars': [
    '....o....','....o....','...oxo...','ooooxoooo','...oxo...',
    '....o....','....o....','.........','.........',
  ],
};
function PixelRoomObject({game}:{game:Exclude<Game, 'menu'>}) {
  const colors = game === 'rain' ? ['#9fbed6','#e2f4ff','#637e9a']
    : game === 'tea' ? ['#deb78b','#fff0cb','#876045']
    : game === 'puzzle' ? ['#73513a','#dcac69','#463020']
    : game === 'hunt' ? ['#b4a5a0','#fae2ab','#6a5546']
    : game === 'falling-stars' ? ['#ddac70','#fff6c6','#9c7451']
    : ['#a47b5d','#f3cf94','#5f463c'];
  return <View pointerEvents="none" testID="room-activity-pixel-prop" style={styles.worldObject}>
    {roomPropPixels[game].map((line,row)=><View key={row} style={styles.pixelRow}>
      {[...line].map((pixel,col)=><View key={col} style={[
        styles.worldPixel,
        pixel === 'x' && {backgroundColor:colors[0]},
        pixel === 'o' && {backgroundColor:colors[1]},
        pixel === '+' && {backgroundColor:colors[2]},
      ]}/>)}
    </View>)}
  </View>;
}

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

/** Save the physical flight's best landing without inventing a second wallet.
 * Called only when the actual airplane has visibly finished flying in the room.
 */
export async function recordRoomAirplaneLanding(ownerKey: string, score: number): Promise<void> {
  if (!ownerKey.trim() || !Number.isFinite(score)) throw new Error('Invalid airplane landing');
  const key = '@lifequest/room-activities/v1/' + ownerKey;
  const raw = await AsyncStorage.getItem(key);
  const previous = safeLoad(raw);
  const safeScore = Math.max(0, Math.min(100, Math.round(score)));
  if (safeScore <= previous.airplaneBest) return;
  await AsyncStorage.setItem(key, JSON.stringify({ ...previous, airplaneBest: safeScore }));
}

export default function RoomActivities({ ownerKey, side, initialGame, onClose, onChangeSide, onOpenTea }: {
  ownerKey: string;
  side: Side;
  initialGame?: 'hunt';
  onClose: () => void;
  onOpenTea?: () => void;
  onChangeSide: (resume?: 'hunt') => void;
}) {
  const [game, setGame] = useState<Game>(initialGame ?? 'menu');
  const [data, setData] = useState<Save>(initial);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [round, setRound] = useState<RpsRound | null>(null);
  const [hint, setHint] = useState('');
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
      setError('');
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
    if (!loaded) return;
    const next = playRps(hand, data.rounds, seed);
    setRound(next);
    setData(p => ({ ...p, rounds: p.rounds + 1, score: tallyRps(p.score, next) }));
  }
  function tryPuzzle() {
    if (!loaded || data.puzzle.opened) return;
    const next = tryOpenPuzzleBox(data.puzzle);
    setData(p => ({ ...p, puzzle: next }));
    setHint(next.opened
      ? 'It clicks open. X left a little brass star inside.'
      : 'The lock refuses to budge. Maybe look around for a clue.');
  }
  function discover(spot: HuntSpot) {
    if (!loaded) return;
    const next = inspectHuntSpot(data.hunt, spot);
    setData(p => ({ ...p, hunt: next.state }));
    setDiscovery(next.discovered.length
      ? next.discovered.map(c => c.hint).join(' ') + (next.state.finished ? ' You found every secret.' : '')
      : 'You have already checked this place.');
  }
  function chooseGame(next:Game){if(next==='tea'&&onOpenTea)onOpenTea();else setGame(next);}
  const changeSide = () => onChangeSide(game === 'hunt' ? 'hunt' : undefined);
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

  // Existing detailed experiences are retained until their art is integrated
  // into the physical room. They now launch from in-world affordances rather
  // than an opaque list of feature cards.
  if (game === 'rain') return <RainWindowCanvas ownerKey={ownerKey} onClose={() => setGame('menu')} />;
  if (game === 'tea') return <TeaSnackPanel ownerKey={ownerKey} side={side} onClose={() => setGame('menu')} />;
  if (game === 'falling-stars') return <FallingStarsPanel ownerKey={ownerKey} onClose={() => setGame('menu')} />;

  function action(label: string, fn: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      onPress={fn} style={({ pressed }) => [styles.action, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>;
  }

  return <View style={styles.overlay} pointerEvents="box-none" accessibilityLabel="Activities inside X’s room">
    {loaded && game === 'menu' && propsBySide[side].map(item =>
      <Pressable key={item.game} accessibilityRole="button" accessibilityLabel={item.hint}
        onPress={() => { chooseGame(item.game); setHint(''); setDiscovery(''); }}
        style={({ pressed }) => [styles.worldButton, { left: item.left, top: item.top }, pressed && styles.pressed]}>
        <PixelRoomObject game={item.game}/>
      </Pressable>)}
    {loaded && game === 'hunt' && huntTargets[side].map(item =>
      <Pressable key={item.spot} accessibilityRole="button" accessibilityLabel={item.label}
        accessibilityState={{ selected: data.hunt.found.some(id => id.includes(item.spot)) }}
        onPress={() => discover(item.spot)}
        style={({ pressed }) => [styles.huntTarget, { left: item.left, top: item.top },
          data.hunt.found.some(id => id.includes(item.spot)) && styles.foundTarget,
          pressed && styles.pressed]}>
        <PixelRoomObject game="hunt"/>
      </Pressable>)}
    {loaded && game === 'puzzle' && <View pointerEvents="none" style={[styles.worldPuzzle, side === 'cupboard' && styles.worldPuzzleCupboard]}>
      <View style={[styles.puzzleLid, data.puzzle.opened && styles.puzzleLidOpen]} />
      <View style={styles.puzzleFace}>
        <Text style={styles.puzzleMark}>{data.puzzle.opened ? '✦' : '☾'}</Text>
      </View>
    </View>}
    {loaded && game === 'hands' && round && <View pointerEvents="none" style={[styles.worldHands, side === 'cupboard' && styles.worldHandsCupboard]}>
      <View style={styles.pixelPair}><PixelHand hand={round.player}/><PixelHand hand={round.x}/></View>
    </View>}
    <View style={[styles.dock, game !== 'menu' && styles.dockExpanded]} pointerEvents="auto">
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>{game === 'menu' ? 'Play in the room' : names[game]}</Text>
        {action('✕', onClose)}
      </View>
      {!loaded ? <Text style={styles.helper}>{error || 'Opening your saved room memories…'}</Text>
        : <ScrollView keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
          {game !== 'menu' && action('‹ Back to room objects', () => {
            setGame('menu'); setHint(''); setDiscovery('');
          })}
          {game === 'menu' && <View style={styles.menuRow}>
            <Text style={[styles.helper, styles.flex]}>Touch the small objects around X’s room to play.</Text>
            {action(side === 'chair' ? 'Other side ›' : '‹ Chair side', changeSide)}
          </View>}
          {game === 'hands' && <>
            <Text style={styles.helper}>X is watching your hand. Choose on three.</Text>
            <View style={styles.row}>{hands.map(hand =>
              <Pressable key={hand} accessibilityRole="button" accessibilityLabel={'Choose ' + hand}
                onPress={() => chooseHand(hand)} style={styles.handAction}>
                <PixelHand hand={hand}/>
                <Text style={styles.actionText}>{hand}</Text>
              </Pressable>)}</View>
            <Text style={styles.score}>You {data.score.wins} · X {data.score.losses} · Draws {data.score.draws}</Text>
            {round && <Text accessibilityLiveRegion="polite" style={styles.xLine}>
              {round.result === 'win' ? 'You got him.' : round.result === 'lose' ? 'X got you.' : 'A draw.'}  X: “{round.xLine}”
            </Text>}
          </>}
          {game === 'puzzle' && <>
            <Text style={styles.helper}>The box has three stiff dials. Rotate them; try the lid.</Text>
            <View style={styles.row}>{data.puzzle.dials.map((dial, index) =>
              <Pressable key={index} accessibilityRole="button"
                accessibilityLabel={'Rotate puzzle dial ' + (index + 1) + ', currently ' + dial}
                disabled={data.puzzle.opened}
                onPress={() => setData(p => ({ ...p, puzzle: rotatePuzzleDial(p.puzzle, index as 0 | 1 | 2) }))}
                style={[styles.dial, data.puzzle.opened && styles.disabled]}>
                <Text style={styles.dialNumber}>{dial}</Text>
              </Pressable>)}</View>
            <View style={styles.row}>
              {action(data.puzzle.opened ? 'Box opened ✓' : 'Lift the lid', tryPuzzle, data.puzzle.opened)}
              {!data.puzzle.opened && action('Find a clue', () =>
                setHint(PUZZLE_BOX_HINTS[data.puzzle.attempts % PUZZLE_BOX_HINTS.length]))}
            </View>
            <Text accessibilityLiveRegion="polite" style={styles.xLine}>
              {data.puzzle.opened ? 'Inside the box: a tiny brass star, saved in Keepsakes.' : hint || 'A little moon is carved into the wood.'}
            </Text>
          </>}
          {game === 'hunt' && <>
            <Text style={styles.score}>{progress.found} / {progress.total} secrets</Text>
            <Text style={styles.helper}>Look for the search symbols on furniture. The other side has more hiding places.</Text>
            {action(side === 'chair' ? 'Search cupboard side ›' : '‹ Search chair side', changeSide)}
            <Text accessibilityLiveRegion="polite" style={styles.xLine}>{discovery ||
              (progress.complete ? 'You found everything. X looks mildly impressed.' : 'X: “You’re overlooking something.”')}</Text>
            {progress.found > 0 && <Text style={styles.helper}>
              {ROOM_HUNT_CLUES.filter(clue => data.hunt.found.includes(clue.id)).map(clue => clue.id.replace(/-/g, ' ')).join(' · ')}
            </Text>}
          </>}
          {game === 'keepsakes' && <>
            <Text style={styles.score}>{keepsakeProgress(album).total} / 4 found</Text>
            <Text style={styles.helper}>These are memories from playing with X, not shop purchases.</Text>
            {album.items.map(item => <View key={item.id} style={styles.albumRow}>
              <Text style={styles.albumStar}>✦</Text>
              <View style={styles.flex}><Text style={styles.albumTitle}>{item.title}</Text>
                <Text style={styles.helper}>{item.note}</Text></View>
            </View>)}
            {album.items.length === 0 && <Text style={styles.xLine}>The album is empty. X hasn't written anything in it yet.</Text>}
          </>}
        </ScrollView>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 50 },
  worldButton: { position: 'absolute', width: 50, height: 50,
    alignItems: 'center', justifyContent: 'center', backgroundColor: 'transparent' },
  worldObject: { alignItems: 'center', justifyContent: 'center',
    // A subtle shadow grounds each prop without a floating dark button card.
    shadowColor: '#150e08', shadowOpacity: .5, shadowRadius: 1, elevation: 1 },
  worldPixel: { width: 3, height: 3 },
  huntTarget: { position: 'absolute', width: 50, height: 50,
    backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  foundTarget: { opacity: .42 },
  worldPuzzle: { position: 'absolute', left: '64%', top: '18%', width: '25%',
    height: 64, alignItems: 'center', justifyContent: 'flex-end' },
  worldPuzzleCupboard: { left: '38%', top: '36%' },
  puzzleLid: { width: '82%', height: 15, borderRadius: 3, backgroundColor: '#a87a4a',
    borderColor: '#e5bb80', borderWidth: 2 },
  puzzleLidOpen: { transform: [{ translateY: -25 }, { rotate: '-16deg' }] },
  puzzleFace: { width: '76%', height: 47, backgroundColor: '#5e3e29',
    borderColor: '#c39456', borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  puzzleMark: { color: '#f2d394', fontSize: 24 },
  worldHands: { position: 'absolute', left: '52%', top: '44%', width: '45%',
    alignItems: 'center', justifyContent: 'center' },
  worldHandsCupboard: { left: '46%', top: '61%' },
  pixelPair: { flexDirection:'row',alignItems:'center',justifyContent:'center',gap:17 },
  pixelHand: { padding:3,alignItems:'center',justifyContent:'center' },
  pixelRow: { flexDirection:'row' },
  pixel: { width:4,height:4 },
  pixelFilled: { backgroundColor:'#e9bd79' },
  dock: { position: 'absolute', bottom: 13, left: 10, right: 10, maxHeight: '45%',
    backgroundColor: '#17232df2', borderColor: '#ab8962', borderWidth: 1,
    borderRadius: 14, paddingBottom: 4 },
  dockExpanded: { maxHeight: '62%' },
  header: { minHeight: 48, paddingHorizontal: 10, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { color: worldPalette.cream, fontWeight: '800', fontSize: 15, flexShrink: 1 },
  content: { gap: 9, padding: 10, paddingTop: 2, paddingBottom: 12 },
  helper: { color: '#e4d4b8', fontSize: 12, lineHeight: 18 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
  action: { borderRadius: 8, borderColor: '#997b58', borderWidth: 1,
    backgroundColor: '#35434c', paddingHorizontal: 11, paddingVertical: 8,
    justifyContent: 'center', alignItems: 'center', minHeight: 40 },
  actionText: { color: '#ffe6ba', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  disabled: { opacity: .45 }, pressed: { opacity: .75 },
  error: { color: '#ffbdb3', fontSize: 12 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'space-around' },
  handAction: { flex: 1, minHeight: 65, borderRadius: 10, backgroundColor: '#39434a',
    alignItems: 'center', justifyContent: 'center', gap: 2,
    borderWidth: 1, borderColor: '#9a805d' },
  score: { fontSize: 15, color: '#f6d79d', fontWeight: '800', textAlign: 'center' },
  xLine: { color: '#fbe4c4', fontSize: 12, lineHeight: 18, fontWeight: '500' },
  dial: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#634832', borderWidth: 2, borderColor: '#bd9764', borderRadius: 8 },
  dialNumber: { color: '#ffe0a4', fontSize: 27, fontWeight: '800' },
  albumRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    padding: 9, borderRadius: 8, backgroundColor: '#354149ac' },
  albumStar: { color: '#f8d08a', fontSize: 20 },
  albumTitle: { color: '#fce8bf', fontSize: 14, fontWeight: '800' },
});
