import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { advanceRoomNote, achievementDefs, emptyRoomNotebook, nextRoomNote, readRoomNotebook, roomNotePages, storeRoomNote, pokeDuringRoomVisit, recentRoomExits, roomDialogueForVisit, roomLineReadingMs, roomSulkRemaining, shopItems, invitedPaperStar, paperStarScene, type PaperStarOrigin, paperStarJarItem, canUseStudyLamp, rugFoot, standingActorBox, chairActorBox, cornerActorBox, ROOM_UNLOCK_EXAMPLES, ROOM_HUNT_CLUES, unlockRoomFeature, type Keepsake, type RoomVisit, type RoomExitMemory, type RoomNoteAction, type RoomNoteId, type RoomNotebook, type RoomNoteStage, type RewardsState } from '@foundation/core';
import RoomWindowMoment from './RoomWindowMoment';
import RoomStarMoment from './RoomStarMoment';
import RoomNapMoment from './RoomNapMoment';
import ConnectedRoomPreview from './ConnectedRoomPreview';
import RoomAirplane, { FoldedPaperPlane } from './RoomAirplane';
import { DeskPuzzleProp, RoomPuzzleBox, RoomTea, TeaTableProp } from './RoomGatherings';
import DeskStudy, { deskClockText } from './DeskStudy';
import { useDeskFocus } from '../lib/useDeskFocus';
import RoomMicMoment from './RoomMicMoment';
import { useRoomSurprise } from '../lib/useRoomSurprise';
import { usePaperStarJar } from '../lib/usePaperStarJar';
import { useStudyLamp } from '../lib/useStudyLamp';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';
import { FutureLettersPanel, KeepsakeAlbumPanel } from './RoomMemoryPanels';
import RoomRainGlass, { RoomSavedWindowMarks } from './RoomRainGlass';
import RoomLivingPanel from './RoomLivingPanel';
import RoomToolsMenu from './RoomToolsMenu';
import RoomFurnitureProps from './RoomFurnitureProps';
import RoomAtmosphereOverlay from './RoomAtmosphereOverlay';
import { RoomHandGame, RoomWindowStars } from './RoomWorldGames';
import { useRoomLiving } from '../lib/useRoomLiving';
import { useRoomGames } from '../lib/useRoomGames';
import { useRoomMemories } from '../lib/useRoomMemories';
import { useRoomHunt } from '../lib/useRoomHunt';
import { useRoomSpeech } from '../lib/useRoomSpeech';
import ChairSideEye from './ChairSideEye';
import FoldedRoomNote from './FoldedRoomNote';
import { worldPalette } from '../theme/worldPalette';

type Detail = 'airplane' | 'rps' | 'puzzle' | 'play' | 'tea' | 'stars' | 'furniture' | 'desk' | 'shelf' | 'decor' | 'drawer' | 'window' | null;
const paperAirplaneUnlock = ROOM_UNLOCK_EXAMPLES.find(feature => feature.id === 'paper-airplane');
type RestingSpot = 'chair' | 'rug';

type Props = {
  state: RewardsState | null;
  error: string;
  busy: boolean;
  onHome: () => void;
  onShop: (highlightJar?: boolean) => void;
  onChat: () => void;
  onPoke: () => void;
  sulkEndsAt: number;
  onExit: () => void;
  onQuiet: () => void;
  noteKey: string;
  noteRecipient: string;
  exitMemory: RoomExitMemory | null;
  trust: number | null;
  onDismiss: () => void;
  onRefresh: () => void;
  onEquip: (id?: string) => void;
};

const starJarArt=require('../../assets/room-props/paper-star-jar.png');
const paperStarArt=require('../../assets/room-moments/paper-star.png');
const sceneArt = require('../../assets/x-room-attic.webp');
const xIdle = require('../../assets/room-props/x-attic-idle.png');
const xWarning = require('../../assets/room-props/x-attic-warning.png');
const xChairAngry = require('../../assets/room-props/x-attic-chair-angry.png');
const xChair = require('../../assets/room-props/x-attic-chair.png');
const xSulk = require('../../assets/room-props/x-attic-sulk.png');

const decorations = {
  lamp: { art: require('../../assets/room-props/lamp-pixel.png'), location: { left: '19%', top: '47.5%', width: '13%', height: '7.5%' } as ViewStyle },
  plant: { art: require('../../assets/room-props/plant-pixel.png'), location: { left: '75%', top: '19.4%', width: '13%', height: '7.5%' } as ViewStyle },
  books: { art: require('../../assets/room-props/books-pixel.png'), location: { left: '26%', top: '48%' } as ViewStyle },
};

export default function XRoomScene({ state, error, busy, onHome, onShop, onChat, onRefresh, onEquip, onPoke, onDismiss, sulkEndsAt, onExit, onQuiet, noteKey, noteRecipient, exitMemory, trust }: Props) {
  const [detail, setDetail] = useState<Detail>(null);
  const [toolsOpen,setToolsOpen]=useState(false);
  const [labels,setLabels]=useState(false);
  const closeTools=useCallback(()=>setToolsOpen(false),[]);
  const game = detail === 'airplane' || detail === 'rps' || detail === 'puzzle' ? detail : null;
  const playingPlane=game==='airplane';
  const inWorld=!!game||detail==='stars'||detail==='tea'||detail==='window';
  const panelKind = game ?? (detail === 'desk' || detail === 'decor' || detail === 'window' || detail === 'play' || detail==='stars' || detail==='tea' ? detail : null);
  const panelTitle = game === 'airplane' ? 'Paper airplane' : game === 'rps' ? 'Rock, paper, scissors'
    : game === 'puzzle' ? 'Puzzle box' : detail === 'play' ? 'Play with X' : detail === 'desk' ? 'On the desk' : detail === 'window' ? 'Window nook' : 'Make it yours';
  const planeAvailable = !!state && !!paperAirplaneUnlock && unlockRoomFeature(paperAirplaneUnlock, {
    level: state.level, trust: trust ?? 0, discoveries: new Set(),
  }).available;
  const dismissPanel = useCallback(() => setDetail(null), []);
  const panelRef = usePanelKeyboard(panelKind, dismissPanel);
  const [sideEye, setSideEye] = useState(false);
  const [roomSize,setRoomSize]=useState({width:0,height:0});
  const panelContentHeight = roomSize.height ? Math.max(120, roomSize.height - 100) : 360;
  const [spot, setSpot] = useState<RestingSpot>('chair');
  const [crossFrom,setCrossFrom] = useState<RestingSpot|null>(null);
  const {shown, enqueue, finish, clear} = useRoomSpeech();
  const closing = useRef(false);
  const warning = shown?.id.startsWith('warn-') === true;
  const [exitLine, setExitLine] = useState('');
  const [note, setNote] = useState<RoomNoteStage>('finished');
  const [noteNudges, setNoteNudges] = useState(0);
  const [aside, setAside] = useState('');
  const noteRef = useRef<RoomNoteStage>('finished');
  const [notebook, setNotebook] = useState<RoomNotebook>(emptyRoomNotebook);
  const notebookRef = useRef<RoomNotebook>(emptyRoomNotebook);
  const [keepsakeId, setKeepsakeId] = useState<string | null>(null);
  const [memoryPage,setMemoryPage]=useState<'letters'|'album'|null>(null);
  const [drawerPage, setDrawerPage] = useState<RoomNoteId | null>(null);
  const storageKey = '@lifequest/room-notebook/v1/' + noteKey.split('/')[0];
  const noteDay = noteKey.split('/')[1];
  const focus = useDeskFocus(noteKey.split('/')[0]);
  const focusPresent = focus.state.kind === 'running' || focus.state.kind === 'paused';
  const deskReading = focus.state.kind === 'running' && focus.seconds > 0;
  const deskBookmark = focus.state.kind === 'bookmark' || (focus.state.kind==='running' && focus.seconds===0);
  const hasNote = note === 'held' || note === 'read';
  const currentPage = nextRoomNote(notebook, noteDay);
  const drawerEntry = roomNotePages.find(page => page.id === drawerPage);
  useEffect(() => {
    let active = true;
    noteRef.current = 'finished';
    setNote('finished');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(noteDay ?? '')) return;
    void AsyncStorage.getItem(storageKey).then(raw => {
      if (!active) return;
      const loaded = readRoomNotebook(raw);
      notebookRef.current = loaded;
      setNotebook(loaded);
      if (nextRoomNote(loaded,noteDay)) {
        noteRef.current = 'available';
        setNote('available');
      }
    }).catch(() => {}); // Storage failure must not prevent entering the room.
    return () => { active = false; };
  }, [storageKey,noteDay]);

  function archiveNote(id: RoomNoteId, read: boolean, day?: string) {
    const saved = storeRoomNote(notebookRef.current,id,read,day);
    notebookRef.current = saved;
    setNotebook(saved);
    void AsyncStorage.setItem(storageKey,JSON.stringify(saved)).catch(() => {});
  }
  useEffect(() => {
    if (note !== 'held') return;
    // Two in-scene followups at most; no repeated alerts or new rules-engine pokes.
    const first = setTimeout(() => setNoteNudges(before=>Math.max(before,1)), 5200);
    const second = setTimeout(() => setNoteNudges(before=>Math.max(before,2)), 10_700);
    return () => { clearTimeout(first); clearTimeout(second); };
  }, [note]);
  useEffect(() => {
    if (!aside) return;
    const timer = setTimeout(() => setAside(''), 7000);
    return () => clearTimeout(timer);
  }, [aside]);
  function handleNote(action: RoomNoteAction) {
    const next = advanceRoomNote(noteRef.current, action);
    if (!next.response || !currentPage) return;
    surprise.yieldToInteraction();
    noteRef.current = next.stage;
    setNote(next.stage);
    clear();
    setAside('');
    setDetail(null);
    setNoteNudges(0);
    onDismiss();
    if (next.stage === 'finished') archiveNote(currentPage.id, next.response === 'corner', noteDay);
    if (next.response === 'relieved') setAside('You left it folded. Thanks.');
    if (next.response === 'corner') {
      visit.current = null;
      setAside('I’ll sit over here for a bit.');
      onQuiet();
    }
  }

  const [leaving, setLeaving] = useState(false);
  const [sulking, setSulking] = useState(() => roomSulkRemaining(sulkEndsAt, Date.now()) > 0);
  const visit = useRef<RoomVisit | null>(null);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exited = useRef(false);
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  const leaveAfterBoundary = useCallback(() => {
    if (exited.current) return;
    exited.current = true;
    if (exitTimer.current !== null) clearTimeout(exitTimer.current);
    onExitRef.current();
  }, []);
  useEffect(() => {
    const remaining = roomSulkRemaining(sulkEndsAt, Date.now());
    setSulking(remaining > 0);
    if (remaining <= 0) return;
    const timer = setTimeout(() => setSulking(false), remaining);
    return () => clearTimeout(timer);
  }, [sulkEndsAt]);
  useEffect(() => () => {
    if (exitTimer.current !== null) clearTimeout(exitTimer.current);
  }, []);
  useEffect(() => {
    if (!leaving || !shown?.id.startsWith('exit-') || exitTimer.current !== null) return;
    setExitLine(shown.text);
    exitTimer.current = setTimeout(leaveAfterBoundary, roomLineReadingMs(shown.text));
  },[leaveAfterBoundary,leaving,shown]);
  const [reduceMotion, setReduceMotion] = useState(true);
  const rain = useRef(new Animated.Value(0)).current;
  const step = useRef(new Animated.Value(0)).current;
  const open = state?.room_open === true;
  const jarSupported=state?.star_jar_available===true;
  const ownsJar=jarSupported && state?.owned.includes(paperStarJarItem.id)===true;
  const jar=usePaperStarJar(noteKey.split('/')[0]);
  const surprise = useRoomSurprise(open && !crossFrom && focus.ready && !focusPresent && !sulking && trust !== null && (!jarSupported || jar.ready),
    noteKey.split('/')[0], noteDay, {hour:new Date().getHours(),trust:trust ?? undefined});
  const [invitedStar,setInvitedStar]=useState<PaperStarOrigin|null>(null);
  const starOrigin=invitedStar ?? surprise.origin ?? {kind:'replay'} as const;
  const activeMoment=invitedStar?'star':surprise.playing;
  const invitation=ownsJar&&jar.ready ? invitedPaperStar(noteDay,jar.memory) : null;
  function startJarFold(){
    if(!invitation||focusPresent||sulking||leaving)return;
    surprise.stop();clear();setAside('');setSideEye(false);setDetail(null);setInvitedStar(invitation);
  }
  function endJarFold(){setInvitedStar(null);surprise.stop();}
  const starMode=jarSupported ? paperStarScene(ownsJar,jar.memory,starOrigin) : 'replay';
  const momentPlaying = activeMoment && !focusPresent && !sulking && !leaving && !hasNote && !detail;
  const previewControl = Platform.OS === 'web' &&
    process.env.EXPO_PUBLIC_LIFEQUEST_ROOM_PREVIEW === '1' &&
    process.env.EXPO_PUBLIC_SUPABASE_URL === 'https://lifequest-demo.invalid';
  const connectedPreview = process.env.EXPO_PUBLIC_LIFEQUEST_CONNECTED_ROOM === '1';
  const games = useRoomGames(noteKey.split('/')[0],open);
  const living=useRoomLiving(noteKey.split('/')[0],noteDay,connectedPreview&&open);
  const roomMemory = useRoomMemories(noteKey.split('/')[0],open);
  const hunt = useRoomHunt(noteKey.split('/')[0],connectedPreview && open);
  const [clueReply,setClueReply] = useState('');
  function findClue(spot: Parameters<typeof hunt.inspect>[0]) {
    const result = hunt.inspect(spot);
    if (!result) return;
    const replies: Record<string,string> = {
      'ink-mark':'“Oh, that ink mark. I thought I’d wiped it off.”',
      'rain-note':'“It’s a note, not a leak. I stuck it there yesterday.”',
      'folded-page':'“That fold was deliberate. Mostly.”',
      'loose-button':'“There it is! I thought the coat ate it.”',
      'paper-moon':'“I was making a moon and fell asleep halfway through.”',
    };
    setClueReply(result.complete ? '“You found every one. I might have to hide them better next time.”' : replies[result.id]);
  }
  function replayMic() {
    setAside('');
    clear();
    setSideEye(false);
    surprise.start('mic');
  }
  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(enabled => { if (active) setReduceMotion(enabled); });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; sub.remove(); };
  }, []);
  useEffect(() => {
    if (reduceMotion || !open) {
      rain.setValue(0);
      return;
    }
    const mist = Animated.loop(Animated.sequence([
      Animated.timing(rain, { toValue: 1, duration: 2100, useNativeDriver: true, isInteraction: false }),
      Animated.timing(rain, { toValue: 0, duration: 2300, useNativeDriver: true, isInteraction: false }),
    ]));
    mist.start();
    return () => mist.stop();
  }, [open, rain, reduceMotion]);
  useEffect(() => {
    if (!open || sulking || leaving || detail || shown || hasNote || aside || momentPlaying || focusPresent) return;
    // X moves on his own during a quiet visit, never while someone is tapping.
    const timer = setTimeout(() => setSpot(before => before === 'chair' ? 'rug' : 'chair'), spot === 'chair' ? 38_000 : 29_000);
    return () => clearTimeout(timer);
  }, [open, sulking, leaving, detail, shown, spot, hasNote, aside, momentPlaying, focusPresent]);
  useEffect(() => {
    if (!sideEye) return;
    const timer = setTimeout(() => setSideEye(false), 1650);
    return () => clearTimeout(timer);
  },[sideEye]);
  useEffect(() => {
    if (reduceMotion) {
      step.stopAnimation();
      step.setValue(0);
    }
    return () => step.stopAnimation();
  }, [reduceMotion, step]);
  function tapX() {
    setClueReply('');
    if (sulking || closing.current || momentPlaying || focusPresent) return;
    if (hasNote) return; // The note’s own followups have their own reading time.
    surprise.yieldToInteraction();
    if (aside) setAside('');
    if (detail) setDetail(null);
    const now = Date.now();
    const next = pokeDuringRoomVisit(visit.current, now);
    visit.current = next.visit;
    const copy = roomDialogueForVisit(recentRoomExits(exitMemory,now));
    if (next.visit.taps === 1) {
      if (spot === 'chair' && !reduceMotion) setSideEye(true);
      onDismiss();
      const line = recentRoomExits(exitMemory,now) > 0 ? 'Oh. Back already?'
        : spot === 'chair' ? 'Mm? I was on the good bit.' : 'Hm? What is it?';
      enqueue({id:'poke-'+now,text:line});
    } else if (next.visit.taps === 3) {
      enqueue({id:'nudge-'+now,text:copy.nudge});
    } else if (next.reaction === 'warn') {
      enqueue({id:'warn-'+now,text:copy.warning});
    } else if (next.reaction === 'leave') {
      closing.current = true;
      setLeaving(true);
      finish({id:'exit-'+now,text:copy.exit});
    }
    onPoke();
    if (!reduceMotion && next.reaction !== 'leave') {
      step.setValue(0);
      Animated.sequence([
        Animated.timing(step, { toValue: -2, duration: 90, useNativeDriver: true, isInteraction: false }),
        Animated.timing(step, { toValue: 0, duration: 170, useNativeDriver: true, isInteraction: false }),
      ]).start();
    }
  }
  const roomLine = exitLine
    || (note === 'held' ? ['Hey. Give that back.','Come on. That one’s private.','I mean it. Hand it over.'][Math.min(noteNudges,2)]
      : note === 'read' ? 'You read it? …Give it back.'
      : clueReply || aside || shown?.text || null);
  const speechSpot = exitLine || sulking ? 'corner' : spot;

  function touchFurniture(action: Parameters<typeof living.interact>[0]) {
    surprise.yieldToInteraction();
    living.interact(action);
    setClueReply('');
    setAside('');
  }
  const furnitureLine = useRef(living.line);
  useEffect(()=>{
    if(furnitureLine.current===living.line)return;
    furnitureLine.current=living.line;
    const text=living.line.replace(/^X: /,'');
    if(open && !detail)enqueue({id:'furniture-'+Date.now(),text});
  },[living.line,open,detail,enqueue]);

  function openDetail(item: NonNullable<Detail>) {
    surprise.yieldToInteraction();
    closeTools();
    setClueReply('');
    if (item === 'desk') findClue('desk');
    if (item === 'shelf') findClue('bookshelf');
    if (item === 'window') findClue('window');
    setMemoryPage(null);
    setDetail(item);
    setDrawerPage(null);
    setKeepsakeId(null);
    clear();
    setAside('');
    onDismiss();
  }

  const closeUp = detail === 'drawer' || detail === 'shelf' ? detail : null;
  // Frame the same room artwork around its actual furniture, not a separate menu backdrop.
  const zoom = closeUp === 'shelf' ? {scale:2.6,left:-152.8,top:-35}
    : {scale:2.25,left:0,top:-97};
  const shelfColors = ['#dca964','#a7beac','#d59d8d'];
  const keepsakes = achievementDefs.filter(item => state?.claimed.includes(item.id));
  const keepsake = keepsakes.find(item => item.id === keepsakeId);
  const keepsakeLine: Record<string,string> = {
    first_steps: 'The first three count. That’s when it stopped being just a list.',
    showed_up: 'Five days. I’m keeping this even if you take tomorrow off.',
    getting_there: 'Level five looked a long way off at first, didn’t it?',
  };
  const asTime=(date:string)=>Date.parse(date+'T00:00:00Z')||0;
  const album:Keepsake[]=[
    ...(games.data?.puzzle.opened?[{id:'brass-star',kind:'discovery' as const,title:'The brass star',
      note:'Found inside X’s three-dial puzzle box.',earnedAt:0}]:[]),
    ...(games.data?.score.wins?[{id:'first-win',kind:'milestone' as const,title:'First victory',
      note:'“I let you win. Obviously.” — X',earnedAt:0}]:[]),
    ...((games.data?.airplaneBest??0)>=60?[{id:'paper-pilot',kind:'milestone' as const,title:'Paper pilot',
      note:'A good landing. X almost looked impressed.',earnedAt:0}]:[]),
    ...keepsakes.map(item=>({id:'achievement:'+item.id,kind:'milestone' as const,title:item.name,note:keepsakeLine[item.id],earnedAt:0})),
    ...jar.memory.kept.map((id,index)=>({id:'star:'+id,kind:'paper-star' as const,title:`Paper star ${index+1}`,note:'X folded it. You kept it.',earnedAt:0})),
    ...notebook.pages.flatMap(entry=>{const page=roomNotePages.find(item=>item.id===entry.id);return entry.read&&page
      ? [{id:'note:'+entry.id,kind:'letter' as const,title:page.title,note:'A note from X, kept in his drawer.',earnedAt:0}] : [];}),
    ...(roomMemory.data?.letters??[]).filter(item=>item.openedAt).map(item=>({id:'letter:'+item.id,kind:'letter' as const,
      title:'A letter to future you',note:'Opened from your own drawer. The message stays out of the album.',earnedAt:asTime(item.openedAt!)})),
    ...(hunt.progress?.complete?[{id:'hunt',kind:'discovery' as const,title:'All five clues',note:'You explored both sides of X’s room.',earnedAt:0}]:[]),
    ...(roomMemory.data?.drawing.strokes.length?[{id:'window-sketch',kind:'discovery' as const,title:'Rain on the glass',
      note:'Your sketch is still on the window.',earnedAt:roomMemory.data.drawing.updatedAt}]:[]),
  ];
  const lamp = useStudyLamp(noteKey.split('/')[0]);
  const lampAvailable = canUseStudyLamp(state);
  const decor = state?.equipped ? decorations[state.equipped as keyof typeof decorations] : undefined;

  function control(label: string, onPress: () => void, disabled = false, key?: string) {
    return <Pressable key={key} accessibilityRole="button" disabled={disabled} onPress={()=>{surprise.yieldToInteraction();onPress();}}
      style={[styles.control, disabled && styles.disabled]}><Text style={styles.controlText}>{label}</Text></Pressable>;
  }

  function shelfJar(position?:ViewStyle) {
    return <View pointerEvents="none" accessible={false} style={[styles.starJar,position]}>
      <Image source={starJarArt} style={styles.starJarImage} resizeMode="contain" accessible={false}/>
      {jar.memory.kept.slice(0,6).map((id,i)=><Image key={id} source={paperStarArt} accessible={false}
        style={[styles.jarStar,{left:`${28+i%3*15}%`,bottom:`${16+Math.floor(i/3)*11}%`,transform:[{rotate:i%2?'16deg':'-13deg'}]}]}/>)}
    </View>;
  }

  function point(label: string, location: ViewStyle, onPress: () => void, shortLabel=label) {
    return <Pressable accessibilityLabel={label} accessibilityRole="button" onPress={()=>{surprise.yieldToInteraction();onPress();}}
      style={({pressed})=>[styles.hotspot,location,pressed&&styles.hotspotPressed]}>
      {labels ? <Text style={styles.hotspotText}>{shortLabel}</Text> : <View style={styles.hotspotMarker}/>}
    </Pressable>;
  }

  const showSearch = hunt.progress && !hunt.progress.complete && !detail && !leaving && !hasNote && !momentPlaying && !sulking && !focusPresent;
  const canCross = connectedPreview && !toolsOpen && open && !hasNote && !detail && !sulking && !focusPresent && !leaving && !momentPlaying;
  function goAcross() {
    if(!canCross)return;
    surprise.stop();clear();setClueReply('');setSideEye(false);setCrossFrom(spot);
  }
  const crossRef=useRef(goAcross);crossRef.current=goAcross;
  const swipeAcross=useRef(PanResponder.create({
    onMoveShouldSetPanResponder:(_,g)=>g.dx<-32 && -g.dx>Math.abs(g.dy)*1.6,
    onPanResponderRelease:(_,g)=>{if(g.dx<-55)crossRef.current();},
  })).current;
  if(connectedPreview && crossFrom && open && !sulking && !leaving) return <View style={styles.root}>
    <ConnectedRoomPreview account={noteKey.split('/')[0]} start={crossFrom} reduceMotion={reduceMotion} living={living} onInspectClue={()=>findClue('wardrobe')} clueReply={clueReply} onBack={()=>{setClueReply('');setSpot('chair');setCrossFrom(null);}}/>
  </View>;

  if(detail==='furniture')return <View style={styles.root}>
    <RoomLivingPanel side="chair" {...living} onAction={living.interact} onClose={dismissPanel}/>
  </View>;

  return <View style={styles.root} onLayout={({nativeEvent:{layout:{width,height}}})=>setRoomSize(s=>s.width===width&&s.height===height?s:{width,height})} {...(canCross ? swipeAcross.panHandlers : {})}>
    {!closeUp && <><View style={StyleSheet.absoluteFill} pointerEvents={panelKind||toolsOpen ? 'none' : 'box-none'}
      accessibilityElementsHidden={!!panelKind||toolsOpen} importantForAccessibility={panelKind||toolsOpen ? 'no-hide-descendants' : 'auto'}
      aria-hidden={!!panelKind||toolsOpen}><Image source={sceneArt} resizeMode="stretch" style={styles.backgroundArt} accessible={false} />
    {detail!=='window' && (!living.ready || living.state.curtainsOpen) && <RoomSavedWindowMarks journal={roomMemory}/>}
    {living.ready && <RoomAtmosphereOverlay state={living.state} localDay={noteDay} side="chair"/>}
    {open && !reduceMotion && <Animated.View pointerEvents="none" style={[styles.ambience, {
      opacity: rain.interpolate({ inputRange:[0,1], outputRange:[0,0.18] }),
      transform:[{ translateY: rain.interpolate({inputRange:[0,1], outputRange:[0,7]}) }],
    }]}>
      <View style={[styles.rainMark,{left:'22%',top:'19%',height:'8%'}]} />
      <View style={[styles.rainMark,{left:'26%',top:'26%',height:'6%'}]} />
      <View style={[styles.rainMark,{left:'17%',top:'31%',height:'4%'}]} />
    </Animated.View>}
    {!inWorld && <View style={styles.top}>
      {control('‹ Home',()=>closing.current ? leaveAfterBoundary() : onHome())}
      <View style={styles.roomName}>
        <Text style={styles.kicker}>LIFEQUEST</Text>
        <Text accessibilityRole="header" style={styles.name}>X’s room</Text>
      </View>
      <View style={styles.topBalance} />
    </View>}

    {open && <>
      {lampAvailable && lamp.lit && <View pointerEvents="none" accessible={false} style={styles.lampGlow}>
        <View style={styles.lampPool} />
      </View>}
      {decor && <View pointerEvents="none" style={[styles.decor,decor.location]} accessibilityLabel={`${state?.equipped} displayed`}>
        <Image accessibilityIgnoresInvertColors source={decor.art} resizeMode={state?.equipped === 'books' ? 'contain' : 'stretch'} style={styles.propArt} />
      </View>}
      {lampAvailable && !panelKind && !leaving && !hasNote && !momentPlaying && (
        <Pressable accessibilityRole="button" accessibilityLabel={lamp.lit ? 'Turn study lamp off' : 'Turn study lamp on'}
          accessibilityState={{disabled:!lamp.ready || lamp.saving}}
          disabled={!lamp.ready || lamp.saving} onPress={() => void lamp.toggle()} style={styles.lampSwitch}>
          <Text style={styles.lampLabel}>{lamp.lit ? 'On' : 'Off'}</Text>
        </Pressable>
      )}
      {lampAvailable && !!lamp.error && <Text accessibilityLiveRegion="polite" style={styles.lampError}>{lamp.error}</Text>}
      {achievementDefs.map((item,index) => state?.claimed.includes(item.id) ?
        <View key={item.id} pointerEvents="none" style={[styles.trophy,{left: `${69 + 9 * index}%` }]}>
          <View style={[styles.trophyFace,{backgroundColor:shelfColors[index]}]} />
          <View style={styles.trophyStand} />
        </View> : null)}
      {ownsJar && shelfJar({position:'absolute',left:'75%',top:'28.6%',width:'6%',height:'5%'})}
      {ownsJar && !detail && !momentPlaying && !leaving && !hasNote && <Pressable
        accessibilityRole="button" accessibilityLabel="Paper star jar on the shelf" onPress={()=>openDetail('shelf')}
        style={styles.jarTap}/>}
      {!inWorld && !leaving && !hasNote && !momentPlaying && point('Drawer',{left:'8%',top:'59%',width:'21%',height:'9%'},()=>openDetail('drawer'))}
      {!inWorld && !leaving && !hasNote && !momentPlaying && point('Desk',{left:'5%',top:'53%',width:'23%',height:'6%'},()=>openDetail('desk'))}
      {!detail && !leaving && !hasNote && !momentPlaying && !focusPresent && !sulking && <>
        {living.ready && <RoomFurnitureProps side="chair" living={living} onAction={touchFurniture}/>}
        <DeskPuzzleProp onPress={()=>openDetail('puzzle')}/>
        <TeaTableProp onPress={()=>openDetail('tea')}/>
        {point('Play hands with X',{left:'59%',top:'54%',width:'13%',height:'8%'},()=>openDetail('rps'),'Hands')}
        {(!living.ready||living.state.curtainsOpen) && point('Catch stars by the window',{left:'38%',top:'21%',width:'15%',height:'8%'},()=>openDetail('stars'),'Stars')}
      </>}
      {planeAvailable && !detail && !leaving && !hasNote && !momentPlaying && !focusPresent && !sulking &&
        <FoldedPaperPlane onPress={()=>openDetail('airplane')}/>}
      {!inWorld && !leaving && !hasNote && !momentPlaying && point('Keepsakes',{left:'87%',top:'25%',width:'11%',height:'12%'},()=>openDetail('shelf'))}
      {!detail && !leaving && !hasNote && !momentPlaying && !focusPresent && !sulking && point(living.ready&&!living.state.curtainsOpen?'Open the curtains at the window':showSearch && !hunt.has('window')?'Check the window':'Window',{left:'11%',top:'22%',width:'27%',height:'9%'},()=>living.ready&&!living.state.curtainsOpen ? touchFurniture('curtains') : openDetail('window'),living.ready&&!living.state.curtainsOpen?'Open curtain':showSearch && !hunt.has('window')?'Check glass':'Window')}
      {showSearch && !hunt.has('bed') && point('Check the mat',{left:'42%',top:'81%',width:'26%',height:'8%'},()=>findClue('bed'))}
      {deskBookmark && <View pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel="X’s bookmark on the desk" style={styles.deskBookmark}>
        <View style={styles.bookmarkRibbon} />
      </View>}
      {detail==='tea'||playingPlane ? null : momentPlaying ? (activeMoment === 'window' ? <RoomWindowMoment trust={trust ?? 20} onEnd={surprise.stop} />
        : activeMoment === 'star' ? <RoomStarMoment mode={starMode} isReplay={starOrigin.kind==='replay'} onEnd={endJarFold}
          onShop={()=>{surprise.stop();onShop(true);}}
          onTeaserShown={()=>{void jar.markTeaser(starOrigin).catch(()=>{});}}
          onKeep={async()=>{
            const memory=await jar.keep(ownsJar,starOrigin);
            if(starOrigin.kind==='replay'||!memory.kept.includes(starOrigin.id)) throw new Error('Star not saved');
          }} />
        : activeMoment === 'nap' ? <RoomNapMoment reduceMotion={reduceMotion} roomSize={roomSize} onEnd={()=>{setSpot('rug');surprise.stop();}} />
        : <RoomMicMoment reduceMotion={reduceMotion} onEnd={surprise.stop}/>) : (!!exitLine || sulking) ? <View accessible accessibilityRole="image"
        accessibilityLabel="X is sitting in the corner facing the wall" style={[styles.sulkX,cornerActorBox(roomSize)]}>
        <Image source={xSulk} style={styles.xSprite} resizeMode="stretch" accessible={false} />
      </View> : focusPresent ? <View accessible accessibilityRole="image"
        accessibilityLabel={deskReading?'X is reading alongside you':'X is keeping your place in his book'} style={[styles.chairX,chairActorBox(roomSize)]}>
        <Image source={xChair} resizeMode="stretch" style={styles.xSprite} accessible={false}/>
      </View> : <Pressable accessibilityLabel="Tap X in the room" accessibilityRole="button" onPress={tapX}
        accessibilityHint={spot === 'chair' ? (note === 'read' || warning ? 'X is looking away with his arms folded' : 'X is reading in the armchair') : 'X is standing on the rug'}
        testID={note === 'read' ? 'x-chair-offended' : spot === 'chair' ? 'x-chair' : 'x-rug'}
        style={({pressed})=>[spot === 'chair' ? [styles.chairX,chairActorBox(roomSize)] : [styles.x,standingActorBox(roomSize,rugFoot,1,warning)],pressed&&styles.hotspotPressed]}>
        <Animated.View pointerEvents="none" style={[styles.xSprite,{transform:[{translateY:step}]}]}>
          <Image source={spot === 'chair' ? (note === 'read' || warning ? xChairAngry : xChair) : warning ? xWarning : xIdle} style={styles.xSprite} resizeMode="stretch" accessible={false} />
          {spot === 'chair' && sideEye && !reduceMotion && !warning && !hasNote && <ChairSideEye />}
        </Animated.View>
      </Pressable>}
      {!detail && !sulking && !leaving && !momentPlaying && !focusPresent && spot === 'chair' && note === 'available' && <Pressable
        accessibilityRole="button" accessibilityLabel="Pick up the folded note" onPress={() => handleNote('take')}
        style={({pressed}) => [styles.noteHotspot, pressed && styles.hotspotPressed]}>
        <View style={styles.notePaperIcon}><View style={styles.noteCrease}/></View>
        <Text style={styles.noteTag}>Folded note</Text>
      </Pressable>}
      {!detail && focusPresent && !momentPlaying && <Pressable accessibilityRole="button"
        accessibilityLabel={focus.seconds===0?'Study finished. Open desk timer':'Open desk timer'}
        onPress={()=>openDetail('desk')} style={styles.timerBadge}>
        <Text style={styles.timerText}>{focus.seconds===0?'Time’s up':(focus.state.kind==='paused'?'Paused · ':'')+deskClockText(focus.seconds)}</Text>
      </Pressable>}
      {!detail && !momentPlaying && !deskReading && roomLine && <View pointerEvents="none" style={[styles.speechAnchor,
        speechSpot === 'chair' ? styles.chairSpeech : speechSpot === 'corner' ? styles.cornerSpeech : styles.rugSpeech]}>
        <View style={[styles.speech, leaving && styles.speechBoundary]}>
          <Text accessibilityLiveRegion="polite" style={styles.speechText}>{roomLine}</Text>
          <View style={[styles.speechTail, speechSpot === 'chair' ? styles.tailRight : styles.tailBottom,
            leaving && styles.speechBoundary]} />
        </View>
      </View>}
      {hasNote && !leaving && <View style={[styles.noteCard, note === 'held' && styles.heldNoteCard]}>
        {note === 'read'
          ? <><Text style={styles.noteHeading}>For you</Text><Text style={styles.noteText}>“{currentPage?.text}” — X</Text></>
          : <FoldedRoomNote recipient={noteRecipient} />}
        <View style={[styles.noteActions, note === 'held' && styles.heldNoteActions]}>
          {note === 'held' && <Pressable accessibilityRole="button" onPress={() => handleNote('read')} style={styles.noteAction}>
            <Text style={styles.noteActionText}>Read note</Text>
          </Pressable>}
          <Pressable accessibilityRole="button" onPress={() => handleNote('return')} style={styles.noteAction}>
            <Text style={styles.noteActionText}>{note === 'held' ? 'Return unread' : 'Give it back'}</Text>
          </Pressable>
        </View>
      </View>}
    </>}
    </View>

    <View style={styles.bottom}>
      {!!error && <View style={styles.dialog}>
        <Text style={styles.subtitle}>Couldn’t load the room.</Text>{control('Try again',onRefresh,busy)}
      </View>}
      {!error&&!open && <View style={styles.dialog}>
        <Text style={styles.subtitle}>{state ? 'The door is still shut' : 'Knocking…'}</Text>
        <Text style={styles.dialogue}>{state ? 'X opens the room two days after you join. You can still talk to X.' : 'Checking whether X is home.'}</Text>
        {control('Chat with X',onChat)}
      </View>}
      {open && sulking && !detail && !error && <Text accessibilityLiveRegion="polite" style={styles.quiet}>X wants a moment.</Text>}
      {open && !detail && !error && !leaving && !hasNote && !momentPlaying && !toolsOpen && <View style={styles.footer}>
        {connectedPreview && <Pressable accessibilityRole="button" accessibilityLabel="Other side of room"
          accessibilityState={{disabled:!canCross}} disabled={!canCross} testID="room-cross-opener" onPress={goAcross}
          style={[styles.crossButton,!canCross&&styles.crossDisabled]}>
          <Text style={styles.crossLabel}>Cupboard ›</Text>
        </Pressable>}
        {control('Chat with X',onChat)}
        <Pressable accessibilityRole="button" accessibilityLabel="More room actions" accessibilityState={{expanded:false}}
          testID="room-actions-toggle" style={[styles.control,styles.more]} onPress={()=>{surprise.yieldToInteraction();setToolsOpen(true);}}>
          <Text style={styles.controlText}>⋯</Text>
        </Pressable>
      </View>}
      {open && !!panelKind && !inWorld && <View ref={panelRef} style={styles.dialog}
        accessibilityViewIsModal onAccessibilityEscape={dismissPanel}
        aria-modal={Platform.OS === 'web' ? true : undefined}
        role={Platform.OS === 'web' ? 'dialog' : undefined} tabIndex={Platform.OS === 'web' ? -1 : undefined}
        accessibilityLabel={panelTitle}>
        <View style={styles.dialogHeader}>
          <Text style={styles.subtitle}>{panelTitle}</Text>
          {control('Close',dismissPanel)}
        </View>
        {detail==='play' && <View style={styles.deskContent}>
          <Text style={styles.dialogue}>“Got a minute? Pick something.”</Text>
          <View style={styles.gameLinks}>
            {control('Puzzle box',()=>openDetail('puzzle'))}
            {control('Tea with X',()=>openDetail('tea'))}
            {(!living.ready||living.state.curtainsOpen) && control('Catch falling stars',()=>openDetail('stars'))}
            {control('Rock, paper, scissors',()=>openDetail('rps'))}
            {planeAvailable ? control('Paper airplane',()=>openDetail('airplane'))
              : <Text style={styles.dialogue}>Paper airplane opens at level 2.</Text>}
          </View>
          {control('Back to desk',()=>openDetail('desk'))}
        </View>}
        {detail==='desk' && <ScrollView style={{maxHeight:Math.min(panelContentHeight,310)}} showsVerticalScrollIndicator={false} contentContainerStyle={styles.deskContent}>
          <DeskStudy focus={focus} onReturnToRoom={()=>setDetail(null)} />
          {connectedPreview && hunt.ready && !focusPresent && !sulking && <View style={styles.huntCard}>
            {!hunt.progress ? <>
              <Text style={styles.dialogue}>“I hid five little clues around the room. Want to look?”</Text>
              {control('Start clue hunt',()=>{hunt.begin();findClue('desk');})}
            </> : <>
              <Text accessibilityRole="header" style={styles.subtitle}>
                {hunt.progress.complete ? 'All five clues found' : `Clue hunt · ${hunt.progress.found}/${hunt.progress.total}`}
              </Text>
              {!hunt.progress.complete && ROOM_HUNT_CLUES.filter(clue=>!hunt.state?.found.includes(clue.id)).map(clue=>
                <Text key={clue.id} style={styles.dialogue}>{clue.hint}</Text>)}
            </>}
            {!!clueReply && <Text accessibilityLiveRegion="polite" style={styles.dialogue}>{clueReply}</Text>}
          </View>}
          {!!hunt.error && <Text accessibilityLiveRegion="polite" style={styles.dialogue}>{hunt.error}</Text>}
          {!focusPresent && !sulking && control('Play with X',()=>openDetail('play'))}
          {previewControl && !focusPresent && !sulking && control(jarSupported && !ownsJar ? 'Preview the jar story' : 'Replay paper star',()=>{
            setDetail(null); setAside(''); clear(); setSideEye(false); surprise.start('star');
          })}
          {previewControl && !focusPresent && !sulking && control('Replay mat nap',()=>{
            setDetail(null); setAside(''); clear(); setSideEye(false); surprise.start('nap');
          })}
          {previewControl && !focusPresent && !sulking && control('Replay window moment',()=>{
            setDetail(null); setAside(''); clear(); surprise.start('window');
          })}
        </ScrollView>}
        {detail==='decor' && <ScrollView style={styles.collection} contentContainerStyle={styles.collectionContent}>
          {!state!.owned.length && <Text style={styles.dialogue}>Nothing in your collection yet. You can browse the shop when you’re ready.</Text>}
          {shopItems.filter(item=>state!.owned.includes(item.id)).map(item=>
            control(state!.equipped===item.id?`${item.name} equipped`:`Equip ${item.name}`,()=>onEquip(item.id),busy||state!.equipped===item.id,item.id))}
          {!!state!.equipped&&control('Put decoration away',()=>onEquip(),busy)}
        </ScrollView>}
      </View>}
    </View></>}
    {open && toolsOpen && !detail && <RoomToolsMenu onClose={closeTools} maxHeight={Math.min(354,Math.max(180,roomSize.height-28))} tools={[
      {label:labels?'Hide labels':'Show labels',run:()=>{setLabels(v=>!v);closeTools();}},
      {label:'Shop',run:()=>{closeTools();onShop();}},
      {label:'Decorate',id:'room-decor-opener',run:()=>openDetail('decor')},
      {label:'Desk',run:()=>openDetail('desk')},
      {label:'Letters',run:()=>{openDetail('drawer');setMemoryPage('letters');}},
      {label:'Keepsakes',run:()=>openDetail('shelf')},
      ...(!sulking&&!focusPresent ? [
        {label:'Play with X',run:()=>openDetail('play')},
        ...(living.ready?[{label:'Furniture',run:()=>openDetail('furniture')}]:[]),
        ...(previewControl?[{label:'Replay mic moment',run:()=>{closeTools();replayMic();}}]:[]),
      ]:[]),
    ]}/>}
    {open && detail==='window' && <RoomRainGlass journal={roomMemory} roomSize={roomSize} clue={clueReply}
      reduceMotion={reduceMotion} panelRef={panelRef} onClose={dismissPanel}/>}
    {open && game==='puzzle' && <RoomPuzzleBox store={games} reduceMotion={reduceMotion} panelRef={panelRef} onClose={dismissPanel}/>}
    {open && detail==='tea' && <RoomTea key={noteKey.split('/')[0]} ownerKey={noteKey.split('/')[0]} reduceMotion={reduceMotion} panelRef={panelRef} onClose={dismissPanel} roomSize={roomSize} pose={spot} onSeated={()=>setSpot('chair')}/>}
    {open && game==='rps' && <RoomHandGame store={games} reduceMotion={reduceMotion} panelRef={panelRef}
      onClose={dismissPanel} onWatching={setSideEye} roomSize={roomSize} pose={spot} warning={warning}/>}
    {open && detail==='stars' && <RoomWindowStars ownerKey={noteKey.split('/')[0]} reduceMotion={reduceMotion}
      panelRef={panelRef} onClose={dismissPanel}/>}
    {open && playingPlane && <RoomAirplane store={games} reduceMotion={reduceMotion} panelRef={panelRef} onClose={dismissPanel} onWatching={setSideEye} roomSize={roomSize} pose={spot}/>}
    {closeUp && <View key={closeUp+':'+(memoryPage??'objects')} style={styles.zoomStage}>
      <View pointerEvents="none" style={styles.zoomArtCrop}><Image source={sceneArt} accessible={false} resizeMode="stretch" style={{
        position:'absolute',left:`${zoom.left}%`,top:`${zoom.top}%`,width:`${100*zoom.scale}%`,height:`${100*zoom.scale}%`,
      }}/></View>
      {closeUp==='shelf' && achievementDefs.map((item,index)=>state?.claimed.includes(item.id) ?
        <View key={item.id} pointerEvents="none" style={[styles.trophy,{
          left:`${zoom.left + (69 + 9 * index)*zoom.scale}%`,top:`${zoom.top + 22.4*zoom.scale}%`,
          width:`${4.5*zoom.scale}%`,height:`${3.6*zoom.scale}%`,
        }]}>
          <View style={[styles.trophyFace,{backgroundColor:shelfColors[index]}]}/><View style={styles.trophyStand}/>
        </View> : null)}
      {closeUp==='shelf' && ownsJar && shelfJar({position:'absolute',left:'42%',top:'39%',width:'15.6%',height:'13%'})}
      {closeUp==='drawer' && notebook.pages.length > 0 && <View pointerEvents="none" style={styles.zoomPaperPile}>
        <View style={[styles.zoomPaper,{transform:[{rotate:'-14deg'}]}]} />
        <View style={[styles.zoomPaper,{transform:[{rotate:'6deg'}]}]} />
        <View style={styles.zoomDrawerLip}><View style={styles.zoomDrawerHandle}/></View>
      </View>}
      <View style={styles.zoomHeader}>
        {control(memoryPage ? 'Back to furniture' : 'Back to room',()=>{if(memoryPage){setMemoryPage(null);}else{setDetail(null);setDrawerPage(null);}})}
        <View style={styles.roomName}><Text style={styles.kicker}>X’S ROOM</Text>
          <Text accessibilityRole="header" style={styles.name}>{memoryPage==='letters'?'Letters':memoryPage==='album'?'The album':closeUp==='drawer' ? 'The drawer' : 'Keepsake shelf'}</Text>
        </View>
      </View>
      <ScrollView style={[styles.zoomDetails,!!memoryPage && styles.memoryDetails]} contentContainerStyle={styles.zoomContent} keyboardShouldPersistTaps="handled">
        {memoryPage==='letters' ? <FutureLettersPanel journal={roomMemory} today={noteDay}/>
          : memoryPage==='album' ? <KeepsakeAlbumPanel items={album}/>
          : <>
        {closeUp==='drawer' && control('Letters to future me',()=>setMemoryPage('letters'))}
        {closeUp==='shelf' && control('Open keepsake album',()=>setMemoryPage('album'))}
        {closeUp === 'shelf' && !!clueReply && <Text accessibilityLiveRegion="polite" style={styles.objectText}>{clueReply}</Text>}
        {closeUp==='shelf' ? (
          keepsake ? <View style={styles.objectCard}>
            <Text style={styles.objectTitle}>{keepsake.name}</Text>
            <Text style={styles.objectPaperText}>“{keepsakeLine[keepsake.id]}” — X</Text>
            {control('Back to shelf',()=>setKeepsakeId(null))}
          </View> : <>
            {ownsJar && <View style={styles.objectCard}>
              {shelfJar()}
              <Text style={styles.objectTitle}>Paper star jar</Text>
              <Text style={styles.objectPaperText}>{!jar.ready ? 'Opening your jar…' : jar.memory.kept.length===0
                ? 'Empty for now. Fold one with X and keep it here.'
                : jar.memory.kept.length===1 ? '1 star kept' : `${jar.memory.kept.length} stars kept`}</Text>
              {invitation && !focusPresent && !sulking && control('Fold a paper star with X',startJarFold)}
              {jar.ready && !invitation && <Text style={styles.objectPaperText}>You already folded one together today.</Text>}
            </View>}
            {keepsakes.map(item => <Pressable key={item.id} accessibilityRole="button"
              onPress={()=>setKeepsakeId(item.id)} style={styles.objectCard}>
              <Text style={styles.objectTitle}>{item.name}</Text>
              <Text style={styles.objectPaperText}>Look closer</Text>
            </Pressable>)}
            {!ownsJar && !keepsakes.length && <Text style={styles.objectText}>{album.length ? 'Your discoveries are in the album.' : 'Nothing collected yet. Explore the room to find keepsakes.'}</Text>}
          </>
        ) : !notebook.pages.length ? <Text style={styles.objectText}>Empty for now. Notes X puts away will stay here.</Text>
          : drawerEntry ? <View style={styles.objectCard}>
            <Text style={styles.objectTitle}>{drawerEntry.title}</Text>
            {notebook.pages.find(page => page.id === drawerEntry.id)?.read
              ? <Text style={styles.objectPaperText}>“{drawerEntry.text}” — X</Text>
              : <>
                <FoldedRoomNote recipient={noteRecipient} />
                <Text style={styles.objectPaperText}>X kept this one folded. Open it, or put it back as it is.</Text>
                {control('Open folded note',()=>archiveNote(drawerEntry.id,true))}
              </>}
            {control('Back to drawer',()=>setDrawerPage(null))}
          </View> : notebook.pages.map(saved => {
            const page = roomNotePages.find(item => item.id === saved.id);
            return page ? <Pressable key={saved.id} accessibilityRole="button" onPress={()=>setDrawerPage(saved.id)}
              style={styles.objectCard}>
              <Text style={styles.objectTitle}>{page.title}</Text>
              <Text style={styles.objectPaperText}>{saved.read ? 'Read again' : 'Still folded'}</Text>
            </Pressable> : null;
          })}
        </>}
      </ScrollView>
    </View>}
  </View>;
}

const styles=StyleSheet.create({
  root:{flex:1,minHeight:0,position:'relative',backgroundColor:worldPalette.dusk,overflow:'hidden'},
  backgroundArt:{position:'absolute',top:0,left:0,width:'100%',height:'100%'},
  top:{position:'absolute',zIndex:3,top:0,left:0,right:0,padding:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  jarTap:{position:'absolute',left:'71%',top:'26%',width:'15%',height:'10%',minHeight:44,minWidth:44,zIndex:4},
  topBalance:{width:72},
  hotspotMarker:{width:9,height:9,borderRadius:5,backgroundColor:'#d8be83de',borderWidth:1,borderColor:'#534436'},
  crossButton:{backgroundColor:'#e9c47c',borderWidth:1,borderColor:'#ffe6a7',borderRadius:12,paddingHorizontal:12,
    minHeight:44,justifyContent:'center'},
  crossDisabled:{backgroundColor:'#dfd2b5',borderColor:'#dfd2b5'},
  crossLabel:{color:'#252714',fontSize:13,fontWeight:'800'},
  roomName:{alignItems:'center',backgroundColor:'rgba(13,24,31,0.84)',borderRadius:12,paddingHorizontal:16,paddingVertical:8},
  kicker:{color:'#d5c490',fontSize:9,fontWeight:'700',letterSpacing:2},
  name:{color:worldPalette.cream,fontSize:20,fontWeight:'700'},
  control:{paddingHorizontal:11,paddingVertical:5,minHeight:44,justifyContent:'center',alignSelf:'flex-start',
    backgroundColor:worldPalette.panel,borderColor:'#61737a',borderWidth:1,borderRadius:12},
  more:{minWidth:44,alignItems:'center'},
  controlText:{color:worldPalette.cream,fontSize:13,fontWeight:'700'},
  disabled:{opacity:0.65},
  hotspot:{position:'absolute',zIndex:2,alignItems:'center',justifyContent:'flex-end',minHeight:44,minWidth:44},
  hotspotPressed:{opacity:0.78,transform:[{scale:0.96}]},
  hotspotText:{color:worldPalette.cream,backgroundColor:'#202e37',paddingHorizontal:6,paddingVertical:2,fontSize:12,fontWeight:'700'},
  trophy:{position:'absolute',top:'22.4%',width:'4.5%',height:'3.6%',alignItems:'center',justifyContent:'flex-end'},
  trophyFace:{width:'75%',height:'60%',borderLeftWidth:2,borderTopWidth:2,borderColor:'#efdcaa'},
  trophyStand:{width:'95%',height:'16%',backgroundColor:'#af8063'},
  // The sprite shadow is in every frame at the same pixel coordinate. Anchor that
  // baseline to the rug, not to a percentage of the chair's height.
  x:{position:'absolute',zIndex:2,
    alignItems:'center',justifyContent:'center'},
  chairX:{position:'absolute',zIndex:2,alignItems:'center',justifyContent:'center'},
  noteHotspot:{position:'absolute',zIndex:4,top:'59%',right:'7%',minWidth:44,minHeight:44,
    justifyContent:'center',alignItems:'center',gap:3},
  notePaperIcon:{width:17,height:13,backgroundColor:'#f1d48f',borderColor:'#543d30',borderWidth:2,transform:[{rotate:'-9deg'}]},
  noteCrease:{position:'absolute',top:3,left:1,right:1,height:1,backgroundColor:'#9d7950'},
  noteTag:{backgroundColor:'#292325',color:'#f7d89c',paddingHorizontal:5,paddingVertical:2,fontSize:12,fontWeight:'700'},
  noteCard:{position:'absolute',zIndex:4,left:'5%',top:'57%',width:'67%',maxWidth:280,
    padding:10,gap:6,backgroundColor:'#f4e4c4',borderWidth:2,borderColor:'#6b4b37',borderRadius:6},
  heldNoteCard:{backgroundColor:'transparent',borderWidth:0,padding:0,left:'8%',top:'auto',bottom:'9%',width:'84%',maxWidth:300},
  heldNoteActions:{alignSelf:'center',justifyContent:'center',backgroundColor:'#ebd8b5',borderColor:'#6b4b37',
    borderWidth:2,borderRadius:8,paddingHorizontal:6},
  noteHeading:{color:'#3d2a23',fontWeight:'800',fontSize:15},
  noteText:{color:'#3d2a23',fontSize:14,lineHeight:19},
  noteActions:{flexDirection:'row',flexWrap:'wrap',gap:3},
  noteAction:{minHeight:44,paddingHorizontal:6,justifyContent:'center'},
  noteActionText:{color:'#5d3729',fontWeight:'800',textDecorationLine:'underline'},
  speechAnchor:{position:'absolute',zIndex:3,alignItems:'flex-end',width:'52%',maxWidth:230},
  chairSpeech:{right:'26%',top:'45%'},
  rugSpeech:{left:'14%',bottom:'53%',alignItems:'center'},
  cornerSpeech:{left:'14%',bottom:'58%'},
  speech:{paddingHorizontal:10,paddingVertical:7,backgroundColor:'#f3e2c4',
    borderColor:'#382d28',borderWidth:2,borderRadius:9,maxWidth:'100%'},
  speechBoundary:{backgroundColor:'#ecd4ac'},
  speechTail:{position:'absolute',width:9,height:9,backgroundColor:'#f3e2c4',borderColor:'#382d28',
    borderBottomWidth:2,borderRightWidth:2,transform:[{rotate:'45deg'}]},
  tailBottom:{bottom:-6,right:17},
  tailRight:{right:-6,top:13,borderBottomWidth:0,borderTopWidth:2},
  speechText:{color:'#2a211e',fontSize:14,lineHeight:19,fontWeight:'600'},
  // The corner sprite has transparent margins. Match its visible head width
  // to the chair frame, then align the bottom of his boots to the floorboard.
  sulkX:{position:'absolute',zIndex:2},
  deskBookmark:{position:'absolute',zIndex:2,left:'21%',top:'53%',width:15,height:15,
    backgroundColor:'#d2a974',borderWidth:1,borderColor:'#624631',transform:[{rotate:'-14deg'}]},
  bookmarkRibbon:{position:'absolute',top:0,bottom:-4,width:4,left:5,backgroundColor:'#9e4a40'},
  timerBadge:{position:'absolute',zIndex:3,top:64,alignSelf:'center',paddingHorizontal:10,minHeight:44,
    justifyContent:'center',backgroundColor:'#28211de8',borderColor:'#927b5a',borderWidth:1,borderRadius:8},
  timerText:{color:'#f0e0ba',fontWeight:'800',fontVariant:['tabular-nums'],fontSize:14},
  ambience:{position:'absolute',top:0,right:0,bottom:0,left:0},
  rainMark:{position:'absolute',width:2,backgroundColor:'#b5d7e9'},
  quiet:{color:worldPalette.cream,backgroundColor:'rgba(31,27,21,0.92)',alignSelf:'center',paddingHorizontal:10,paddingVertical:5,borderRadius:4,fontSize:12},
  xSprite:{width:'100%',height:'100%'},
  decor:{position:'absolute',zIndex:1,width:'15%',height:'10%'},
  propArt:{width:'100%',height:'100%'},
  lampSwitch:{position:'absolute',zIndex:3,left:'18%',bottom:'48%',width:'16%',height:'6%',minWidth:44,minHeight:44,alignItems:'flex-end',justifyContent:'flex-end'},
  lampLabel:{backgroundColor:'#211a16',color:'#ffe4a3',borderRadius:5,fontSize:11,fontWeight:'800',paddingHorizontal:4,paddingVertical:2},
  lampGlow:{position:'absolute',zIndex:1,left:'13.5%',top:'46.5%',width:'24%',height:'11%',borderRadius:100,backgroundColor:'rgba(255, 190, 92, 0.12)'},
  lampPool:{position:'absolute',left:'9%',right:'9%',bottom:'12%',height:'30%',borderRadius:100,backgroundColor:'rgba(255, 208, 123, 0.24)'},
  lampError:{position:'absolute',left:'7%',top:'40%',zIndex:4,color:'#ffe4a3',backgroundColor:'#211a16',padding:6,fontSize:12},
  bottom:{position:'absolute',zIndex:4,bottom:0,left:0,right:0,padding:10,gap:7},
  footer:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6},
  dialog:{backgroundColor:'#141f2bf7',borderWidth:1,borderColor:'#69767f',borderRadius:16,padding:12,gap:8},
  dialogHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  subtitle:{color:worldPalette.cream,fontSize:18,fontWeight:'700'},
  dialogue:{color:'#f1e9d6',fontSize:15,lineHeight:22},
  collection:{maxHeight:145},
  deskContent:{gap:8},
  huntCard:{gap:6,padding:8,backgroundColor:'#22343d',borderRadius:8},
  gameLinks:{flexDirection:'row',flexWrap:'wrap',gap:6},
  zoomStage:{position:'absolute',top:0,right:0,bottom:0,left:0,overflow:'hidden',backgroundColor:worldPalette.dusk},
  zoomArtCrop:{position:'absolute',left:0,right:0,top:0,bottom:0,overflow:'hidden'},
  zoomHeader:{position:'absolute',zIndex:2,top:0,left:0,right:0,minHeight:56,padding:10,
    flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},
  zoomPaperPile:{position:'absolute',left:'35%',top:'41%',width:'33%',height:'10%',transform:[{rotate:'-5deg'}],
    backgroundColor:'#563627',borderWidth:3,borderColor:'#35241d',borderTopColor:'#a1704a',borderRightColor:'#69432e'},
  zoomDrawerLip:{position:'absolute',left:0,right:0,bottom:0,height:'35%',alignItems:'center',justifyContent:'center',
    backgroundColor:'#815438',borderTopWidth:2,borderColor:'#b47d53'},
  zoomDrawerHandle:{width:'27%',height:'36%',backgroundColor:'#432e25',borderTopColor:'#bd915f',borderTopWidth:1},
  zoomPaper:{position:'absolute',left:'5%',top:'10%',width:'72%',height:'54%',
    backgroundColor:'#e5c994',borderColor:'#795344',borderWidth:3,borderRadius:4},
  zoomDetails:{position:'absolute',bottom:0,left:0,right:0,maxHeight:'45%',backgroundColor:'#211b19ed',
    borderTopWidth:1,borderColor:'#91775a'},
  zoomContent:{padding:12,gap:8},
  memoryDetails:{maxHeight:'72%'},
  objectCard:{padding:9,gap:5,minHeight:44,borderColor:'#8b7054',borderWidth:1,borderRadius:8,backgroundColor:'#e8d5af'},
  starJar:{width:65,height:72,alignSelf:'center'},
  starJarImage:{width:'100%',height:'100%'},
  jarStar:{position:'absolute',width:'18%',height:'17%'},
  objectTitle:{color:'#36291f',fontWeight:'800',fontSize:15},
  objectText:{color:'#f8ecd5',fontSize:14,lineHeight:20},
  objectPaperText:{color:'#3d2a23',fontSize:14,lineHeight:20},
  collectionContent:{flexDirection:'row',flexWrap:'wrap',gap:5},
});
