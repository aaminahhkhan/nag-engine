import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import AsyncStorage from '../lib/accountStorage';
import {useRoomAndroidBack} from '../lib/useRoomAndroidBack';
import {
  roomActivityAlbum, keepsakeProgress, huntProgress, decodeRoomActivitySave, initialRoomActivitySave, mergeRoomActivityProgress,
  inspectHuntSpot, playRps, rotatePuzzleDial,
  tallyRps, tryOpenPuzzleBox,
  type Hand, type HuntSpot, type RoomActivitySave, type KeepsakeAlbum,
} from '@foundation/core';
import { worldPalette } from '../theme/worldPalette';
import RainWindowCanvas from './RainWindowCanvas';
import TeaSnackPanel from './TeaSnackPanel';
import FallingStarsPanel from './FallingStarsPanel';
import RoomHandDuel,{type DuelPresentation} from './RoomHandDuel';

import RoomPuzzleCloseup,{RoomPuzzleProp} from './RoomPuzzleCloseup';
import RoomHunt from './RoomHunt';

type Game = 'menu' | 'hands' | 'puzzle' | 'hunt' | 'rain' | 'keepsakes' | 'tea' | 'falling-stars';
type Side = 'chair' | 'cupboard';
type Save=RoomActivitySave;
type SaveSession={key:string;saved:Save;desired:Save;running:boolean};
const initial=initialRoomActivitySave();
const names: Record<Exclude<Game, 'menu'>, string> = {
  hands: 'Rock, paper, scissors', puzzle: 'Secret puzzle box', hunt: 'Hidden things',
  rain: 'Rainy window', keepsakes: 'Keepsakes', tea: 'Tea with X',
  'falling-stars': 'Falling stars',
};
const worldNames: Record<Exclude<Game,'menu'>,string> = {
  hands:'Challenge X', puzzle:'Puzzle box', hunt:'Look for clues',
  rain:'Trace the window', keepsakes:'Keepsakes', tea:'Tea & biscuits', 'falling-stars':'Falling stars',
};
type Prop = { game: Exclude<Game, 'menu'>; left: ViewStyle['left']; top: ViewStyle['top']; hint: string };
// These are room-space positions, not list-card locations. Touching an object
// starts its activity without replacing the illustrated X Room with a menu.
const propsBySide: Record<Side, readonly Prop[]> = {
  chair: [
    { game: 'hands', left: '71%', top: '47%', hint: 'Challenge X by his chair' },
    { game: 'puzzle', left: '69%', top: '17%', hint: 'Inspect the secret box on the shelf' },
    { game: 'hunt', left: '52%', top: '69%', hint: 'Search this side of the room' },
    { game: 'rain', left: '15%', top: '28%', hint: 'Draw on the rainy window' },
    { game: 'keepsakes', left: '78%', top: '29%', hint: 'Open the keepsake collection on the shelf' },
    { game: 'tea', left: '26%', top: '52%', hint: 'Share tea at X’s desk' },
    { game: 'falling-stars', left: '26%', top: '14%', hint: 'Watch for falling stars' },
  ],
  cupboard: [
    { game: 'hands', left: '57%', top: '70%', hint: 'Challenge X by the cupboard' },
    { game: 'puzzle', left: '42%', top: '38%', hint: 'Inspect the secret box in the cupboard' },
    { game: 'hunt', left: '24%', top: '72%', hint: 'Search the cupboard side' },
    { game: 'keepsakes', left: '78%', top: '22%', hint: 'Open the keepsake collection' },
    { game: 'tea', left: '73%', top: '52%', hint: 'Pause for a snack by the stool' },
  ],
};
// Small hand-drawn pixel silhouettes act as actual room objects rather than
// floating emoji or dark menu buttons. A transparent 50px hit area stays
// accessible even though the visible artwork is intentionally much smaller.
const roomPropPixels: Record<Exclude<Game, 'menu'|'puzzle'>, readonly string[]> = {
  hands: [
    '.........','..xxxxx..','.xxxxxxx.','.xxxxxxx.','.xxxxxxx.',
    '..xxxxx..','...xxx...','...xxx...','.........',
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
  if(game==='puzzle') return <RoomPuzzleProp/>;
  const colors = game === 'rain' ? ['#9fbed6','#e2f4ff','#637e9a']
    : game === 'tea' ? ['#deb78b','#fff0cb','#876045']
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

const roomSaveWrites=new Map<string,Promise<void>>();
const roomProgressFlushes=new Map<string,Promise<void>>();
async function readRoomSaveRaw(key:string){
  await roomProgressFlushes.get(key);
  await (roomSaveWrites.get(key)??Promise.resolve()).catch(()=>{});
  return AsyncStorage.getItem(key);
}
function updateRoomSave(key:string,update:(previous:Save)=>Save):Promise<void>{
  const apply=async()=>{
    const raw=await AsyncStorage.getItem(key);
    const previous=decodeRoomActivitySave(raw);
    const next=update(previous);
    if(next!==previous&&!(await AsyncStorage.compareAndSetItem(key,raw,JSON.stringify(next)))) {
      throw Error('Room progress changed before the save completed.');
    }
  };
  const write=(roomSaveWrites.get(key)??Promise.resolve()).catch(()=>{}).then(()=>
    Platform.OS==='web'&&typeof navigator!=='undefined'&&navigator.locks
      ? navigator.locks.request('lifequest:'+key,apply) : apply());
  roomSaveWrites.set(key,write);
  return write.finally(()=>{if(roomSaveWrites.get(key)===write)roomSaveWrites.delete(key);});
}

/** Read the same stored progress used by room games after any queued write finishes. */
export async function readRoomActivityKeepsakes(ownerKey:string):Promise<KeepsakeAlbum>{
  const key='@lifequest/room-activities/v1/'+ownerKey;
  return roomActivityAlbum(decodeRoomActivitySave(await readRoomSaveRaw(key)));
}

/** Save the physical flight's best landing without inventing a second wallet.
 * Called only when the actual airplane has visibly finished flying in the room.
 */
export async function recordRoomAirplaneLanding(ownerKey: string, score: number): Promise<void> {
  if (!ownerKey.trim() || !Number.isFinite(score)) throw new Error('Invalid airplane landing');
  const key = '@lifequest/room-activities/v1/' + ownerKey;
  const safeScore = Math.max(0, Math.min(100, Math.round(score)));
  await updateRoomSave(key,previous=>safeScore<=previous.airplaneBest
    ? previous : {...previous,airplaneBest:safeScore});
}

export default function RoomActivities({ ownerKey, side, initialGame, onClose, onChangeSide, onOpenTea, onStartHideSeek, onModalVisibility, presentDuel, reduceMotion, xPresent, xPose, curtainsOpen, onEnterWindow }: {
  ownerKey: string;
  side: Side;
  initialGame?: 'hunt';
  onClose: () => void;
  onOpenTea?: () => void;
  onStartHideSeek?: () => void;
  onModalVisibility: (open:boolean) => void;
  presentDuel:(value:DuelPresentation)=>void;
  reduceMotion:boolean;
  xPresent:boolean;
  xPose?:'chair'|'rug';
  curtainsOpen?:boolean;
  onEnterWindow?: (openCurtains:boolean) => Promise<'open'|'closed'|'unavailable'>;
  onChangeSide: (resume?: 'hunt') => void;
}) {
  const [game, setGame] = useState<Game>(initialGame ?? 'menu');
  useRoomAndroidBack(game==='menu' ? onClose : null);
  const [data, setData] = useState<Save>(initial);
  const saveSession=useRef<SaveSession|null>(null);
  const [saveStatus,setSaveStatus]=useState<'idle'|'saving'|'failed'>('idle');
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loadingRetry,setLoadingRetry]=useState(0);
  const [discovery, setDiscovery] = useState('');
  const [windowPending,setWindowPending]=useState(false);
  const [windowNotice,setWindowNotice]=useState('');
  const windowRequest=useRef(false);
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
    setSaveStatus('idle');
    readRoomSaveRaw(key).then(raw => {
      if (!active) return;
      const saved=decodeRoomActivitySave(raw);
      saveSession.current={key,saved,desired:saved,running:false};
      setData(saved);
      setLoadedKey(key);
      setError('');
    }).catch(() => {
      if (!active) return;
      saveSession.current=null;
      setData(initial);
      setLoadedKey(null);
      setError('Could not load offline progress. Your existing memories have not been reset.');
    });
    return () => { active = false; saveSession.current=null; };
  }, [key,loadingRetry]);
  const flushProgress=useCallback((scope:SaveSession)=>{
    if(scope.running||scope.saved===scope.desired)return;
    scope.running=true;
    const show=(status:typeof saveStatus)=>{if(saveSession.current===scope)setSaveStatus(status);};
    show('saving');
    const flush=(async()=>{
      try {
        while(scope.saved!==scope.desired){
          const before=scope.saved;
          const after=scope.desired;
          await updateRoomSave(scope.key,previous=>mergeRoomActivityProgress(previous,before,after));
          // Only advance the local baseline after this exact delta commits.
          scope.saved=after;
        }
        show('idle');
      } catch {
        show('failed');
      } finally {
        scope.running=false;
      }
    })();
    roomProgressFlushes.set(scope.key,flush);
    void flush.then(()=>{
      if(roomProgressFlushes.get(scope.key)===flush)roomProgressFlushes.delete(scope.key);
    });
  },[]);
  useEffect(()=>{
    const scope=saveSession.current;
    if(!loaded||scope?.key!==key)return;
    scope.desired=data;
    if(saveStatus!=='failed')flushProgress(scope);
  },[data,key,loaded,saveStatus,flushProgress]);

  const progressError=saveStatus==='failed'?'Unable to save game progress.':error;
  const committed=loaded?saveSession.current?.saved??data:initial;
  const saveRetry=saveStatus==='failed'?action('Retry saving game progress',()=>{
    if(saveSession.current)flushProgress(saveSession.current);
  }):null;

  function chooseHand(hand: Hand) {
    const next = playRps(hand, data.rounds, seed);
    setData(p => ({ ...p, rounds: p.rounds + 1, score: tallyRps(p.score, next) }));
    return next;
  }
  function tryPuzzle() {
    if (!loaded || data.puzzle.opened) return;
    const next = tryOpenPuzzleBox(data.puzzle);
    setData(p => ({ ...p, puzzle: next }));

  }
  function discover(spot: HuntSpot) {
    if (!loaded) return;
    const { discovered } = inspectHuntSpot(data.hunt, spot);
    setData(previous => {
      const next = inspectHuntSpot(previous.hunt, spot);
      return next.discovered.length ? { ...previous, hunt: next.state } : previous;
    });
    setDiscovery(discovered.length
      ? discovered.map(clue => clue.hint).join(' ')
      : 'You have already checked this place.');
  }
  async function chooseGame(next:Game){
    if(windowRequest.current)return;
    if((next==='rain'||next==='falling-stars')&&onEnterWindow){
      windowRequest.current=true;
      setWindowPending(true);
      setWindowNotice('');
      try{
        const result=await onEnterWindow(curtainsOpen===false);
        if(result==='open')setGame(next);
        else setWindowNotice(result==='closed'
          ? 'The curtains were closed. Choose whether to open them.'
          : 'Could not check the window. Try again.');
      }finally{
        windowRequest.current=false;
        setWindowPending(false);
      }
    }else if(next==='tea'&&onOpenTea)onOpenTea();
    else setGame(next);
  }
  const changeSide = () => onChangeSide(game === 'hunt' ? 'hunt' : undefined);
  const progress = huntProgress(data.hunt);
  const album = useMemo(()=>roomActivityAlbum(committed),[committed]);

  // Existing detailed experiences are retained until their art is integrated
  // into the physical room. They now launch from in-world affordances rather
  // than an opaque list of feature cards.
  const modalVisible=windowPending||game==='falling-stars'||game==='rain'||(loaded&&(game==='puzzle'||game==='hunt'));
  useLayoutEffect(()=>{
    if(!modalVisible)return;
    onModalVisibility(true);
    return ()=>onModalVisibility(false);
  },[modalVisible,onModalVisibility]);
  if (game === 'hands') return <RoomHandDuel score={data.score} available={loaded&&xPresent}
    error={progressError} saveRetry={saveRetry} reduceMotion={reduceMotion} present={presentDuel} onPlay={chooseHand}
    onFindX={side==='cupboard'&&loaded&&!xPresent?changeSide:undefined}
    onBack={()=>setGame('menu')} onClose={onClose}/>;
  if (game === 'puzzle' && loaded) return <RoomPuzzleCloseup box={data.puzzle} side={side}
    reduced={reduceMotion} error={progressError} saveRetry={saveRetry} saving={data.puzzle!==committed.puzzle} onBack={()=>setGame('menu')} onLatch={tryPuzzle}
    onRotate={index=>setData(p=>({...p,puzzle:rotatePuzzleDial(p.puzzle,index)}))}/>;
  if (game === 'hunt' && loaded) return <RoomHunt side={side} hunt={data.hunt} line={discovery} error={progressError} saveRetry={saveRetry}
    reduceMotion={reduceMotion} onSearch={discover} onCross={changeSide} onBack={()=>setGame('menu')} onClose={onClose}/>;
  if (game === 'rain') return <RainWindowCanvas ownerKey={ownerKey} onClose={() => setGame('menu')} />;
  if (game === 'tea') return <TeaSnackPanel ownerKey={ownerKey} side={side} onClose={() => setGame('menu')} />;
  if (game === 'falling-stars') return <FallingStarsPanel key={ownerKey} ownerKey={ownerKey} reduceMotion={reduceMotion} onClose={() => setGame('menu')} />;

  function action(label: string, fn: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
      onPress={fn} style={({ pressed }) => [styles.action, disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>;
  }

  return <View style={styles.overlay} pointerEvents="box-none" accessibilityLabel="Activities inside X’s room">
    {loaded && game === 'menu' && propsBySide[side].map(item=>item.game==='hands'&&side==='chair'&&xPose==='rug'
      ? {...item,left:'37%' as const,top:'67%' as const,hint:'Challenge X on the rug'} : item).map(item => {
      const actionLabel=curtainsOpen===false&&item.game==='rain'
        ? 'Open curtains to draw'
        : curtainsOpen===false&&item.game==='falling-stars'
          ? 'Open curtains to watch falling stars' : item.hint;
      return <Pressable key={item.game} testID={item.game==='hands'?'room-duel-opener':item.game==='puzzle'?'room-puzzle-opener':item.game==='hunt'?'room-hunt-opener':item.game==='falling-stars'?'room-stars-opener':item.game==='rain'?'room-rain-opener':undefined} accessibilityRole="button" accessibilityLabel={actionLabel} disabled={windowPending}
        onPress={() => { void chooseGame(item.game); setDiscovery(''); }}
        style={({ pressed }) => [styles.worldButton, { left: item.left, top: item.top }, pressed && styles.pressed]}>
        <PixelRoomObject game={item.game}/>
        <Text accessible={false} pointerEvents="none" style={styles.worldLabel}>{actionLabel===item.hint?worldNames[item.game]:item.game==='rain'?'Open & draw':'Open & watch'}</Text>
      </Pressable>;
    })}
    <View style={[styles.dock, game !== 'menu' && styles.dockExpanded]} pointerEvents="auto">
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>{game === 'menu' ? 'Play in the room' : names[game]}</Text>
        {action('✕', onClose)}
      </View>
      {!loaded ? <View style={styles.content}>
        <Text accessibilityLiveRegion="polite" style={styles.helper}>{error || 'Opening your saved room memories…'}</Text>
        {!!error&&action('Retry saved memories',()=>{setError('');setLoadingRetry(n=>n+1);})}
      </View>
        : <ScrollView keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {!!progressError && <Text accessibilityLiveRegion="polite" style={styles.error}>{progressError}</Text>}
          {saveRetry}
          {game !== 'menu' && action('‹ Back to room objects', () => {
            setGame('menu'); setDiscovery('');
          })}
          {game==='menu'&&windowPending&&<Text accessibilityLiveRegion="polite" style={styles.helper}>Checking the window…</Text>}
          {game==='menu'&&!!windowNotice&&<Text accessibilityLiveRegion="polite" style={styles.error}>{windowNotice}</Text>}
          {game === 'menu' && <View style={styles.menuRow}>
            <Text style={[styles.helper, styles.flex]}>Choose a labeled object in the room.</Text>
            {action(side === 'chair' ? 'Other side ›' : '‹ Chair side', changeSide, windowPending)}
          </View>}
          {game==='menu'&&onStartHideSeek&&action('Hide and seek with X',onStartHideSeek,!xPresent||windowPending)}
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
  worldLabel: {position:'absolute',top:39,minWidth:65,maxWidth:95,textAlign:'center',
    color:'#fff1cd',backgroundColor:'#263144f7',borderColor:'#b59463',borderWidth:1,borderRadius:4,
    paddingVertical:2,paddingHorizontal:4,fontSize:10,fontWeight:'800'},
  worldObject: { alignItems: 'center', justifyContent: 'center',
    // A subtle shadow grounds each prop without a floating dark button card.
    shadowColor: '#150e08', shadowOpacity: .5, shadowRadius: 1, elevation: 1 },
  worldPixel: { width: 3, height: 3 },
  pixelRow:{flexDirection:'row'},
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
  action: { ...buttonArt.tile,
     paddingHorizontal: 11, paddingVertical: 8,
    justifyContent: 'center', alignItems: 'center', minHeight: 40
  },
  actionText: { ...buttonArt.label, fontSize: 12,  textAlign: 'center' },
  disabled: { opacity: .45 }, pressed: { opacity: .75 },
  error: { color: '#ffbdb3', fontSize: 12 },
  score:{fontSize:15,color:'#f6d79d',fontWeight:'800',textAlign:'center'},
  xLine:{color:'#f6d79d',fontSize:14,lineHeight:20},
  albumRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    padding: 9, borderRadius: 8, backgroundColor: '#354149ac' },
  albumStar: { color: '#f8d08a', fontSize: 20 },
  albumTitle: { color: '#fce8bf', fontSize: 14, fontWeight: '800' },
});
