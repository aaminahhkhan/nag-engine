import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Animated, BackHandler, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import AsyncStorage from '../lib/accountStorage';
import { advanceRoomNote, achievementDefs, describeDailyGift, emptyRoomNotebook, nextRoomNote, decodeRoomNotebook, roomNotePages, storeRoomNote, pokeDuringRoomVisit, recentRoomExits, roomDialogueForVisit, roomFirstPoke, roomQuietActivity, roomFurnitureShouldSpeak, roomLineReadingMs, roomSulkRemaining, shopItems, invitedPaperStar, paperStarScene, paperStarJarItem, type equippedPlayerCompanion, type PaperStarOrigin, type Keepsake, type RoomLivingAction, type RoomVisit, type RoomExitMemory, type RoomNoteAction, type RoomNoteId, type RoomNotebook, type RoomNoteStage, type RewardsState } from '@foundation/core';
import RoomStudyCompanion from './RoomStudyCompanion';
import RoomWindowMoment from './RoomWindowMoment';
import RoomIdleWalk from './RoomIdleWalk';
import RoomStarMoment from './RoomStarMoment';
import RoomNapMoment from './RoomNapMoment';
import ConnectedRoomPreview from './ConnectedRoomPreview';
import {RoomDuelGesture,type DuelPresentation} from './RoomHandDuel';
import { observeRoomForeground, readRoomForeground } from './roomForeground';
import {RoomTea,TeaTableProp} from './RoomTea';
import RoomActivities, { recordRoomAirplaneLanding, readRoomActivityKeepsakes } from './RoomActivities';
import RoomHideAndSeek from './RoomHideAndSeek';
import RoomShelfKeepsakes, {RoomKeepsakeArt} from './RoomShelfKeepsakes';
import InRoomPaperAirplane from './InRoomPaperAirplane';
import FutureLettersPanel from './FutureLettersPanel';
import RoomLivingPanel from './RoomLivingPanel';
import RoomAtmosphereOverlay, {PlantWatering,roomDuskOpacity} from './RoomAtmosphereOverlay';
import { useRoomDaylight } from '../lib/useRoomDaylight';
import OutfittedX from './XOutfitLayer';
import { useRoomLiving } from '../lib/useRoomLiving';
import { crossingArtWidth } from './roomCrossing';
import {RoomShopDecoration,PaperStarJarArt,roomShopDecor,type RoomShopItem} from './RoomShopPreview';
import { roomPoseLayout } from './roomPoseLayout';
import DeskStudy, { deskClockText } from './DeskStudy';
import { useDeskFocus } from '../lib/useDeskFocus';
import RoomMicMoment from './RoomMicMoment';
import { useRoomSurprise } from '../lib/useRoomSurprise';
import { usePaperStarJar } from '../lib/usePaperStarJar';
import { usePanelKeyboard } from '../lib/usePanelKeyboard';
import { useRoomActionsKeyboard } from '../lib/useRoomActionsKeyboard';
import { useRoomSpeech } from '../lib/useRoomSpeech';
import ChairSideEye from './ChairSideEye';
import ChairReadingBeat from './ChairReadingBeat';
import {useRoomQuietHabit} from './useRoomQuietHabit';
import FoldedRoomNote from './FoldedRoomNote';
import RoomDrawerScene, {drawerOverviewBounds} from './RoomDrawerScene';
import RoomPhotoAlbum from './RoomPhotoAlbum';
import RoomRecycleBin, {RoomRecycleBinArt, RoomRecycleBinTarget} from './RoomRecycleBin';
import GiftPhotoFragments from './GiftPhotoFragments';
import GiftNoteArchive from './GiftNoteArchive';
import {useRoomPhotos} from '../lib/useRoomPhotos';
import { worldPalette } from '../theme/worldPalette';

type Detail = 'desk' | 'shelf' | 'decor' | 'drawer' | 'recycle-bin' | null;
type RestingSpot = 'chair' | 'rug';

type Props = {
  state: RewardsState | null;
  companion?: ReturnType<typeof equippedPlayerCompanion>;
  error: string;
  busy: boolean;
  onHome: () => void;
  onShop: (highlightJar?: boolean) => void;
  onDiscoverGift?: () => void;
  onChat: () => void;
  onPoke: () => void;
  sulkEndsAt: number;
  onExit: () => void;
  onQuiet: () => void;
  noteKey: string;
  noteRecipient: string;
  exitMemory: RoomExitMemory | null;
  trust: number | null;
  intensity?: number;
  onDismiss: () => void;
  onRefresh: () => void;
  onEquip: (id?: string) => void;
};

const sceneArt = require('../../assets/x-room-attic.webp');
const trophyAnchors = [75, 82, 89];
const trophyColors = ['#dca964','#a7beac','#d59d8d'];
const roomPanorama = require('../../assets/room-props/x-room-crossing-panorama.webp');
const xIdle = require('../../assets/room-props/x-attic-idle.png');
const xWarning = require('../../assets/room-props/x-attic-warning.png');
const xChairAngry = require('../../assets/room-props/x-attic-chair-angry.png');
const xChair = require('../../assets/room-props/x-attic-chair.png');
const xSulk = require('../../assets/room-props/x-attic-sulk.png');

function useRoomForeground() {
  const [visibility, setVisibility] = useState(() => ({ foreground: readRoomForeground() }));
  const latestVisibility = useRef(visibility);
  useEffect(() => {
    const sync = (foreground: boolean) => {
      if (latestVisibility.current.foreground === foreground) return;
      const next = { foreground };
      // Invalidate scheduled work immediately, before React commits. A
      // hide/show pair may be batched into one render with the same boolean.
      latestVisibility.current = next;
      setVisibility(next);
    };
    return observeRoomForeground(sync);
  }, []);
  return { visibility, latestVisibility };
}

export default function XRoomScene({ state, companion, error, busy, onHome, onShop, onDiscoverGift, onChat, onRefresh, onEquip, onPoke, onDismiss, sulkEndsAt, onExit, onQuiet, noteKey, noteRecipient, exitMemory, trust, intensity }: Props) {
  const [detail, setDetail] = useState<Detail>(null);
  const [drawerReturnFocus,setDrawerReturnFocus]=useState<'back'|'envelope'>('back');
  const panelKind = detail === 'desk' || detail === 'decor' ? detail : null;
  const [deskReplaysOpen,setDeskReplaysOpen]=useState(false);
  const dismissPanel = useCallback(() => setDetail(null), []);
  const [sideEye, setSideEye] = useState(false);
  // Stable callback prevents restarting the airplane's phase effects on every render.
  const [spot, setSpot] = useState<RestingSpot>('chair');
  const companionId=companion?.id ?? null;
  const companionProgress=useMemo(()=>new Animated.Value(companionId ? 0 : 1),[companionId]);
  const pokeButtonRef = useRef<ComponentRef<typeof Pressable>>(null);
  const [idleRoomSize, setIdleRoomSize] = useState({width: 0, height: 0});
  const { visibility, latestVisibility } = useRoomForeground();
  const [idleWalk, setIdleWalk] = useState<{from: RestingSpot; visibility: typeof visibility} | null>(null);
  const finishIdleWalk = useCallback((destination: RestingSpot) => {
    if (latestVisibility.current === visibility) setSpot(destination);
    setIdleWalk(null);
  }, [latestVisibility, visibility]);
  const foreground = visibility.foreground;
  const [interaction, setInteraction] = useState(0);
  const [crossFrom,setCrossFrom] = useState<RestingSpot|null>(null);
  const [returnFromGame,setReturnFromGame]=useState(false);
  const [activitiesOpen,setActivitiesOpen] = useState(false);
  const [activityModalOpen,setActivityModalOpen] = useState(false);
  const [hideSeekOpen,setHideSeekOpen]=useState<'chair'|'cupboard'|null>(null);
  const [resumeActivity,setResumeActivity]=useState<'hunt'|null>(null);
  const [lettersOpen,setLettersOpen] = useState(false);
  const [livingOpen,setLivingOpen] = useState(false);
  const [planeActive,setPlaneActive] = useState(false);
  const activityOwner=noteKey.split('/')[0];
  const photos=useRoomPhotos(activityOwner,state?.level??null,trust);
  const [photoAlbumOpen,setPhotoAlbumOpen]=useState(false);
  const [drawerPacket,setDrawerPacket]=useState<'choice'|'gift'|null>(null);
  const giftCollection=state ? describeDailyGift(state) : null;
  const giftPieces=giftCollection?.photoPieces??0;
  const giftPages=giftCollection?.notePages??0;
  const hasGiftKeepsakes=giftPieces>0 || giftPages>0;
  const hasRoomPhotos=photos.album.earned.length>0;
  const [selectedPhoto,setSelectedPhoto]=useState<Parameters<typeof RoomPhotoAlbum>[0]['selected']>(null);
  const [activityShelf,setActivityShelf]=useState<{owner:string;items:readonly Keepsake[];error:boolean}|null>(null);
  const [activityShelfRetry,setActivityShelfRetry]=useState(0);
  const activityKeepsakes=activityShelf?.owner===activityOwner?activityShelf.items:[];
  const shelfReady=activityShelf?.owner===activityOwner;
  const shelfError=shelfReady&&activityShelf?.error;
  // Refresh after room activities or a plane landing, and on close-up open.
  // The shared storage reader waits for queued game writes; no new inventory.
  useEffect(()=>{
    let live=true;
    if(!activityOwner || activitiesOpen || planeActive)return;
    void readRoomActivityKeepsakes(activityOwner).then(album=>{
      if(live)setActivityShelf({owner:activityOwner,items:album.items,error:false});
    }).catch(()=>{
      if(live)setActivityShelf(before=>({owner:activityOwner,
        items:before?.owner===activityOwner?before.items:[],error:true}));
    });
    return()=>{live=false;};
  },[activityOwner,activitiesOpen,planeActive,detail,activityShelfRetry]);
  // Keep the scene free of permanent labels. Existing actions remain available
  // in a compact, accessible menu; labels can be revealed on demand.
  const [duel,setDuel]=useState<DuelPresentation>(null);
  const [cupboardXPresent,setCupboardXPresent]=useState(false);
  const [teaOpen,setTeaOpen]=useState(false);
  const [roomToolsOpen,setRoomToolsOpen] = useState(false);
  const [showRoomHints,setShowRoomHints] = useState(false);
  const roomLiving = useRoomLiving(noteKey.split('/')[0]);
  const {shown, enqueue, finish, clear} = useRoomSpeech();
  const currentRoomSpeech=useRef(shown);
  currentRoomSpeech.current=shown;
  const furnitureSpeechId=useRef(0);
  const roomVoiceRecent=useRef<string[]>([]);
  const lastFurnitureSpeech=useRef(-Infinity);
  useEffect(()=>{if(shown)roomVoiceRecent.current=[...roomVoiceRecent.current.slice(-29),shown.text];},[shown]);
  const [plantPour,setPlantPour]=useState(0);
  useEffect(()=>{
    if(!plantPour)return;
    const timer=setTimeout(()=>setPlantPour(0),580);
    return ()=>clearTimeout(timer);
  },[plantPour]);
  async function touchFurniture(action:RoomLivingAction) {
    noteRoomInteraction();
    const speakerAvailable=action==='arrive-cupboard'||(!sulking&&!leaving&&!closing.current&&(!crossFrom||cupboardXPresent));
    const feedback=await roomLiving.interact(action,speakerAvailable);
    if(!feedback||closing.current)return false;
    if(!feedback.line)return true;
    if(action==='water-plant'&&feedback.changed)setPlantPour(furnitureSpeechId.current+1);
    if(!speakerAvailable||closing.current)return true;
    furnitureSpeechId.current+=1;
    // A lamp toggling already communicates visually. Do not cut X off or
    // narrate every rapid switch. Keep the no-more-water warning readable.
    const spoken=currentRoomSpeech.current;
    const at=Date.now(),important=!feedback.changed&&action==='water-plant';
    // Retracting the same switch before its line has been read should not
    // leave X describing the opposite of the actual room state.
    if(feedback.changed&&spoken?.id.startsWith('furniture-'+action+'-')&&at-lastFurnitureSpeech.current<2700){
      clear();
      return true;
    }
    if(roomFurnitureShouldSpeak(at,lastFurnitureSpeech.current,!!spoken,important)){
      lastFurnitureSpeech.current=at;
      enqueue({id:'furniture-'+action+'-'+furnitureSpeechId.current,text:feedback.line});
    }
    return true;
  }
  async function enterWindowActivity(openCurtains:boolean):Promise<'open'|'closed'|'unavailable'>{
    const result=await roomLiving.interact(openCurtains?'open-curtains':'view-window',false);
    if(!result)return 'unavailable';
    return result.state.curtainsOpen?'open':'closed';
  }
  const closing = useRef(false);
  const warning = shown?.id.startsWith('warn-') === true;
  const [exitLine, setExitLine] = useState('');
  const [note, setNote] = useState<RoomNoteStage>('finished');
  const [noteNudges, setNoteNudges] = useState(0);
  const [aside, setAside] = useState('');
  const onFlightLanding=useCallback((score:number)=>{
    void recordRoomAirplaneLanding(noteKey.split('/')[0],score)
      .catch(()=>setAside('The plane landed, but the keepsake could not be saved.'));
  },[noteKey]);
  const noteRef = useRef<RoomNoteStage>('finished');
  const [notebook, setNotebook] = useState<RoomNotebook>(emptyRoomNotebook);
  const notebookSession = useRef<{saving:boolean}|null>(null);
  const [notebookError, setNotebookError] = useState('');
  const [notebookReadFailedKey, setNotebookReadFailedKey] = useState<string|null>(null);
  const [notebookRetry, setNotebookRetry] = useState(0);
  const [notebookLoadedKey, setNotebookLoadedKey] = useState<string|null>(null);
  const notebookReady = notebookLoadedKey === noteKey;
  const notebookReadFailed = notebookReadFailedKey === noteKey;
  const [shelfInspection, setShelfInspection] = useState<{id:string; source:'prop'|'list'} | null>(null);
  const keepsakeId = shelfInspection?.id ?? null;
  const [drawerPage, setDrawerPage] = useState<RoomNoteId | null>(null);
  const storageKey = '@lifequest/room-notebook/v1/' + noteKey.split('/')[0];
  const noteDay = noteKey.split('/')[1];
  const focus = useDeskFocus(noteKey.split('/')[0]);
  const focusPresent = focus.state.kind === 'running' || focus.state.kind === 'paused';
  const deskReading = focus.state.kind === 'running' && focus.seconds > 0;
  const deskBookmark = focus.state.kind === 'bookmark' || (focus.state.kind==='running' && focus.seconds===0);
  const hasNote = notebookReady && (note === 'held' || note === 'read');
  const currentPage = nextRoomNote(notebook, noteDay);
  const drawerEntry = roomNotePages.find(page => page.id === drawerPage);
  const drawerRead = notebook.pages.some(page => page.id === drawerPage && page.read);
  const topDrawerNote = notebook.pages.at(-1);
  const earlierDrawerNotes = notebook.pages.slice(0,-1).reverse();
  const topDrawerTitle = roomNotePages.find(page => page.id === topDrawerNote?.id)?.title;
  useEffect(() => {
    const session = {saving:false};
    notebookSession.current = session;
    noteRef.current = 'finished';
    setNote('finished');
    setNotebook(emptyRoomNotebook);
    setNotebookError('');
    setNotebookLoadedKey(null);
    setNotebookReadFailedKey(null);
    if (/^\d{4}-\d{2}-\d{2}$/.test(noteDay ?? '')) {
      void AsyncStorage.getItem(storageKey).then(raw => {
        if (notebookSession.current !== session) return;
        const loaded = decodeRoomNotebook(raw);
        setNotebook(loaded);
        setNotebookLoadedKey(noteKey);
        if (nextRoomNote(loaded,noteDay)) {
          noteRef.current = 'available';
          setNote('available');
        }
      }).catch(() => {
        if (notebookSession.current === session) setNotebookReadFailedKey(noteKey);
      });
    }
    return () => { if (notebookSession.current === session) notebookSession.current = null; };
  }, [storageKey,noteDay,noteKey,notebookRetry]);

  async function archiveNote(id: RoomNoteId, read: boolean, day?: string) {
    const session = notebookSession.current;
    if (!notebookReady || !session || session.saving) return false;
    session.saving = true;
    setNotebookError('');
    const active = () => notebookSession.current === session;
    try {
      const save = async () => {
        const raw = await AsyncStorage.getItem(storageKey);
        if (!active()) return false;
        const current = decodeRoomNotebook(raw);
        const entry = current.pages.find(page => page.id === id);
        if (!day && !entry) throw Error('Saved note is missing');
        if (entry && (!read || entry.read) && (!day || current.lastEncounter >= day)) {
          setNotebook(current);
          return true;
        }
        const saved = storeRoomNote(current,id,read,day);
        if (!await AsyncStorage.compareAndSetItem(storageKey,raw,JSON.stringify(saved),active)) {
          throw Error('Room notebook changed before saving');
        }
        if (!active()) return false;
        setNotebook(saved);
        return true;
      };
      return await (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.locks
        ? navigator.locks.request('lifequest:'+storageKey,save) : save());
    } catch {
      if (active()) setNotebookError('Could not save this note. Try again.');
      return false;
    } finally {
      session.saving = false;
    }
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
  async function handleNote(action: RoomNoteAction) {
    if (notebookSession.current?.saving) return;
    noteRoomInteraction();
    const next = advanceRoomNote(noteRef.current, action);
    if (!next.response || !currentPage) return;
    if (next.stage === 'finished' && !await archiveNote(currentPage.id, next.response === 'corner', noteDay)) return;
    noteRef.current = next.stage;
    setNote(next.stage);
    clear();
    setAside('');
    setDetail(null);
    setNoteNudges(0);
    onDismiss();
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
  const step = useRef(new Animated.Value(0)).current;
  const open = state?.room_open === true;
  const daylight = useRoomDaylight(open && foreground);
  const jarSupported=state?.star_jar_available===true;
  const ownsJar=jarSupported && state?.owned.includes(paperStarJarItem.id)===true;
  const jar=usePaperStarJar(noteKey.split('/')[0]);
  const surprise = useRoomSurprise(foreground && open && !crossFrom && !hideSeekOpen && focus.ready && !focusPresent && !sulking && trust !== null && (!jarSupported || jar.ready || jar.error),
    noteKey.split('/')[0], noteDay, {hour:new Date().getHours(),trust:trust ?? undefined});
  function noteRoomInteraction() {
    surprise.yieldToInteraction();
    setInteraction(value => value + 1);
  }
  const [invitedStar,setInvitedStar]=useState<PaperStarOrigin|null>(null);
  const starOrigin=invitedStar ?? surprise.origin ?? {kind:'replay'} as const;
  const activeMoment=invitedStar?'star':surprise.playing;
  const invitation=ownsJar&&jar.ready ? invitedPaperStar(noteDay,jar.memory) : null;
  function startJarFold(){
    if(!invitation||focusPresent||sulking||leaving)return;
    surprise.stop();clear();setAside('');setSideEye(false);setDetail(null);setInvitedStar(invitation);
  }
  function endJarFold(){setInvitedStar(null);surprise.stop();}
  function finishNap(awake: boolean){if(awake)setSpot('rug');surprise.stop();}
  const starMode=!jarSupported ? 'replay' : jar.error && starOrigin.kind!=='replay' ? 'skip' : paperStarScene(ownsJar,jar.memory,starOrigin);
  // An active scene owns X's only sprite. A cooldown takes precedence.
  const cornerOwnsX = sulking || leaving || !!exitLine;
  const canHideSeek=open&&!cornerOwnsX&&!focusPresent&&!hasNote&&!detail&&!teaOpen&&!duel&&!livingOpen&&!lettersOpen&&!planeActive&&(!crossFrom||cupboardXPresent);
  const playingHideSeek=!!hideSeekOpen&&canHideSeek&&((hideSeekOpen==='cupboard')===!!crossFrom);
  useEffect(()=>{if(hideSeekOpen&&!playingHideSeek)setHideSeekOpen(null);},[hideSeekOpen,playingHideSeek]);
  useEffect(()=>{setHideSeekOpen(null);},[activityOwner]);
  function startHideSeek(side:'chair'|'cupboard'){
    if(!canHideSeek||closing.current||((side==='cupboard')!==!!crossFrom))return;
    noteRoomInteraction();surprise.stop();clear();setAside('');setSideEye(false);setActivitiesOpen(false);setResumeActivity(null);setHideSeekOpen(side);
  }
  const canFoldPlane = open && !cornerOwnsX && !focusPresent && !hasNote && !detail &&
    !teaOpen && !duel && !activitiesOpen && !hideSeekOpen && !livingOpen && !lettersOpen;
  const showPlane = planeActive && canFoldPlane;
  useEffect(()=>{
    if(planeActive&&!canFoldPlane)setPlaneActive(false);
  },[planeActive,canFoldPlane]);
  const momentPlaying = activeMoment && !showPlane && !hideSeekOpen && !focusPresent && !sulking && !leaving && !hasNote && !detail && !teaOpen && !duel;
  const windowReplay = !!momentPlaying && activeMoment === 'window' && surprise.origin?.kind === 'replay';
  const starInteraction = !!momentPlaying && activeMoment === 'star' && starOrigin.kind !== 'natural';
  const napReplay = !!momentPlaying && activeMoment === 'nap' && surprise.origin?.kind === 'replay';
  const micReplay = !!momentPlaying && activeMoment === 'mic' && surprise.origin?.kind === 'replay';
  const previewControl = Platform.OS === 'web' &&
    process.env.EXPO_PUBLIC_LIFEQUEST_ROOM_PREVIEW === '1' &&
    process.env.EXPO_PUBLIC_SUPABASE_URL === 'https://lifequest-demo.invalid';
  const momentReplayAvailable = previewControl || (Platform.OS === 'android' &&
    process.env.EXPO_PUBLIC_LIFEQUEST_AGENDA_QA === '1' &&
    process.env.EXPO_PUBLIC_LIFEQUEST_TEST_MODE === '1' &&
    process.env.EXPO_PUBLIC_SUPABASE_URL === 'https://lifequest-demo.invalid');
  // Both halves of X's room are part of the real Expo experience, not preview-only.
  const connectedRoom = true;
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
  const canIdle = (reduceMotion || idleRoomSize.width > 0 && idleRoomSize.height > 0) && foreground && open && !cornerOwnsX && !crossFrom && !detail &&
    !shown && !hasNote && !aside && !activeMoment && !focusPresent && !planeActive &&
    !teaOpen && !duel && !activitiesOpen && !hideSeekOpen && !livingOpen && !lettersOpen && !roomToolsOpen;
  const idleActing = canIdle && !reduceMotion && idleWalk?.from === spot && idleWalk.visibility === visibility;
  const quietBeat=useRoomQuietHabit({eligible:canIdle&&!idleWalk&&!sideEye,spot,interaction,visibility,latestVisibility,reduceMotion,owner:noteKey});
  useLayoutEffect(() => {
    if (idleWalk && !idleActing) setIdleWalk(null);
  }, [idleActing, idleWalk]);
  useEffect(() => {
    if (!canIdle || idleWalk) return;
    // Start a fresh quiet interval after every interaction, overlay or return
    // to the app; never catch up on poses while the user wasn't watching.
    const timer = setTimeout(() => {
      if (latestVisibility.current !== visibility || !readRoomForeground()) return;
      // The walking actor replaces the button. Leave a keyboard user's target in place.
      if (Platform.OS === 'web') {
        const button = pokeButtonRef.current as unknown as HTMLElement | null;
        if (button?.matches?.(':focus-visible')) return;
      }
      if (reduceMotion) setSpot(spot === 'chair' ? 'rug' : 'chair');
      else setIdleWalk({from: spot, visibility});
    }, spot === 'chair' ? 38_000 : 29_000);
    return () => clearTimeout(timer);
  }, [canIdle, idleWalk, spot, interaction, visibility, latestVisibility, reduceMotion]);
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
    if (sulking || closing.current || momentPlaying || focusPresent) return;
    if (hasNote) return; // The note’s own followups have their own reading time.
    noteRoomInteraction();
    if (aside) setAside('');
    if (detail) setDetail(null);
    const now = Date.now();
    const next = pokeDuringRoomVisit(visit.current, now);
    visit.current = next.visit;
    const priorExits = recentRoomExits(exitMemory,now);
    const copy = roomDialogueForVisit(priorExits,intensity,trust??20,roomVoiceRecent.current);
    if (next.visit.taps === 1) {
      if (spot === 'chair' && !reduceMotion) setSideEye(true);
      onDismiss();
      const line = roomFirstPoke(spot,priorExits,Math.random(),trust??20,roomVoiceRecent.current,roomQuietActivity(quietBeat));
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
      : aside || shown?.text || roomLiving.error || null);
  const speechSpot = exitLine || sulking ? 'corner' : spot;

  const shelfReturn = useRef<'jar'|'shelf'>('shelf');
  function openDetail(item: NonNullable<Detail>, from: 'jar'|'shelf' = 'shelf') {
    if (item === 'shelf') shelfReturn.current = from;
    if(item==='desk')setDeskReplaysOpen(false);
    noteRoomInteraction();
    setDrawerReturnFocus('back');setDetail(item);
    setDrawerPage(null);
    setPhotoAlbumOpen(false);
    setDrawerPacket(null);
    setSelectedPhoto(null);
    setShelfInspection(null);
    clear();
    setAside('');
    onDismiss();
  }

  const closeUp = detail === 'drawer' || detail === 'shelf' || detail === 'recycle-bin' ? detail : null;
  const closeUpLabel = closeUp === 'drawer' ? 'The drawer' : closeUp === 'recycle-bin' ? 'Recycle bin' : 'Keepsake shelf';
  const jarSelected = ownsJar && keepsakeId === 'star_jar';
  const inCloseUpDetail = closeUp === 'drawer' ? !!drawerEntry || photoAlbumOpen || !!drawerPacket
    : keepsakeId === 'star_jar' ? jarSelected : !!keepsakeId;
  const isDrawerOverview = closeUp === 'drawer' && !inCloseUpDetail;
  const closeFurniture = useCallback(() => {
    setDrawerReturnFocus('back');setDetail(null);
    setDrawerPage(null);
    setPhotoAlbumOpen(false);
    setDrawerPacket(null);
    setSelectedPhoto(null);
    setShelfInspection(null);
  }, []);
  const dismissFurnitureLayer = useCallback(() => {
    if (selectedPhoto) setSelectedPhoto(null);
    else if (photoAlbumOpen) setPhotoAlbumOpen(false);
    else if (drawerPacket==='gift') setDrawerPacket(hasRoomPhotos?'choice':null);
    else if (drawerPacket) setDrawerPacket(null);
    else if (drawerPage) setDrawerPage(null);
    else if (keepsakeId) setShelfInspection(null);
    else closeFurniture();
  }, [selectedPhoto, photoAlbumOpen, drawerPacket, hasRoomPhotos, drawerPage, keepsakeId, closeFurniture]);
  const lettersFromDrawer = closeUp==='drawer' && lettersOpen;
  useEffect(() => {
    if (Platform.OS !== 'android' || !closeUp || lettersFromDrawer) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      dismissFurnitureLayer();
      return true;
    });
    return () => back.remove();
  }, [closeUp, lettersFromDrawer, dismissFurnitureLayer]);
  // Keep the return destination as part of this drawer visit, not a
  // one-render ref that can be cleared before the resumed trap is installed.
  const closeUpRef = usePanelKeyboard(closeUp && !lettersFromDrawer ? 'room-closeup' : null, dismissFurnitureLayer,
    closeUp==='shelf'&&jar.ready?'jar-ready':undefined,drawerReturnFocus==='envelope'&&closeUp==='drawer'?'room-drawer-letters':'room-closeup-back');
  useLayoutEffect(()=>{
    if(Platform.OS==='web') (closeUpRef.current as unknown as HTMLElement|null)?.toggleAttribute('inert',lettersFromDrawer);
  },[closeUp,closeUpRef,lettersFromDrawer]);
  // Frame the same room artwork around its actual furniture, not a separate menu backdrop.
  const zoom = closeUp === 'shelf' ? {scale:2.6,left:-152.8,top:-35}
    : closeUp === 'recycle-bin' ? {scale:2.6,left:-65.7,top:-118.9} : {scale:2.25,left:0,top:-97};
  const keepsakes = achievementDefs.filter(item => state?.claimed.includes(item.id));
  const keepsake = keepsakes.find(item => item.id === keepsakeId);
  const activityKeepsake=activityKeepsakes.find(item=>item.id===keepsakeId);
  const keepsakeLine: Record<string,string> = {
    first_steps: 'The first three count. That’s when it stopped being just a list.',
    showed_up: 'Five days. I’m keeping this even if you take tomorrow off.',
    getting_there: 'Level five looked a long way off at first, didn’t it?',
  };
  const decor = state?.equipped&&state.equipped!=='star_jar'&&Object.hasOwn(roomShopDecor,state.equipped)?state.equipped as Exclude<RoomShopItem,'star_jar'>:undefined;
  const outfit=state?.equipped_outfit;

  function control(label: string, onPress: () => void, disabled = false, key?: string, testID?: string) {
    return <Pressable key={key} testID={testID} accessibilityRole="button" disabled={disabled} onPress={()=>{noteRoomInteraction();onPress();}}
      style={[styles.control, disabled && styles.disabled]}><Text style={styles.controlText}>{label}</Text></Pressable>;
  }

  function notebookReadStatus() {
    return <>
      <Text style={styles.objectText} accessibilityLiveRegion="polite">
        {notebookReadFailed ? 'Could not read saved notes.' : 'Reading saved notes…'}
      </Text>
      {notebookReadFailed && control('Retry saved notes',()=>{
        setNotebookReadFailedKey(null);
        setNotebookRetry(attempt=>attempt+1);
      })}
    </>;
  }

  function inspectShelfItem(id: string, source: 'prop'|'list' = 'prop') {
    noteRoomInteraction();
    setShelfInspection({id, source});
  }

  function shelfJar(closeView = false) {
    const anchor = roomShopDecor.star_jar.position;
    const position: ViewStyle = closeView ? {
      position:'absolute',
      left:`${zoom.left + parseFloat(anchor.left)*zoom.scale}%`,
      top:`${zoom.top + parseFloat(anchor.top)*zoom.scale}%`,
      width:`${parseFloat(anchor.width)*zoom.scale}%`,
      height:`${parseFloat(anchor.height)*zoom.scale}%`,
    } : {position:'absolute',...anchor};
    return <>
      <PaperStarJarArt kept={jar.memory.kept} position={position}/>
      {closeView && !inCloseUpDetail && <Pressable testID="room-keepsake-star_jar"
        accessibilityRole="button" accessibilityLabel="Inspect paper star jar"
        style={[styles.shelfJarTarget,{
          left:`${zoom.left+(parseFloat(anchor.left)+parseFloat(anchor.width)/2)*zoom.scale}%`,
          top:`${zoom.top+(parseFloat(anchor.top)+parseFloat(anchor.height)/2)*zoom.scale}%`,
        }]}
        onPress={()=>inspectShelfItem('star_jar')}/>}
    </>;
  }

  function jarCard() {
    return <View style={styles.objectCard}>
      <Text style={styles.objectTitle}>Paper star jar</Text>
      <Text accessibilityLiveRegion="polite" style={styles.objectPaperText}>{jar.error ? 'Could not read your saved stars. Your jar was left untouched.'
        : !jar.ready ? 'Opening your jar…' : jar.memory.kept.length===0
        ? 'Empty for now. Fold one with X and keep it here.'
        : jar.memory.kept.length===1 ? '1 star kept' : `${jar.memory.kept.length} stars kept`}</Text>
      {jar.error && control('Retry saved stars',jar.refresh)}
      {invitation && !focusPresent && !sulking && control('Fold a paper star with X',startJarFold)}
      {jar.ready && !invitation && <Text style={styles.objectPaperText}>You already folded one together today.</Text>}
      {jarSelected && control('Back to shelf',()=>setShelfInspection(null),false,undefined,'room-shelf-return')}
    </View>;
  }

  function point(label: string, location: ViewStyle, onPress: () => void, detail?:string) {
    return <Pressable accessibilityLabel={detail?label+', '+detail:label} accessibilityRole="button" onPress={()=>{noteRoomInteraction();onPress();}}
      style={({pressed})=>[styles.hotspot,location,pressed&&styles.hotspotPressed]}>
      {showRoomHints ? <Text style={styles.hotspotText}>{detail?label+' · '+detail:label}</Text>
        : <View style={styles.hotspotMarker} />}
    </Pressable>;
  }

  function roomTrophies(closeView = false) {
    const scale = closeView ? zoom.scale : 1;
    const left = closeView ? zoom.left : 0;
    const top = closeView ? zoom.top : 0;
    return achievementDefs.map((item,index) => {
      if (!state?.claimed.includes(item.id)) return null;
      return <View key={item.id} pointerEvents="box-none"
        testID={(closeView?'room-shelf-item-':'room-wall-trophy-')+item.id}
        style={[styles.trophy,{
          left:`${left + trophyAnchors[index]*scale}%`,top:`${top + 22.4*scale}%`,
          width:`${4.5*scale}%`,height:`${3.6*scale}%`,
        }]}>
        <View pointerEvents="none" style={[styles.trophyFace,{backgroundColor:trophyColors[index]}]}/>
        <View pointerEvents="none" style={styles.trophyStand}/>
        {closeView && !inCloseUpDetail && <Pressable accessibilityRole="button"
          accessibilityLabel={'Inspect '+item.name} style={styles.trophyTarget}
          onPress={()=>inspectShelfItem(item.id)}/>}
      </View>;
    });
  }

  // The desk art is shared with the moving camera; only the tap target is
  // removed while X walks. Hints never change the paper's position.
  const looseDeskPaper=<View pointerEvents="none" testID="room-loose-desk-paper" style={[styles.paperPosition,styles.deskPaperSprite]}/>;
  const chairSideProps = <>
      {decor && <RoomShopDecoration id={decor}/>}
      {onDiscoverGift && <View pointerEvents="none" accessible={false} aria-hidden
        testID="room-gift-envelope" style={styles.giftEnvelope}>
        <View style={styles.giftFlap}/>
        <View style={styles.giftSeal}/>
      </View>}
      {roomTrophies()}
      {ownsJar && shelfJar()}
      <RoomShelfKeepsakes items={activityKeepsakes}/>
      <RoomRecycleBinArt/>
  </>;

  const canCross = connectedRoom && open && !hasNote && !detail && !sulking && !focusPresent && !leaving && !momentPlaying && !activitiesOpen && !hideSeekOpen && !lettersOpen && !livingOpen && !planeActive && !teaOpen;
  function goAcross() {
    if(!canCross)return;
    surprise.stop();clear();setSideEye(false);setRoomToolsOpen(false);setCrossFrom(spot);
  }
  function crossFromGame(resume?:'hunt') {
    // A modal is currently open, so canCross is intentionally false. Travel
    // directly after closing the game instead of calling the guarded goAcross.
    if (!open || hasNote || sulking || leaving || focusPresent || momentPlaying) return;
    setActivitiesOpen(false);
    setResumeActivity(resume??null);
    setRoomToolsOpen(false);
    surprise.stop();clear();setSideEye(false);setCrossFrom(spot);
  }
  const crossRef=useRef(goAcross);crossRef.current=goAcross;
  const swipeAcross=useRef(PanResponder.create({
    onMoveShouldSetPanResponder:(_,g)=>g.dx<-32 && -g.dx>Math.abs(g.dy)*1.6,
    onPanResponderRelease:(_,g)=>{if(g.dx<-55)crossRef.current();},
  })).current;
  const crossing = connectedRoom && !!crossFrom && open && !sulking && !leaving;
  const crossingScene= crossing && crossFrom ? <View style={styles.crossingScene}>

    <ConnectedRoomPreview start={crossFrom} startChairArt={note==='read'||warning?xChairAngry:xChair} outfit={outfit} reduceMotion={reduceMotion}
      companion={companion} companionProgress={companionProgress}
      ownedOutfits={state?.outfit_owned??[]} onEquip={onEquip} equipBusy={busy} equipError={error}
      hideSeekActive={playingHideSeek&&hideSeekOpen==='cupboard'}
      activityModalOpen={activityModalOpen||lettersOpen||livingOpen}
      onBack={()=>{setReturnFromGame(false);setActivitiesOpen(resumeActivity==='hunt');setLettersOpen(false);setLivingOpen(false);setSpot('rug');setCrossFrom(null);}}
      onArrive={()=>{touchFurniture('arrive-cupboard');if(resumeActivity==='hunt')setActivitiesOpen(true);}}
      requestReturn={returnFromGame} duel={duel} onPresence={setCupboardXPresent}
      onPlay={()=>{setResumeActivity(null);setLettersOpen(false);setLivingOpen(false);setActivitiesOpen(true);}}
      onLetters={()=>{setActivitiesOpen(false);setLivingOpen(false);setLettersOpen(true);}}
      onExplore={()=>{setActivitiesOpen(false);setLettersOpen(false);setLivingOpen(true);}}
      onTouchProp={touchFurniture} speech={shown?.text||roomLiving.error} activitiesOpen={activitiesOpen}
      interactionPaused={lettersOpen||livingOpen} interactionRevision={interaction}
      chairSideProps={<>{chairSideProps}{looseDeskPaper}</>}
      onArtFailure={()=>{setReturnFromGame(false);setResumeActivity(null);setCrossFrom(null);setAside('The other side didn’t load. Try again.');}}
      living={roomLiving.state} daylight={daylight} wateredToday={roomLiving.wateredToday} livingReady={roomLiving.ready} />
    {activitiesOpen && <RoomActivities ownerKey={noteKey.split('/')[0]} side="cupboard"
      onModalVisibility={setActivityModalOpen}
      presentDuel={setDuel} reduceMotion={reduceMotion} xPresent={cupboardXPresent}
      onStartHideSeek={()=>startHideSeek('cupboard')}
      initialGame={resumeActivity??undefined}
      onClose={()=>{setDuel(null);setActivitiesOpen(false);setResumeActivity(null);}}
      onChangeSide={resume=>{setActivitiesOpen(false);setResumeActivity(resume??null);setReturnFromGame(true);}} />}
    {playingHideSeek&&hideSeekOpen==='cupboard'&&<RoomHideAndSeek pose="cupboard" reduceMotion={reduceMotion} outfit={outfit}
      onClose={()=>{setHideSeekOpen(null);noteRoomInteraction();}}/>}
    {lettersOpen && <FutureLettersPanel ownerKey={noteKey.split('/')[0]} onClose={()=>setLettersOpen(false)}/>}
    {livingOpen && <RoomLivingPanel side="cupboard" state={roomLiving.state} ready={roomLiving.ready} wateredToday={roomLiving.wateredToday}
      error={roomLiving.error} onRetry={roomLiving.retryLoad} onAction={touchFurniture}
      onClose={()=>setLivingOpen(false)}/>}
  </View> : null;

  const showChairFooter = !teaOpen && !duel && !activitiesOpen && !playingHideSeek
    && !showPlane && !lettersOpen && !livingOpen;
  const activeChairPanel = open && !crossing && showChairFooter ? panelKind : null;
  const panelRef = usePanelKeyboard(activeChairPanel, dismissPanel);
  useEffect(() => {
    if (Platform.OS !== 'android' || !activeChairPanel) return;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      dismissPanel();
      return true;
    });
    return () => back.remove();
  }, [activeChairPanel, dismissPanel]);

  const showChairActions = open && !detail && !error && !leaving && !hasNote && !momentPlaying && !planeActive
    && !teaOpen && !duel && !activitiesOpen && !playingHideSeek && !showPlane && !lettersOpen;
  const chairActions = useRoomActionsKeyboard(showChairActions && roomToolsOpen && !crossing, setRoomToolsOpen);
  const hideWorldControls = !!panelKind || teaOpen || !!duel || livingOpen || lettersOpen || showPlane || playingHideSeek || activityModalOpen;
  const companionVisible = open && !crossing && showChairFooter && !detail && !planeActive
    && !leaving && !momentPlaying && !hasNote && !sulking && !activityModalOpen;
  const chairSceneRef = useRef<ComponentRef<typeof View>>(null);
  const chairPropsRef = useRef<ComponentRef<typeof View>>(null);
  const previousSurface = useRef({crossing, closeUp, drawerPage, drawerRead, photoAlbumOpen, drawerPacket, selectedPhoto, shelfInspection});
  useLayoutEffect(() => {
    const previous = previousSurface.current;
    previousSurface.current = {crossing, closeUp, drawerPage, drawerRead, photoAlbumOpen, drawerPacket, selectedPhoto, shelfInspection};
    if (Platform.OS !== 'web') return;
    // Keep the chair painted while crossing art loads, but never let the
    // retained layer receive keyboard focus through aria-hidden.
    (chairSceneRef.current as unknown as HTMLElement | null)?.toggleAttribute('inert', crossing);
    (chairPropsRef.current as unknown as HTMLElement | null)?.toggleAttribute('inert', hideWorldControls);
    const chair = chairSceneRef.current as unknown as HTMLElement | null;
    if (!chair || crossing) return;
    if (closeUp && closeUp === previous.closeUp) {
      const find = (id:string) => chair.querySelector<HTMLElement>(`[data-testid="${id}"]`);
      let target: HTMLElement | null = null;
      if (selectedPhoto !== previous.selectedPhoto) {
        target = selectedPhoto ? find('room-photo-return') : find('room-album-photo-'+previous.selectedPhoto);
      } else if (photoAlbumOpen !== previous.photoAlbumOpen) {
        target = photoAlbumOpen ? find('room-album-back')
          : find('room-drawer-visit-album') ?? find('room-drawer-photo-packet') ?? find('room-photo-unlocks');
      } else if (drawerPacket !== previous.drawerPacket) {
        target = find('room-gift-packet-back') ?? find('room-drawer-photo-packet');
      } else if (drawerPage !== previous.drawerPage) {
        target = drawerPage ? find('room-open-folded-note') ?? find('room-drawer-return')
          : find('room-drawer-history-'+previous.drawerPage) ?? find('room-drawer-note-opener');
      } else if (drawerPage && drawerRead && !previous.drawerRead) {
        target = find('room-drawer-return');
      } else if (shelfInspection !== previous.shelfInspection) {
        if (shelfInspection) target = find('room-shelf-return');
        else if (previous.shelfInspection) {
          const {id, source} = previous.shelfInspection;
          const row = find('room-keepsake-'+id);
          const prop = find('room-shelf-item-'+id)?.querySelector<HTMLElement>('[role="button"]');
          target = (source === 'list' ? row ?? prop : prop ?? row) ?? find('room-closeup-back');
        }
      }
      if (target) { target.focus(); return; }
    }
    const active = chair.ownerDocument.activeElement;
    if (active && active !== chair.ownerDocument.body && !active.closest('[inert]')) return;
    const next = previous.crossing ? '[data-testid="room-crossing-open"]'
      : closeUp && previous.closeUp !== closeUp ? '[data-testid="room-closeup-back"]'
      : !closeUp && previous.closeUp
        ? (previous.closeUp === 'drawer' ? '[aria-label="Drawer"]'
          : previous.closeUp === 'recycle-bin' ? '[data-testid="room-recycle-bin-opener"]'
          : shelfReturn.current === 'jar' ? '[data-testid="room-star-jar-opener"]' : '[aria-label="Keepsakes"]')
        : null;
    if (next) chair.querySelector<HTMLElement>(next)?.focus({preventScroll:true});
  }, [crossing, hideWorldControls, closeUp, drawerPage, drawerRead, photoAlbumOpen, drawerPacket, selectedPhoto, shelfInspection]);
  return <View style={styles.root} onLayout={({nativeEvent: {layout: {width, height}}}) =>
    setIdleRoomSize(previous => previous.width === width && previous.height === height ? previous : {width, height})}>
    <View ref={chairSceneRef} style={StyleSheet.absoluteFill} pointerEvents={crossing?'none':'auto'}
      accessibilityElementsHidden={crossing} importantForAccessibility={crossing?'no-hide-descendants':'auto'}
      aria-hidden={crossing} {...(canCross&&!crossing ? swipeAcross.panHandlers : {})}>
    {!closeUp && <><View ref={chairPropsRef} style={StyleSheet.absoluteFill} pointerEvents={hideWorldControls ? 'none' : 'box-none'}
      accessibilityElementsHidden={hideWorldControls} importantForAccessibility={hideWorldControls ? 'no-hide-descendants' : 'auto'}
      aria-hidden={hideWorldControls}><Image source={roomPanorama} testID="room-chair-art" resizeMode="stretch" style={styles.backgroundArt} accessible={false} />
      <RoomAtmosphereOverlay side="chair" state={roomLiving.state} daylight={daylight} wateredToday={roomLiving.wateredToday}
        roomWidth={idleRoomSize.width} reduceMotion={reduceMotion} animateRain={open&&foreground&&!crossing}/>
      {plantPour>0&&!reduceMotion&&<PlantWatering pour={plantPour}/>}
    {!activeChairPanel && !teaOpen && !duel && !activitiesOpen && !playingHideSeek && !showPlane && !livingOpen && !windowReplay && !micReplay && !napReplay && !starInteraction && <View style={styles.top}>
      {control('‹ Home',()=>closing.current ? leaveAfterBoundary() : onHome())}
      <View style={styles.roomName}>
        {!open && <Text style={styles.kicker}>LIFEQUEST</Text>}
        <Text accessibilityRole="header" style={styles.name}>X’s room</Text>
      </View>
      {!open && control('Shop',()=>onShop())}
    </View>}

    {open && <>
      {chairSideProps}
      {companion && <RoomStudyCompanion key={companion.id} id={companion.id} name={companion.name}
        roomWidth={idleRoomSize.width} roomHeight={idleRoomSize.height} visible={companionVisible} progress={companionProgress}
        onGreet={!hideWorldControls && !focusPresent && !roomToolsOpen && !idleWalk ? noteRoomInteraction : undefined}
        moving={companionVisible && foreground && !reduceMotion && !focusPresent && !roomToolsOpen && !idleWalk}/>}
      {onDiscoverGift && canCross && !duel && !roomToolsOpen && !idleWalk && <Pressable
        accessibilityRole="button" accessibilityLabel="Daily gift on the shelf"
        accessibilityHint="Opens today’s gift for review" disabled={busy}
        onPress={()=>{noteRoomInteraction();onDiscoverGift();}}
        style={({pressed})=>[styles.giftHotspot,pressed&&styles.hotspotPressed]}/>}
      {canFoldPlane && !momentPlaying && !planeActive && looseDeskPaper}
      {ownsJar && !detail && !momentPlaying && !leaving && !hasNote && !planeActive && <Pressable
        testID="room-star-jar-opener" accessibilityLabel="Paper star jar on the shelf" accessibilityRole="button"
        onPress={()=>openDetail('shelf','jar')}
        style={styles.jarHotspot}>
        {showRoomHints&&<Text style={styles.jarLabel}>Star jar</Text>}
      </Pressable>}
      {!detail && !leaving && !sulking && !hasNote && !momentPlaying && !planeActive && !focusPresent && showChairFooter &&
        <RoomRecycleBinTarget onPress={()=>openDetail('recycle-bin')}/>}
      {!leaving && !hasNote && !momentPlaying && point('Drawer',{left:'8%',top:'59%',width:'21%',height:'9%'},()=>openDetail('drawer'))}
      {!leaving && !hasNote && !momentPlaying && point('Desk',{left:'30%',top:'55%',width:'15%',height:'7%'},()=>openDetail('desk'))}
      {!leaving && !hasNote && !momentPlaying && point('Keepsakes',ownsJar?{left:'57%',top:'32%',width:'15%',height:'8%'}:{left:'65%',top:'28%',width:'25%',height:'9%'},()=>openDetail('shelf'))}
      {open && roomLiving.ready && !detail && !planeActive && !leaving && !sulking && !momentPlaying && !hasNote &&
        <>
          {/* Keep candle, book and paper hitboxes separate, including the 44px mobile minimum. */}
          {point('Candle',{left:'0%',top:'46%',width:'13%',height:'10%'},()=>touchFurniture('candle'),roomLiving.state.candleOn?'Lit':'Unlit')}
          {point('Wall lamp',{left:'75%',top:'13%',width:'15%',height:'11%'},()=>touchFurniture('lamp'),roomLiving.state.lampOn?'Lit':'Unlit')}
          {point('Window plant',{left:'10%',top:'33%',width:'15%',height:'10%'},()=>touchFurniture('water-plant'),roomLiving.wateredToday?'Watered today':'Needs water')}
          {point('Window curtains',{left:'15%',top:'15%',width:'18%',height:'17%'},()=>touchFurniture('curtains'),roomLiving.state.curtainsOpen?'Open':'Closed')}
          {point('Read book',{left:'14.6%',top:'50.5%',width:'13.5%',height:'7%'},()=>touchFurniture('read-book'))}
        </>}
      {canFoldPlane && !momentPlaying && !planeActive &&
        <Pressable accessibilityRole="button" accessibilityLabel="Fold paper airplane on X's desk" testID="room-plane-opener"
          onPress={()=>{
            if(!canFoldPlane||closing.current)return;
            noteRoomInteraction();clear();setAside('');setSideEye(false);
            setPlaneActive(true);
          }}
          style={styles.planePaperHotspot}>
          {showRoomHints && <Text numberOfLines={1} style={styles.planePaperLabel}>Fold paper</Text>}
        </Pressable>}
      {!hasNote && !detail && !momentPlaying && !leaving && !sulking && !focusPresent && !planeActive && !teaOpen &&
        <TeaTableProp onPress={()=>{noteRoomInteraction();clear();setTeaOpen(true);}}/>}
      {deskBookmark && <View pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel="X’s bookmark on the desk" style={styles.deskBookmark}>
        <View style={styles.bookmarkRibbon} />
      </View>}
      {momentPlaying ? (activeMoment === 'window' ? <RoomWindowMoment trust={trust ?? 20} outfit={outfit} onEnd={surprise.stop} replay={windowReplay} />
        : activeMoment === 'star' ? <RoomStarMoment outfit={outfit} mode={starMode} origin={starOrigin.kind} onEnd={endJarFold}
          onShop={()=>{endJarFold();onShop(true);}}
          onTeaserShown={()=>{void jar.markTeaser(starOrigin).catch(()=>{});}}
          onKeep={async()=>{
            const memory=await jar.keep(ownsJar,starOrigin);
            if(starOrigin.kind==='replay'||!memory.kept.includes(starOrigin.id)) throw new Error('Star not saved');
          }} />
        : activeMoment === 'nap' ? <RoomNapMoment outfit={outfit} foreground={foreground} reduceMotion={reduceMotion} onEnd={finishNap} replay={napReplay} />
        : <RoomMicMoment outfit={outfit} reduceMotion={reduceMotion} onEnd={surprise.stop} replay={micReplay}/>) : cornerOwnsX ? <View accessible accessibilityRole="image"
        accessibilityLabel="X is sitting in the corner facing the wall" style={styles.sulkX}>
        <OutfittedX source={xSulk} outfit={outfit} pose="seated" style={styles.xSprite} />
      </View> : focusPresent ? <View accessible accessibilityRole="image"
        accessibilityLabel={deskReading?'X is reading alongside you':'X is keeping your place in his book'} style={styles.chairX}>
        <OutfittedX source={xChair} outfit={outfit} pose="seated" style={styles.xSprite}
          overlay={layout=>deskReading?<ChairReadingBeat phase="reading" layout={layout}/>:null}/>
      </View> : planeActive || teaOpen || playingHideSeek ? null : idleActing ?
        <RoomIdleWalk from={spot} size={idleRoomSize} outfit={outfit} onArrive={finishIdleWalk}/> : <Pressable ref={pokeButtonRef} accessibilityLabel="Tap X in the room" accessibilityRole="button" onPress={tapX}
        onBlur={Platform.OS === 'web' ? () => setInteraction(value => value + 1) : undefined}
        accessibilityHint={spot === 'chair' ? (note === 'read' || warning ? 'X is looking away with his arms folded' : quietBeat==='page-lift'||quietBeat==='page-settle'?'X is turning a page':quietBeat==='reading'?'X is quietly reading in the armchair':'X is resting with his book') : quietBeat==='window'?'X is looking toward the window':'X is standing on the rug'}
        testID={note === 'read' ? 'x-chair-offended' : spot === 'chair' ? 'x-chair' : 'x-rug'}
        style={({pressed})=>[spot === 'chair' ? styles.chairX : styles.x,pressed&&styles.hotspotPressed]}>
        <Animated.View pointerEvents="none" style={[styles.xSprite,{transform:[{translateY:step}]}]}>
          <OutfittedX source={spot === 'chair' ? (note === 'read' || warning ? xChairAngry : xChair) : warning ? xWarning : xIdle}
            outfit={outfit} pose={spot==='chair'?'seated':'standing'} testID={quietBeat==='window'?'x-rug-window-gaze':undefined}
            style={[styles.xSprite,spot==='rug'&&quietBeat==='window'&&styles.windowFacing]}
            overlay={spot==='chair'?layout=><>
              {!duel&&quietBeat&&quietBeat!=='window'&&<ChairReadingBeat phase={quietBeat} layout={layout}/>}
              {!duel&&sideEye&&!reduceMotion&&!warning&&!hasNote&&<ChairSideEye layout={layout}/>}
            </>:undefined}/>
          {duel&&<RoomDuelGesture pose={spot} presentation={duel}/>}
        </Animated.View>
      </Pressable>}
      {!detail && !sulking && !leaving && !momentPlaying && !focusPresent && spot === 'chair' && note === 'available' && <Pressable
        accessibilityRole="button" accessibilityLabel="Pick up the folded note" onPress={() => handleNote('take')}
        style={({pressed}) => [styles.noteHotspot, pressed && styles.hotspotPressed]}>
        <View style={styles.notePaperIcon}><View style={styles.noteCrease}/></View>
        {showRoomHints && <Text style={styles.noteTag}>Folded note</Text>}
      </Pressable>}
      {!detail && focusPresent && !momentPlaying && <Pressable accessibilityRole="button"
        accessibilityLabel={focus.seconds===0?'Study finished. Open desk timer':'Open desk timer'}
        onPress={()=>openDetail('desk')} style={styles.timerBadge}>
        <Text style={styles.timerText}>{focus.seconds===0?'Time’s up':(focus.state.kind==='paused'?'Paused · ':'')+deskClockText(focus.seconds)}</Text>
      </Pressable>}
      {!detail && !momentPlaying && !deskReading && !activitiesOpen && !playingHideSeek && !planeActive && !teaOpen && roomLine && <View pointerEvents="none" style={[styles.speechAnchor,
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
        {!!notebookError && <Text style={styles.noteText} accessibilityLiveRegion="polite">{notebookError}</Text>}
      </View>}
    </>}
    </View>

      {showPlane && <InRoomPaperAirplane reduceMotion={reduceMotion} outfit={outfit}
        pose={spot} onLanded={onFlightLanding} furnitureShade={roomDuskOpacity(roomLiving.state,daylight)}
        onClose={()=>setPlaneActive(false)}/>}

    {showChairFooter && <View style={styles.bottom}>
      {!!error && <View style={styles.dialog}>
        <Text style={styles.subtitle}>Couldn’t load the room.</Text>{control('Try again',onRefresh,busy)}
      </View>}
      {!error&&!open && <View style={styles.dialog}>
        <Text style={styles.subtitle}>{state ? 'The door is still shut' : 'Knocking…'}</Text>
        <Text style={styles.dialogue}>{state ? 'X opens the room two days after you join. You can still talk to X.' : 'Checking whether X is home.'}</Text>
        {control('Chat with X',onChat)}
      </View>}
      {open && sulking && !detail && !error && <Text accessibilityLiveRegion="polite" style={styles.quiet}>X wants a moment.</Text>}
      {showChairActions && <View style={styles.roomActions}>
        {roomToolsOpen && <View ref={chairActions.panel} nativeID="chair-room-actions" style={styles.roomTools} accessibilityLabel="Room actions">
          <View style={styles.roomToolsRow}>
            {control(showRoomHints?'Hide labels':'Show labels',()=>setShowRoomHints(v=>!v))}
            <Pressable accessibilityRole="button" accessibilityLabel="Decorate the room"
              testID="room-decor-opener" style={styles.footerAction}
              onPress={()=>{setRoomToolsOpen(false);openDetail('decor');}}>
              <Text style={styles.controlText}>Decorate</Text>
            </Pressable>
            {control('Play with X',()=>{setRoomToolsOpen(false);setLettersOpen(false);setLivingOpen(false);setActivitiesOpen(true);})}
            {control('Letters',()=>{setRoomToolsOpen(false);setActivitiesOpen(false);setLivingOpen(false);setLettersOpen(true);})}
            {control('Furniture',()=>{setRoomToolsOpen(false);setActivitiesOpen(false);setLettersOpen(false);setLivingOpen(true);})}
            {control('Shop',()=>{setRoomToolsOpen(false);onShop();})}
            {momentReplayAvailable && !sulking && !focusPresent && control('Replay moment',()=>{setRoomToolsOpen(false);replayMic();})}
          </View>
        </View>}
        <View style={styles.roomPrimaryRow}>
          {canCross && control('Cupboard ›',goAcross,false,undefined,'room-crossing-open')}
          {control('Chat',onChat)}
          <Pressable ref={chairActions.trigger} accessibilityRole="button" accessibilityLabel={roomToolsOpen?'Hide room actions':'More room actions'}
            accessibilityState={{expanded:roomToolsOpen}} aria-expanded={roomToolsOpen} aria-controls={roomToolsOpen?"chair-room-actions":undefined}
            onPress={()=>{noteRoomInteraction();setRoomToolsOpen(open=>!open);}} style={styles.control}
            testID="room-actions-toggle">
            <Text style={styles.controlText}>{roomToolsOpen?'✕':'⋯'}</Text>
          </Pressable>
        </View>
      </View>}
      {activeChairPanel && <View ref={panelRef} style={[styles.dialog,activeChairPanel==='desk'&&styles.deskDialog]}
        accessibilityViewIsModal onAccessibilityEscape={dismissPanel}
        aria-modal={Platform.OS === 'web' ? true : undefined}
        role={Platform.OS === 'web' ? 'dialog' : undefined} tabIndex={Platform.OS === 'web' ? -1 : undefined}
        accessibilityLabel={panelKind === 'desk' ? 'On the desk' : 'Make it yours'}>
        <View style={styles.dialogHeader}>
          <Text style={styles.subtitle}>{detail === 'desk' ? 'The desk' : 'Make it yours'}</Text>
          {control('Close',dismissPanel)}
        </View>
        {detail==='desk' && <>
          <DeskStudy focus={focus} onReturnToRoom={()=>setDetail(null)} />
          {momentReplayAvailable && !focusPresent && !sulking && control(deskReplaysOpen?'Hide replays':'More moments',()=>setDeskReplaysOpen(v=>!v))}
          {deskReplaysOpen && previewControl && !focusPresent && !sulking && control(jarSupported && !ownsJar ? 'Preview the jar story' : 'Replay paper star',()=>{
            setDetail(null); setAside(''); clear(); setSideEye(false); surprise.start('star');
          })}
          {deskReplaysOpen && momentReplayAvailable && !focusPresent && !sulking && control('Replay mat nap',()=>{
            setDetail(null); setAside(''); clear(); setSideEye(false); surprise.start('nap');
          })}
          {deskReplaysOpen && momentReplayAvailable && !focusPresent && !sulking && control('Replay window moment',()=>{
            setDetail(null); setAside(''); clear(); surprise.start('window');
          })}
        </>}
        {detail==='decor' && <ScrollView style={styles.collection} contentContainerStyle={styles.collectionContent}>
          {!state!.owned.length && <Text style={styles.dialogue}>Nothing in your collection yet. You can browse the shop when you’re ready.</Text>}
          {shopItems.filter(item=>state!.owned.includes(item.id)).map(item=>
            control(state!.equipped===item.id?`${item.name} equipped`:`Equip ${item.name}`,()=>onEquip(item.id),busy||state!.equipped===item.id,item.id))}
          {!!state!.equipped&&control('Put decoration away',()=>onEquip(),busy)}
        </ScrollView>}
      </View>}
    </View>}</>}
    {open && !crossing && activitiesOpen && <RoomActivities ownerKey={noteKey.split('/')[0]} side="chair"
      curtainsOpen={roomLiving.state.curtainsOpen} onEnterWindow={enterWindowActivity}
      onModalVisibility={setActivityModalOpen}
      presentDuel={setDuel} reduceMotion={reduceMotion} xPresent={!sulking&&!leaving&&!focusPresent&&!hasNote} xPose={spot}
      onStartHideSeek={()=>startHideSeek('chair')}
      onOpenTea={()=>{noteRoomInteraction();clear();setActivitiesOpen(false);setTeaOpen(true);}}
      initialGame={resumeActivity??undefined}
      onClose={()=>{setDuel(null);setActivitiesOpen(false);setResumeActivity(null);}}
      onChangeSide={crossFromGame} />}
    {playingHideSeek&&hideSeekOpen==='chair'&&<RoomHideAndSeek pose={spot} reduceMotion={reduceMotion} outfit={outfit}
      onClose={moved=>{setHideSeekOpen(null);if(moved)setSpot('rug');noteRoomInteraction();}}/>}
    {open && !crossing && teaOpen && <RoomTea ownerKey={noteKey.split('/')[0]} reduceMotion={reduceMotion}
      pose={spot} outfit={outfit} onSeated={()=>setSpot('chair')} onClose={()=>setTeaOpen(false)}/>}
    {open && !crossing && livingOpen && <RoomLivingPanel side="chair" state={roomLiving.state}
      ready={roomLiving.ready} wateredToday={roomLiving.wateredToday} error={roomLiving.error}
      onRetry={roomLiving.retryLoad} onAction={touchFurniture} onClose={()=>setLivingOpen(false)}/>}
    {closeUp && <View ref={closeUpRef} style={styles.zoomStage} pointerEvents={lettersFromDrawer?'none':'auto'}
      accessibilityElementsHidden={lettersFromDrawer} importantForAccessibility={lettersFromDrawer?'no-hide-descendants':'auto'}
      aria-hidden={lettersFromDrawer} accessibilityLabel={closeUpLabel}
      accessibilityViewIsModal={!lettersFromDrawer} onAccessibilityEscape={lettersFromDrawer?undefined:dismissFurnitureLayer}
      role={Platform.OS==='web'?'dialog':undefined} aria-modal={Platform.OS==='web'&&!lettersFromDrawer?true:undefined}
      tabIndex={Platform.OS==='web'?-1:undefined}>
      <Image source={sceneArt} accessible={false} resizeMode="stretch" style={{
        position:'absolute',left:`${zoom.left}%`,top:`${zoom.top}%`,width:`${100*zoom.scale}%`,height:`${100*zoom.scale}%`,
      }}/>
      {/* Put the exit in reading/tab order before the physical objects. */}
      <View pointerEvents="box-none" style={styles.zoomHeader}>
        {control('Back to room',closeFurniture,false,undefined,'room-closeup-back')}
        <View style={styles.roomName}><Text style={styles.kicker}>X’S ROOM</Text>
          <Text accessibilityRole="header" style={styles.name}>{closeUpLabel}</Text>
        </View>
      </View>
      {closeUp==='recycle-bin' && <RoomRecycleBinArt zoom={zoom.scale} left={zoom.left} top={zoom.top}/>}
      {closeUp==='shelf' && roomTrophies(true)}
      {closeUp==='shelf' && ownsJar && shelfJar(true)}
      {closeUp==='shelf' && <RoomShelfKeepsakes items={activityKeepsakes} zoom={zoom} onInspect={inCloseUpDetail?undefined:inspectShelfItem}/>}
      {closeUp==='drawer' && <RoomDrawerScene note={notebookReady ? topDrawerTitle : undefined}
        onOpen={inCloseUpDetail?undefined:()=>{if(topDrawerNote)setDrawerPage(topDrawerNote.id);}}
        hasPhotos={hasRoomPhotos || hasGiftKeepsakes}
        photoLabel={hasGiftKeepsakes?'Inspect gift keepsakes in the drawer':undefined}
        onPhotos={inCloseUpDetail?undefined:()=>{
          if (hasGiftKeepsakes) setDrawerPacket(hasRoomPhotos?'choice':'gift');
          else setPhotoAlbumOpen(true);
        }}
        onLetters={inCloseUpDetail?undefined:()=>{noteRoomInteraction();setDrawerReturnFocus('envelope');setLettersOpen(true);}}/>}
      {(closeUp!=='drawer' || !notebookReady || !notebook.pages.length || !!earlierDrawerNotes.length || !!notebookError || !!drawerEntry || photoAlbumOpen || !!drawerPacket || !hasRoomPhotos) &&
      <View pointerEvents="box-none" style={isDrawerOverview ? drawerOverviewBounds : StyleSheet.absoluteFill}>
      <ScrollView key={drawerEntry?.id ?? closeUp} style={[styles.zoomDetails, isDrawerOverview && styles.drawerOverviewDetails]}
        contentContainerStyle={styles.zoomContent}>
        {closeUp==='recycle-bin' ? (notebookReady ? <RoomRecycleBin pages={notebook.pages}/> : notebookReadStatus())
          : closeUp==='shelf' ? (
          keepsake ? <View style={styles.objectCard}>
            <Text style={styles.objectTitle}>{keepsake.name}</Text>
            <Text style={styles.objectPaperText}>“{keepsakeLine[keepsake.id]}” — X</Text>
            {control('Back to shelf',()=>setShelfInspection(null),false,undefined,'room-shelf-return')}
          </View> : activityKeepsake ? <View style={styles.objectCard}>
            <View style={styles.keepsakeArt}><RoomKeepsakeArt id={activityKeepsake.id}/></View>
            <Text style={styles.objectTitle}>{activityKeepsake.title}</Text>
            <Text style={styles.objectPaperText}>{activityKeepsake.note}</Text>
            {control('Back to shelf',()=>setShelfInspection(null),false,undefined,'room-shelf-return')}
          </View> : jarSelected ? jarCard() : <>
            {ownsJar && jarCard()}
            {activityKeepsakes.map(item=><Pressable key={item.id} testID={'room-keepsake-'+item.id} accessibilityRole="button"
              accessibilityLabel={'View '+item.title} onPress={()=>inspectShelfItem(item.id,'list')} style={[styles.objectCard,styles.keepsakeRow]}>
              <View style={styles.keepsakeArt}><RoomKeepsakeArt id={item.id}/></View>
              <View style={{flex:1}}><Text style={styles.objectTitle}>{item.title}</Text>
                <Text style={styles.objectPaperText}>Look closer</Text></View>
            </Pressable>)}
            {!shelfReady && <Text style={styles.objectText}>Opening your collection…</Text>}
            {shelfError && <><Text style={styles.objectText}>Could not read saved room keepsakes.</Text>
              {control('Retry collection',()=>setActivityShelfRetry(n=>n+1))}</>}
            {!ownsJar && !keepsakes.length && shelfReady && !shelfError && !activityKeepsakes.length &&
              <Text style={styles.objectText}>Nothing on the shelf yet. Earned keepsakes appear here when you claim them.</Text>}
          </>
        ) : photoAlbumOpen ? <RoomPhotoAlbum photos={photos} selected={selectedPhoto} onSelect={setSelectedPhoto}
          onBack={dismissFurnitureLayer} backLabel={drawerPacket==='choice'?'Back to packet':undefined}/>
          : drawerPacket ? <View style={styles.giftPacketContents} testID="room-gift-keepsakes">
            {control(drawerPacket==='gift'&&hasRoomPhotos?'Back to packet':'Back to drawer',
              dismissFurnitureLayer,false,undefined,'room-gift-packet-back')}
            {drawerPacket==='choice' ? <>
              {control('Gift pieces and pages',()=>setDrawerPacket('gift'))}
              {control('X’s photo album',()=>setPhotoAlbumOpen(true),false,undefined,'room-drawer-visit-album')}
            </> : <>
              {giftPieces>0 && <GiftPhotoFragments pieces={giftPieces} nextBonus={!!giftCollection?.photoBonus}/>}
              {giftPages>0 && <GiftNoteArchive pages={giftPages} nextBonus={!!giftCollection?.noteBonus}/>}
              {!hasGiftKeepsakes&&<Text style={styles.objectText}>No collected gift keepsakes are available.</Text>}
            </>}
          </View>
          : notebookReady && drawerEntry ? <View style={styles.objectCard}>
            <View style={styles.drawerNoteHeader}>
              <Text accessibilityRole="header" style={styles.drawerHistoryTitle}>{drawerEntry.title}</Text>
              {control('Back to drawer',()=>setDrawerPage(null),false,undefined,'room-drawer-return')}
            </View>
            {!!notebookError && <Text style={styles.objectPaperText} accessibilityLiveRegion="polite">{notebookError}</Text>}
            {drawerRead
              ? <Text style={styles.objectPaperText}>“{drawerEntry.text}” — X</Text>
              : <>
                <FoldedRoomNote recipient={noteRecipient} />
                <Text style={styles.objectPaperText}>X kept this one folded. Open it, or put it back as it is.</Text>
                {control('Open folded note',()=>archiveNote(drawerEntry.id,true),false,undefined,'room-open-folded-note')}
              </>}
            {notebook.pages.filter(saved=>saved.id!==drawerEntry.id).map(saved=>{
              const other=roomNotePages.find(page=>page.id===saved.id);
              return other ? control(`Look at ${other.title}`,()=>setDrawerPage(other.id),false,saved.id) : null;
            })}
          </View> : <>
            {!notebookReady && notebookReadStatus()}
            {notebookReady && !!notebookError && <Text style={styles.objectText} accessibilityLiveRegion="polite">{notebookError}</Text>}
            {notebookReady && !notebook.pages.length && !notebookError &&
              <Text style={styles.objectText}>Notes X puts away will stay here.</Text>}
            {notebookReady && !!earlierDrawerNotes.length && <Text accessibilityRole="header" style={styles.objectText}>Earlier notes</Text>}
            {notebookReady && earlierDrawerNotes.map(saved=>{
              const page=roomNotePages.find(item=>item.id===saved.id);
              if(!page)return null;
              const status=saved.read?'Opened':'Folded';
              return <Pressable key={page.id} testID={'room-drawer-history-'+page.id} accessibilityRole="button"
                accessibilityLabel={`Inspect earlier note: ${page.title}, ${status.toLowerCase()}`}
                onPress={()=>setDrawerPage(page.id)} style={[styles.objectCard,styles.drawerHistoryRow]}>
                <Text style={styles.drawerHistoryTitle}>{page.title}</Text>
                <Text style={styles.drawerHistoryStatus}>{status}</Text>
              </Pressable>;
            })}
            {!photos.album.earned.length&&<View style={styles.objectCard}>
              <Text style={styles.objectTitle}>X’s photo album</Text>
              <Text style={styles.objectPaperText}>Photos are earned through level and trust, never bought.</Text>
              {control('View photo unlocks',()=>setPhotoAlbumOpen(true),false,undefined,'room-photo-unlocks')}
            </View>}
          </>}
      </ScrollView></View>}
    </View>}
    {open && !crossing && lettersOpen && <FutureLettersPanel ownerKey={noteKey.split('/')[0]}
      closeLabel={lettersFromDrawer?'Back to drawer':undefined} onClose={()=>setLettersOpen(false)}/>}
    </View>
    {crossingScene}
  </View>;
}

const styles=StyleSheet.create({
  root:{flex:1,minHeight:0,position:'relative',backgroundColor:worldPalette.dusk,overflow:'hidden'},
  crossingScene:{...StyleSheet.absoluteFill,zIndex:20},
  backgroundArt:{position:'absolute',top:0,left:0,width:crossingArtWidth,height:'100%'},
  top:{position:'absolute',zIndex:3,top:0,left:0,right:0,padding:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
  roomName:{alignItems:'center',backgroundColor:'rgba(13,24,31,0.84)',borderRadius:12,paddingHorizontal:16,paddingVertical:8},
  kicker:{color:'#d5c490',fontSize:9,fontWeight:'700',letterSpacing:2},
  name:{color:worldPalette.cream,fontSize:20,fontWeight:'700'},
  control:{ ...buttonArt.tile, paddingHorizontal:11,paddingVertical:5,minHeight:44,justifyContent:'center',alignSelf:'flex-start',
  },
  controlText:{ ...buttonArt.label, fontSize:13 },
  disabled:{opacity:0.65},
  hotspot:{position:'absolute',zIndex:2,alignItems:'center',justifyContent:'flex-end',minHeight:44,minWidth:44},
  hotspotPressed:{opacity:0.78,transform:[{scale:0.96}]},
  hotspotText:{color:worldPalette.cream,backgroundColor:'#202e37',paddingHorizontal:6,paddingVertical:2,fontSize:12,fontWeight:'700'},
  trophy:{position:'absolute',alignItems:'center',justifyContent:'flex-end'},
  trophyTarget:{position:'absolute',left:'50%',top:'50%',minWidth:44,minHeight:44,
    transform:[{translateX:-22},{translateY:-22}]},
  trophyFace:{width:'75%',height:'60%',borderLeftWidth:2,borderTopWidth:2,borderColor:'#efdcaa'},
  trophyStand:{width:'95%',height:'16%',backgroundColor:'#af8063'},
  // The sprite shadow is in every frame at the same pixel coordinate. Anchor that
  // baseline to the rug, not to a percentage of the chair's height.
  x:{position:'absolute',zIndex:2,...roomPoseLayout.rug,
    alignItems:'center',justifyContent:'center'},
  chairX:{position:'absolute',zIndex:2,...roomPoseLayout.chair,
    minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'},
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
  noteAction:{ ...buttonArt.tile, minHeight:44,paddingHorizontal:6,justifyContent:'center' },
  noteActionText:{ ...buttonArt.label },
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
  sulkX:{position:'absolute',zIndex:2,...roomPoseLayout.corner},
  planePaperHotspot:{position:'absolute',zIndex:5,left:'29.2%',top:'47.8%',width:'11.8%',height:'7.2%',minWidth:44,minHeight:44,
    alignItems:'center',justifyContent:'flex-start'},
  paperPosition:{position:'absolute',left:'31%',top:'53.5%',zIndex:1},
  // The lower edge rests on the upper shelf. Its larger touch target is independent of the art.
  giftEnvelope:{position:'absolute',left:'68%',top:'26.4%',marginLeft:-14,marginTop:-17,
    width:28,height:17,backgroundColor:'#e8c991',borderColor:'#806243',borderWidth:1,
    borderBottomWidth:2,borderRadius:2,overflow:'hidden'},
  giftFlap:{position:'absolute',left:-2,right:-2,top:-8,height:19,backgroundColor:'#f6e3b5',
    borderColor:'#b38d5d',borderWidth:1,borderBottomLeftRadius:13,borderBottomRightRadius:13},
  giftSeal:{position:'absolute',left:10,top:6,width:7,height:7,borderRadius:4,
    backgroundColor:'#9d5362',borderWidth:1,borderColor:'#6a3543'},
  giftHotspot:{position:'absolute',left:'68%',top:'26.4%',marginLeft:-22,marginTop:-31,
    width:44,height:44,zIndex:4,borderRadius:4},
  deskPaperSprite:{width:23,height:15,backgroundColor:'#f4e3c2',borderColor:'#978365',
    borderWidth:2,transform:[{rotate:'-13deg'}]},
  planePaperLabel:{position:'absolute',top:-16,width:64,textAlign:'center',backgroundColor:'#2d2725db',color:'#f1deb7',fontSize:11,
    fontWeight:'800',paddingHorizontal:4,paddingVertical:2,borderRadius:3},
  deskBookmark:{position:'absolute',zIndex:2,left:'21%',top:'53%',width:15,height:15,
    backgroundColor:'#d2a974',borderWidth:1,borderColor:'#624631',transform:[{rotate:'-14deg'}]},
  bookmarkRibbon:{position:'absolute',top:0,bottom:-4,width:4,left:5,backgroundColor:'#9e4a40'},
  timerBadge:{position:'absolute',zIndex:3,top:64,alignSelf:'center',paddingHorizontal:10,minHeight:44,
    justifyContent:'center',backgroundColor:'#28211de8',borderColor:'#927b5a',borderWidth:1,borderRadius:8},
  timerText:{color:'#f0e0ba',fontWeight:'800',fontVariant:['tabular-nums'],fontSize:14},
  quiet:{color:worldPalette.cream,backgroundColor:'rgba(31,27,21,0.92)',alignSelf:'center',paddingHorizontal:10,paddingVertical:5,borderRadius:4,fontSize:12},
  xSprite:{width:'100%',height:'100%'},
  windowFacing:{transform:[{scaleX:-1}]},
  bottom:{position:'absolute',zIndex:4,bottom:0,left:0,right:0,padding:10,gap:7},
  roomActions:{alignSelf:'stretch',gap:6,alignItems:'flex-end'},
  roomPrimaryRow:{flexDirection:'row',gap:7,justifyContent:'flex-end',alignItems:'center'},
  roomTools:{backgroundColor:'#202b33e9',borderColor:'#8e785c',borderWidth:1,
    borderRadius:10,paddingVertical:6,width:'100%'},
  roomToolsRow:{flexDirection:'row',flexWrap:'wrap',gap:6,paddingHorizontal:8,alignItems:'center'},
  hotspotMarker:{width:9,height:9,borderRadius:5,backgroundColor:'#e7d5a5c9',
    borderWidth:1,borderColor:'#4d4034'},
  footerScroller:{width:'100%',maxHeight:60,flexGrow:0},
  footer:{flexDirection:'row',alignItems:'center',justifyContent:'flex-start',gap:7,paddingHorizontal:2,paddingVertical:3},
  footerAction:{ ...buttonArt.tile, minHeight:44,justifyContent:'center',alignItems:'center',paddingHorizontal:4 },
  dialog:{backgroundColor:'#141f2bf7',borderWidth:1,borderColor:'#69767f',borderRadius:16,padding:12,gap:8},
  deskDialog:{padding:8,gap:5},
  dialogHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  subtitle:{color:worldPalette.cream,fontSize:18,fontWeight:'700'},
  dialogue:{color:'#f1e9d6',fontSize:15,lineHeight:22},
  collection:{maxHeight:145},
  zoomStage:{position:'absolute',top:0,right:0,bottom:0,left:0,overflow:'hidden',backgroundColor:worldPalette.dusk},
  zoomHeader:{position:'absolute',zIndex:5,top:0,left:0,right:0,minHeight:56,padding:10,
    flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:5},
  zoomDetails:{position:'absolute',bottom:0,left:0,right:0,maxHeight:'45%',backgroundColor:'#211b19ed',
    borderTopWidth:1,borderColor:'#91775a'},
  drawerOverviewDetails:{maxHeight:'100%'},
  zoomContent:{padding:12,gap:8},
  giftPacketContents:{gap:10},
  drawerHistoryRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  drawerNoteHeader:{flexDirection:'row',alignItems:'center',gap:8},
  drawerHistoryTitle:{flex:1,minWidth:0,color:'#36291f',fontWeight:'800',fontSize:15},
  drawerHistoryStatus:{color:'#4d392c',fontSize:12},
  keepsakeRow:{flexDirection:'row',alignItems:'center',gap:10},
  keepsakeArt:{width:33,height:33},
  objectCard:{padding:9,gap:5,minHeight:44,borderColor:'#8b7054',borderWidth:1,borderRadius:8,backgroundColor:'#e8d5af'},
  shelfJarTarget:{position:'absolute',width:44,height:44,marginLeft:-22,marginTop:-22},
  jarHotspot:{position:'absolute',left:'72.5%',top:'26.5%',width:'11%',height:'9%',minWidth:44,minHeight:44,zIndex:6},
  jarLabel:{...buttonArt.label,position:'absolute',top:-14,alignSelf:'center',backgroundColor:'#202e37',paddingHorizontal:4,paddingVertical:2,borderRadius:3,fontSize:11},
  objectTitle:{color:'#36291f',fontWeight:'800',fontSize:15},
  objectText:{color:'#f8ecd5',fontSize:14,lineHeight:20},
  objectPaperText:{color:'#3d2a23',fontSize:14,lineHeight:20},
  collectionContent:{flexDirection:'row',flexWrap:'wrap',gap:5},
});
