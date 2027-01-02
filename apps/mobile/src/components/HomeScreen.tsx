import {Fragment,useCallback,useEffect,useMemo,useRef,useState,type ComponentRef,type ReactNode} from 'react';
import StarlightIcon from './StarlightIcon';
import HomeQuestGlyph from './HomeQuestGlyph';
import BlueHourSkyline from './BlueHourSkyline';
import {BlueHourProgress} from './BlueHourMotion';
import {equippedPlayerIconSkin} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import {visualSemantics as meaning} from '../theme/visualSemantics';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {
  ActivityIndicator,
  type LayoutChangeEvent,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  selectHomeTasks,validPlayerProgressState,agendaTaskDisplayLabels,taskMissingPlanDetails,
  homePriorityState,formatProjectDate,type HomeCardDatePreview,type HomeScheduleSelection,type HomeWindowTarget,
  equippedPlayerTitle,
  equippedPlayerCharacter,
  equippedPlayerCompanion,
  taskClockNeedsReview,
  taskPlannedPhase,scopedUniqueWallTimeResolver,
  type HomeTaskItem,
  type PrayerOccurrenceItem,
} from '@foundation/core';
import type { BubbleMessage, UserStateData } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';
import { blueHourHome as blue } from '../theme/blueHourHome';
import PrayerStrip from './PrayerStrip';
import TrustMeter from './TrustMeter';
import XCompanion from './XCompanion';
import PlayerCharacterArt from './PlayerCharacterArt';
import PlayerCompanionArt from './PlayerCompanionArt';
import TaskPlannedBadge from './TaskPlannedBadge';

type HomeScreenProps = {
  notices?: ReactNode;
  displayName: string;
  userState: UserStateData | null;
  occurrences: HomeTaskItem[];
  savedWindow:HomeScheduleSelection;
  cardDate?:HomeCardDatePreview|null;
  onOpenCardDate?:(expected:HomeCardDatePreview)=>Promise<boolean>;
  prayerOccurrences: PrayerOccurrenceItem[];
  prayerTimeZone:string;
  selectedPrayerId?:string;
  prayerDayLocked: boolean;
  prayerEarlyAttempts: number;
  hasPrayerLocation: boolean;
  prayersEnabled: boolean;
  prayerSetupReady: boolean;
  now: Date;
  loading: boolean;
  busy: boolean;
  error: string | null;
  bubbles: BubbleMessage[];
  trustHistory: {current:number|null};
  isTaskLocked: (taskId: string) => boolean;
  getTaskLockRemainingMs: (taskId: string) => number;
  onClearError: () => void;
  onRefresh: () => void;
  onToggleTask: (task: HomeTaskItem) => void;
  onTogglePrayer: (item: PrayerOccurrenceItem) => void;
  onOpenAgenda: () => void;
  onOpenTimeline: (target:HomeWindowTarget) => Promise<boolean>;
  onOpenChat: () => void;
  onOpenCards: () => void;
  onOpenHelp: () => void;
  onOpenMedication: () => void;
  onOpenProgress:()=>void;
  onOpenPlayer?:()=>void;
  onOpenFocusEarn?:()=>void;
  onOpenGift: () => void;
  onOpenShop: () => void;
  onOpenRoom: () => void;
  onOpenAchievements: () => void;
  onOpenPromises: () => void;
  onOpenAddTask: () => void;
  onOpenSettings: () => void;
  onOpenDev: () => void;
  onOpenPrayerLocation:()=>void;
  onOpenPrayerHistory?:()=>void;
  onPokeX?: () => void;
  onDismissBubbles: () => void;
  onOpenMorningCheckIn?:()=>void;
};

const PRIMARY_DESTINATIONS = [
  {id:'agenda',label:'Agenda',short:'Agenda'},
  {id:'chat',label:'Chat with X',short:'Chat'},
  {id:'x_room',label:"X's room",short:'Room'},
] as const;

const SECONDARY_GROUPS = [
  {title:'Plan & care',items:[
    {id:'cards',label:'Cards'},
    {id:'focus',label:'Focus & earn'},
    {id:'promises',label:'Promises'},
    {id:'medications',label:'Health log'},
    {id:'progress',label:'Progress journal'},
  ]},
  {title:'Collections & extras',items:[
    {id:'daily_gift',label:'Daily gift'},
    {id:'shop',label:'Shop'},
    {id:'achievements',label:'Achievements'},
    {id:'help',label:'Help'},
  ]},
] as const;

const destinationTones={
  cards:'plan',focus:'pending',promises:'muted',medications:'care',progress:'done',
  daily_gift:'prayer',shop:'muted',achievements:'pending',help:'plan'
} as const;
function formatScheduleLabel(scheduleTime?: string | null): string | null {
  if (!scheduleTime) return null;
  return scheduleTime.slice(0, 5);
}

function formatLockRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

const SHOW_DEV_TOOLS = process.env.EXPO_PUBLIC_DEV_TOOLS === 'true';

export default function HomeScreen({
  notices,displayName,
  userState,
  occurrences,savedWindow,cardDate,onOpenCardDate,
  prayerOccurrences,
  prayerTimeZone,
  selectedPrayerId,
  prayerDayLocked,
  prayerEarlyAttempts,
  hasPrayerLocation,
  prayersEnabled,
  prayerSetupReady,
  now,
  loading,
  busy,
  error,
  bubbles,
  trustHistory,
  isTaskLocked,
  getTaskLockRemainingMs,
  onClearError,
  onRefresh,
  onToggleTask,
  onTogglePrayer,
  onOpenAgenda,onOpenTimeline,
  onOpenChat,
  onOpenCards,
  onOpenHelp,
  onOpenMedication,onOpenProgress,onOpenPlayer,onOpenFocusEarn,
  onOpenGift,
  onOpenShop,
  onOpenRoom,
  onOpenAchievements,
  onOpenPromises,
  onOpenAddTask,
  onOpenSettings,
  onOpenDev,onOpenPrayerLocation,onOpenPrayerHistory,
  onPokeX,
  onDismissBubbles,onOpenMorningCheckIn,
}: HomeScreenProps) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);
  const compact=useWindowDimensions().width<360;
  const resolvePlanClock=useMemo(()=>scopedUniqueWallTimeResolver(),[occurrences,prayerTimeZone]);
  // A late title, Trust badge, task list or prayer row can move a destination
  // during a real touch. Reserve each preceding section's measured height
  // until the gesture resolves while keeping the live data in those sections.
  const headerHeight=useRef(0);
  const precedingHeight=useRef(0);
  const contentRef=useRef<ComponentRef<typeof ScrollView>>(null);
  const shortcutOffset=useRef<number|null>(null);
  const firstShortcut=useRef<ComponentRef<typeof Pressable>>(null);
  const goToShortcuts=useCallback(()=>{
    // Use the current web geometry after any late hydration, and the native
    // content-relative layout if running as an installed app.
    const content=Platform.OS==='web'&&typeof document!=='undefined'?document.querySelector<HTMLElement>('[data-testid="home-content"]'):null;
    const target=content?.querySelector<HTMLElement>('[data-testid="home-shortcuts"]');
    const y=content&&target?content.scrollTop+target.getBoundingClientRect().top-content.getBoundingClientRect().top:shortcutOffset.current;
    if(y===null)return;
    contentRef.current?.scrollTo({y:Math.max(0,y),animated:false});
    // After keyboard activation continue at the first actual destination,
    // rather than leaving focus on the now off-screen header button.
    if(Platform.OS==='web')requestAnimationFrame(()=>{
      (firstShortcut.current as unknown as {focus?:(options?:{preventScroll?:boolean})=>void}|null)?.focus?.({preventScroll:true});
    });
  },[]);
  const releaseTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const [heldLayout,setHeldLayout]=useState<{header:number;today:number}|null>(null);
  const measureHeader=useCallback((event:LayoutChangeEvent)=>{
    headerHeight.current=event.nativeEvent.layout.height;
  },[]);
  const measurePreceding=useCallback((event:LayoutChangeEvent)=>{
    precedingHeight.current=event.nativeEvent.layout.height;
  },[]);
  const holdDestinations=useCallback(()=>{
    if(releaseTimer.current!==null){clearTimeout(releaseTimer.current);releaseTimer.current=null;}
    // onLayout is asynchronous on web. At a genuine touch, use the
    // actual layout boxes in that frame, not a measurement from the
    // preceding loading state. A stale measured height can itself move
    // Health log under the finger onto Progress journal before click.
    const live=(id:string,fallback:number)=>Platform.OS==='web'&&typeof document!=='undefined'
      ?document.querySelector('[data-testid="home-blue-hour"] [data-testid="'+id+'"]')?.getBoundingClientRect().height??fallback:fallback;
    const header=live('home-header-flow',headerHeight.current),today=live('home-today-flow',precedingHeight.current);
    if(header>0&&today>0)setHeldLayout(current=>current??{header,today});
  },[]);
  const finishDestinations=useCallback(()=>{
    if(releaseTimer.current!==null){clearTimeout(releaseTimer.current);releaseTimer.current=null;}
    setHeldLayout(null);
  },[]);
  const releaseDestinations=useCallback(()=>{
    if(releaseTimer.current!==null)clearTimeout(releaseTimer.current);
    // On web the click that resolves a touch may arrive after touchend
    // (and after a frame). Keep the geometry until onPress itself; only
    // an abandoned gesture uses this bounded cleanup fallback.
    releaseTimer.current=setTimeout(finishDestinations,500);
  },[finishDestinations]);
  useEffect(()=>()=>{if(releaseTimer.current!==null)clearTimeout(releaseTimer.current);},[]);


  const [cardDateOpening,setCardDateOpening]=useState(false),[cardDateNotice,setCardDateNotice]=useState('');
  const cardDateLock=useRef(false);
  const openCardDate=async()=>{
    if(!cardDate||!onOpenCardDate||cardDateLock.current||busy)return;
    const expected=cardDate;cardDateLock.current=true;setCardDateOpening(true);setCardDateNotice('');
    try{
      if(!await onOpenCardDate(expected))setCardDateNotice('Saved cards changed or could not be checked. Open Cards to review them.');
    }catch{setCardDateNotice('Could not open that saved date. Open Cards to review it.');}
    finally{cardDateLock.current=false;setCardDateOpening(false);finishDestinations();}
  };
  const homeTasks = selectHomeTasks(occurrences, now, 5);
  // Match Agenda's full-day, ID-stable labels even if only one of the
  // duplicate entries makes it into this five-row preview.
  const taskLabels=useMemo(()=>agendaTaskDisplayLabels(occurrences),[occurrences]);
  const densePreview=occurrences.length>homeTasks.length&&homeTasks.length>0;
  const schedule=savedWindow.preview;
  const [windowOpening,setWindowOpening]=useState(false),[windowNotice,setWindowNotice]=useState('');
  const windowLock=useRef(false);
  const openWindow=async()=>{
    if(!savedWindow.target||windowLock.current||busy)return;
    windowLock.current=true;setWindowOpening(true);setWindowNotice('');
    try{if(!await onOpenTimeline(savedWindow.target))setWindowNotice('Saved time changed or could not be checked. Open Agenda to review it.');}
    catch{setWindowNotice('Could not open that saved window. Open Agenda to review it.');}
    finally{windowLock.current=false;setWindowOpening(false);}
  };
  const activeProtected=schedule.kind==='active';
  const scheduleKnown=schedule.kind!=='unverified';
  const priority=homePriorityState(homeTasks,now,{planning:activeProtected?'protected':scheduleKnown?'ready':'unverified',
    lockedTaskIds:homeTasks.filter(task=>isTaskLocked(task.task_id)).map(task=>task.task_id),
    clockNeedsReview:task=>taskPlannedPhase(task,now,prayerTimeZone,resolvePlanClock)==='review'});
  const totalCount = occurrences.length;
  const completedCount=occurrences.filter(task=>task.status==='done').length;
  const actionableCount=occurrences.filter(task=>task.status==='pending'||task.status==='done').length;
  const destinations={
    agenda:onOpenAgenda,chat:onOpenChat,x_room:onOpenRoom,cards:onOpenCards,focus:onOpenFocusEarn,
    promises:onOpenPromises,medications:onOpenMedication,progress:onOpenProgress,daily_gift:onOpenGift,
    shop:onOpenShop,achievements:onOpenAchievements,help:onOpenHelp,
  };
  const prayerStrip=prayersEnabled?<PrayerStrip
    busy={busy} dayLocked={prayerDayLocked} earlyAttempts={prayerEarlyAttempts}
    hasLocation={hasPrayerLocation} locationReady={prayerSetupReady} now={now} onOpenLocation={onOpenPrayerLocation} onOpenHistory={onOpenPrayerHistory}
    onTogglePrayer={onTogglePrayer} prayers={prayerOccurrences} timeZone={prayerTimeZone}
    selectedPrayerId={selectedPrayerId}/>:null;
  const progression=validPlayerProgressState(userState)?userState:null;
  const companion=equippedPlayerCompanion(progression?.equipped_companion,progression?.title_level_reached);
  const character=equippedPlayerCharacter(progression?.equipped_character,progression?.title_level_reached,progression?.player_look_owned);
  const starIcons=!!equippedPlayerIconSkin(progression?.equipped_icon_skin,progression?.title_level_reached,progression?.player_style_owned);
  const playerTitle = equippedPlayerTitle(progression?.equipped_title,progression?.title_level_reached);

  const agendaPreviewLink=(dense:boolean)=><Pressable
    testID={dense?'home-dense-agenda-link':undefined}
    accessibilityRole="button" accessibilityLabel={`See all in Agenda (${totalCount}) →`}
    onPress={onOpenAgenda}
    style={({pressed})=>[styles.agendaLink,dense&&styles.denseAgendaLink,pressed&&buttonArt.pressed]}>
    <Text style={[styles.agendaLinkText,dense&&styles.denseAgendaLinkText]}>
      {dense?`All ${totalCount} in Agenda →`:`See all in Agenda (${totalCount}) →`}
    </Text>
  </Pressable>;
  const previewNavigation=()=> <View style={styles.previewNavigation} testID="home-preview-navigation">
    <View style={styles.previewCopy}>
      <Text style={styles.previewCaption}>{priority.kind==='priority'?'More from today':'Today’s preview'}</Text>
      <Text style={styles.previewCount}>{homeTasks.length} of {totalCount} entries shown</Text>
    </View>
    {agendaPreviewLink(true)}
  </View>;

  return (
    <View style={styles.root} testID="home-blue-hour">
      <BlueHourSkyline style={styles.skyline}/>
      <View testID="home-header-flow" onLayout={measureHeader} style={heldLayout&&{height:heldLayout.header,overflow:'hidden'}}>
        {/* Top Bar: User name + Level badge (top left), XP & Coins + Sign out */}
        <View style={styles.topBar}>
          <View style={styles.identityBlock}>
            <Pressable
              accessibilityHint={SHOW_DEV_TOOLS ? 'Long press to open developer screen' : undefined}
              accessibilityRole="button" accessibilityLabel="Open player profile"
              onPress={onOpenPlayer??onOpenProgress}
              onLongPress={SHOW_DEV_TOOLS ? onOpenDev : undefined}
              style={styles.levelBadge}
            >
              {character&&<View testID="home-player-character"><PlayerCharacterArt character={character} scale={2}/></View>}
              <Text style={styles.levelBadgeText}>Lv.{progression?.level ?? '—'}</Text>
            </Pressable>
            <View style={styles.nameColumn}>
              <Text numberOfLines={1} style={styles.userName}>
                {displayName}
              </Text>
              {(playerTitle||companion)&&<View style={styles.identityExtras}>
                {playerTitle&&<Text style={styles.playerTitle} numberOfLines={1}>{playerTitle.name}</Text>}
                {companion&&<View testID="home-study-companion" accessible accessibilityLabel={"Study companion: "+companion.name} style={styles.companionRow}><PlayerCompanionArt id={companion.id} scale={1}/><Text style={styles.companionLabel} numberOfLines={1}>{companion.name}</Text></View>}
              </View>}
              <View style={styles.statsRow}>
                <View style={styles.xpPill}>
                  <HomeQuestGlyph id="xp" size={14}/>
                  <Text style={styles.xpPillText}>{progression?.xp_total ?? '—'} XP</Text>
                </View>
                <View style={styles.coinPill}>
                  <HomeQuestGlyph id="coin" size={14}/>
                  <Text style={styles.coinPillText}>{progression?.coins ?? '—'} Coins</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {SHOW_DEV_TOOLS && (
              <Pressable
                accessibilityRole="button"
                onPress={onOpenDev}
                style={[styles.signOutBtn, { borderColor: '#b04e34', backgroundColor: 'rgba(176, 78, 52, 0.16)' }]}
              >
                <Text style={[styles.signOutText, { color: '#ffad96' }]}>Dev</Text>
              </Pressable>
            )}
            <Pressable accessibilityRole="button" onPress={onOpenSettings} style={styles.signOutBtn}>
              <Text style={styles.signOutText}>Settings</Text>
            </Pressable>
          </View>
        </View>

        {/* Visible Error Banner */}
        {!!error && (
          <View style={styles.errorBanner}>
            <Text accessibilityLiveRegion="polite" style={styles.errorText}>
              {error}
            </Text>
            <Pressable accessibilityRole="button" onPress={onClearError} style={styles.errorDismiss}>
              <Text style={styles.errorDismissText}>✕</Text>
            </Pressable>
          </View>
        )}

        {!progression&&<Text accessibilityLiveRegion="polite" testID="home-progression-unavailable" style={styles.progressionNotice}>{loading?'Checking saved progression…':'Progression unavailable. Refresh to check your saved balance.'}</Text>}
        {/* M8a Plain Streak & Trust Bar (number + tier name, no animation) */}
        <TrustMeter
          level={progression?.level ?? null}
          history={trustHistory}
          streakBest={progression?.streak_best ?? null}
          streakCurrent={progression?.streak_current ?? null}
          trust={progression?.trust ?? null}
        />
      </View>

      {/* One reading order: today's work, prayer care, then secondary destinations. */}
      <ScrollView ref={contentRef} testID="home-content" style={styles.mainBody} contentContainerStyle={styles.content}
        showsVerticalScrollIndicator keyboardShouldPersistTaps="handled">
        <View testID="home-today-flow" onLayout={measurePreceding}
          style={[styles.todayFlow,heldLayout&&{height:heldLayout.today,overflow:'hidden'}]}>
        {!!selectedPrayerId&&prayerStrip}
        {notices}
          <View style={styles.taskCard} testID="home-task-paper">
            <View style={styles.cardHeader}>
              <View style={styles.todayEmblem}><HomeQuestGlyph id="agenda"/></View>
              <View style={styles.cardTitleBlock}>
                <Text accessibilityRole="header" style={styles.cardTitle}>Today</Text>
                {!loading&&actionableCount>0&&<Text style={styles.cardMeta} accessibilityLiveRegion="polite">{completedCount} of {actionableCount} done</Text>}
              </View>
              <View style={styles.todayActions}>
                <Pressable accessibilityRole="button" accessibilityLabel="Home shortcuts" accessibilityHint="Scroll to planning, care and collections" onPress={goToShortcuts} style={({pressed})=>[styles.shortcutsBtn,pressed&&buttonArt.pressed]}>
                  <Text style={styles.shortcutsText}>Shortcuts ↓</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={onRefresh} style={styles.refreshBtn}>
                  <Text style={styles.refreshText}>Refresh</Text>
                </Pressable>
              </View>
            </View>

            {!loading&&actionableCount>0&&<BlueHourProgress count={completedCount} total={actionableCount} fillTestID="home-progress-fill"/>}
            {(schedule.kind==='active'||schedule.kind==='upcoming')&&<Pressable
              testID="home-saved-window" accessibilityRole="button" accessibilityLabel={savedWindow.target?.source==='private'?'Open private reminders':"Open today's timeline"}
              accessibilityHint={savedWindow.target?.source==='private'?undefined:'Open the selected saved window in Agenda'}
              disabled={windowOpening||busy} accessibilityState={{disabled:windowOpening||busy}} onPress={()=>void openWindow()} style={({pressed})=>[styles.savedWindow,schedule.kind==='active'?styles.savedActive:styles.savedUpcoming,pressed&&buttonArt.pressed]}>
              <View style={styles.savedEmblem}><HomeQuestGlyph id={schedule.label==='Study'?'cards':'rest'} size={28}/></View>
              <View style={styles.savedCopy}>
                <Text style={[styles.savedTitle,{color:schedule.kind==='active'?meaning.care.ink:meaning.plan.ink}]}>{schedule.kind==='active'?(schedule.label==='Study'?'Study time set aside':'Time set aside'):'Next saved window'}</Text>
                <Text style={[styles.savedDetail,{color:schedule.kind==='active'?meaning.care.ink:meaning.plan.ink}]}>{schedule.label}{schedule.title?' · '+schedule.title:''}{schedule.clock?' · '+schedule.clock:''}{schedule.overlaps?' · '+schedule.overlaps+' more active':''}</Text>
              </View>
              <Text accessible={false} importantForAccessibility="no" style={styles.savedChevron}>›</Text>
            </Pressable>}
            {!!windowNotice&&<Text accessibilityRole="alert" style={styles.attentionCopy}>{windowNotice}</Text>}
            {loading ? (
              <View style={styles.stateBox}>
                <ActivityIndicator color={theme.colors.primary} />
                <Text style={styles.stateText}>Loading tasks…</Text>
              </View>
            ) : homeTasks.length === 0 ? (
              <View style={[styles.stateBox,styles.quietState,styles.restPanel]}>
                <View style={styles.restEmblem}><HomeQuestGlyph id="rest"/></View>
                <View style={styles.restCopy}><Text style={styles.emptyTitle}>No tasks today</Text>
                <Text style={styles.quietCopy}>{!scheduleKnown?'Schedule not verified. Check Agenda before choosing work.':activeProtected?'Keep this saved window free.':schedule.kind==='upcoming'?'Keep your saved window in mind.':cardDate?cardDate.source==='check-in'?'Your saved card below has an optional X check-in. No Agenda task is added automatically.':cardDate.source==='roadmap'?'You have a personal roadmap target below, not a booked task.':'Your saved card below has a deadline. No Agenda task is added automatically.':'A little breathing room. Add a task only if you need to.'}</Text></View>
              </View>
            ) : (
              <View style={styles.taskList}>
                {priority.kind==='settled'&&<View style={[styles.contextBanner,styles.quietState]}><Text style={styles.emptyTitle}>No pending tasks</Text><Text style={styles.quietCopy}>{completedCount?'Recent items stay below. Undo a completion if needed.':'Skipped items stay in history. Review them in Agenda if needed.'}</Text></View>}
                {priority.kind==='clock'&&<View style={[styles.contextBanner,styles.attentionState]}><Text style={styles.attentionTitle}>Check the first task’s time</Text><Text style={styles.attentionCopy}>Review the saved clock in Agenda before treating it as due.</Text></View>}
                {priority.kind==='locked'&&<View style={[styles.contextBanner,styles.attentionState]}><Text style={styles.attentionTitle}>First task is temporarily locked</Text><Text style={styles.attentionCopy}>You can view the list while the lock clears.</Text></View>}
                {priority.kind==='unverified'&&<View style={[styles.contextBanner,styles.attentionState]}><Text style={styles.attentionTitle}>Schedule not verified</Text><Text style={styles.attentionCopy}>Open Agenda to review your plan. Nothing is suggested automatically.</Text></View>}
                {homeTasks.map((task,index) => {
                  const locked = isTaskLocked(task.task_id);
                  const lockRemainingMs = locked ? getTaskLockRemainingMs(task.task_id) : 0;
                  const isDone = task.status === 'done',isPending=task.status==='pending',isSkipped=task.status==='skipped';
                  const isPrimary=priority.kind==='priority'&&priority.id===task.id;
                  const displayTitle=taskLabels.get(task.id)??task.title;
                  const duplicate=displayTitle!==task.title;
                  const hasEstimate=!taskMissingPlanDetails(task).duration;
                  const phase=loading||error?null:taskPlannedPhase(task,now,prayerTimeZone,resolvePlanClock);
                  const timeLabel = taskClockNeedsReview(task)?'Time needs review · no alarm':phase==='review'?'Check saved time':formatScheduleLabel(task.schedule_time);

                  return (
                    <Fragment key={task.id}>
                    {densePreview&&index===(priority.kind==='priority'?1:0)&&previewNavigation()}
                    <Pressable
                      testID={isPrimary?'home-priority-task':undefined}
                      accessibilityRole="checkbox" aria-checked={isDone}
                      accessibilityState={{ checked: isDone, disabled: busy || task.status === 'skipped' }}
                      disabled={busy || task.status === 'skipped'}
                      onPress={() => onToggleTask(task)}
                      style={({ pressed }) => [
                        styles.taskRow,
                        isDone && styles.taskRowDone,
                        isSkipped && styles.taskRowSkipped,
                        isPrimary && styles.taskRowPriority,
                        locked && styles.taskRowLocked,
                        pressed && buttonArt.pressed,
                      ]}
                    >
                      <View style={[styles.checkCircle,isDone&&styles.checkCircleDone,isSkipped&&styles.checkCircleSkipped]}>
                        {isDone&&<Text style={styles.checkMark}>✓</Text>}
                        {isSkipped&&<Text accessible={false} style={styles.skipMark}>—</Text>}
                      </View>
                      <View style={styles.taskInfo}>
                        {isPrimary&&<Text style={styles.priorityKicker}>First on your list</Text>}
                        <Text
                          style={[styles.taskTitle, isDone && styles.taskTitleDone]}
                        >
                          {displayTitle}
                        </Text>
                        <View style={styles.metaRow}>
                          <TaskPlannedBadge phase={phase}/>
                          {isPending&&task.important && <Text style={styles.urgentTag}>Urgent</Text>}
                          {isSkipped&&<Text style={styles.skippedTag}>Skipped</Text>}
                          {!!timeLabel && <Text style={styles.metaText}>{timeLabel}</Text>}
                          {duplicate&&<Text style={styles.metaText}>Effort {task.effort}</Text>}
                          {hasEstimate&&<Text style={styles.metaText}>{task.duration_min} min</Text>}
                          {duplicate&&!hasEstimate&&<Text style={styles.metaText}>No estimate</Text>}
                          {locked && (
                            <Text style={styles.lockedTag}>
                              Locked · {formatLockRemaining(lockRemainingMs)}
                            </Text>
                          )}
                          {isDone && (
                            <Text style={styles.rewardText}>
                              {task.xp_awarded===0&&task.coins_awarded===0?'Done · Progress recorded':`+${task.xp_awarded} XP · +${task.coins_awarded}c`}
                            </Text>
                          )}
                        </View>
                      </View>
                    </Pressable>
                    </Fragment>
                  );
                })}
              </View>
            )}

            {totalCount>0&&!densePreview&&agendaPreviewLink(false)}
            {!!cardDate&&!!onOpenCardDate&&<Pressable testID={cardDate.source==='deadline'?'home-card-deadline':cardDate.source==='check-in'?'home-card-checkin':'home-card-roadmap'} accessibilityRole="button"
              accessibilityLabel={cardDate.source==='roadmap'?'Open saved roadmap target: '+cardDate.target.stepTitle+' · '+cardDate.title:(cardDate.source==='deadline'?'Open saved deadline: ':'Open saved X check-in: ')+cardDate.title}
              accessibilityHint={cardDate.source==='roadmap'?'Personal target · '+formatProjectDate(cardDate.target.day)+' · '+(cardDate.target.waiting?'Waiting for prerequisites':'Ready')+' · No time reserved':(cardDate.kind==='exam'?'Exam':'Project')+' · '+(cardDate.source==='deadline'?formatProjectDate(cardDate.dueDate)+(cardDate.checkInToday?' · X check-in today':''):'Optional follow-up · '+formatProjectDate(cardDate.checkInOn))}
              accessibilityState={{disabled:busy||cardDateOpening}} disabled={busy||cardDateOpening} onPress={()=>void openCardDate()}
              onPressIn={holdDestinations} onPressOut={releaseDestinations} onTouchStart={holdDestinations} onTouchEnd={releaseDestinations} onTouchCancel={finishDestinations}
              style={({pressed})=>[styles.savedWindow,cardDate.source==='deadline'?styles.deadlineWindow:cardDate.source==='roadmap'?(cardDate.target.waiting?styles.deadlineWindow:styles.roadmapWindow):styles.checkinWindow,pressed&&buttonArt.pressed]}>
              <View style={styles.savedEmblem}><HomeQuestGlyph id="cards" size={28}/></View>
              <View style={styles.savedCopy}>
                {cardDate.source==='roadmap'?<>
                  <Text style={[styles.deadlineLabel,!cardDate.target.waiting&&styles.roadmapInk]}>Roadmap target · Today</Text>
                  <Text numberOfLines={2} style={[styles.deadlineTitle,!cardDate.target.waiting&&styles.roadmapInk]}>{cardDate.target.stepTitle}</Text>
                  <Text style={[styles.deadlineDate,!cardDate.target.waiting&&styles.roadmapInk]}>{cardDate.title}</Text>
                  <Text style={[styles.deadlineDate,!cardDate.target.waiting&&styles.roadmapInk]}>{cardDate.target.waiting?'Waiting for prerequisites':'Ready'}{cardDate.target.minutes!==null?' · '+cardDate.target.minutes+' min estimate':''}</Text>
                  <Text style={[styles.deadlineDate,!cardDate.target.waiting&&styles.roadmapInk]}>Personal target · No time reserved{cardDate.otherTargets?' · '+cardDate.otherTargets+' other target'+(cardDate.otherTargets===1?'':'s')+' today':''}</Text>
                </>:<>
                  <Text style={[styles.deadlineLabel,cardDate.source==='check-in'&&styles.checkinInk]}>{cardDate.kind==='exam'?'Exam':'Project'} · {cardDate.source==='check-in'?'X check-in today':cardDate.days===0?'Due today':cardDate.days===1?'Tomorrow':cardDate.days<0?'Date passed':'In '+cardDate.days+' days'}</Text>
                  <Text numberOfLines={2} style={[styles.deadlineTitle,cardDate.source==='check-in'&&styles.checkinInk]}>{cardDate.title}</Text>
                  <Text style={[styles.deadlineDate,cardDate.source==='check-in'&&styles.checkinInk]}>{cardDate.source==='deadline'?formatProjectDate(cardDate.dueDate):'Optional follow-up · '+formatProjectDate(cardDate.checkInOn)}{cardDate.otherCount?' · '+cardDate.otherCount+' other saved '+(cardDate.countKind==='cards'?'card':'date')+(cardDate.otherCount===1?'':'s'):''}</Text>
                  {cardDate.source==='deadline'&&cardDate.checkInToday&&<Text style={styles.deadlineDate}>X check-in today</Text>}
                  {cardDate.source==='check-in'&&!!cardDate.nearbyDeadline&&<Text style={[styles.deadlineDate,styles.checkinInk]}>Deadline · {formatProjectDate(cardDate.nearbyDeadline)}</Text>}
                  {!!cardDate.todayTargetCount&&<Text style={[styles.deadlineDate,cardDate.source==='check-in'&&styles.checkinInk]}>{cardDate.todayTargetCount} roadmap target{cardDate.todayTargetCount===1?'':'s'} today in Cards</Text>}
                </>}
              </View>
              {cardDateOpening?<ActivityIndicator color={cardDate.source==='deadline'?meaning.pending.ink:cardDate.source==='roadmap'?(cardDate.target.waiting?meaning.pending.ink:meaning.care.ink):meaning.plan.ink}/>:<Text accessible={false} importantForAccessibility="no" style={styles.savedChevron}>›</Text>}
            </Pressable>}
            {!!cardDateNotice&&<Text accessibilityLiveRegion="polite" style={styles.attentionCopy}>{cardDateNotice}</Text>}
          </View>
        {!selectedPrayerId&&prayerStrip}
        </View>
        {SECONDARY_GROUPS.map((group,index)=><View key={group.title} testID={index===0?"home-shortcuts":undefined} onLayout={index===0?event=>{shortcutOffset.current=event.nativeEvent.layout.y;}:undefined} style={styles.destinationGroup}>
          <View style={styles.groupHeadingRow}><Text accessibilityRole="header" style={styles.groupHeading}>{group.title}</Text><View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.groupRule}/></View>
          <View style={styles.destinationGrid}>
            {group.items.filter(item=>!!destinations[item.id]).map(item=><Pressable key={item.id}
              ref={item.id==='cards'?firstShortcut:undefined} accessibilityRole="button" accessibilityLabel={item.label}
              onPress={()=>{destinations[item.id]?.();finishDestinations();}} onPressIn={holdDestinations} onPressOut={releaseDestinations}
              onTouchStart={holdDestinations} onTouchEnd={releaseDestinations} onTouchCancel={finishDestinations}
              style={({pressed})=>[styles.destinationTile,compact&&styles.destinationTileCompact,{backgroundColor:meaning[destinationTones[item.id]].surface,borderColor:meaning[destinationTones[item.id]].border},pressed&&buttonArt.pressed]}>
              <View style={[styles.destinationEmblem,compact&&styles.destinationEmblemCompact,{borderColor:meaning[destinationTones[item.id]].border}]}>{starIcons?<StarlightIcon id={item.id} scale={3} color={meaning[destinationTones[item.id]].ink}/>:<HomeQuestGlyph id={item.id}/>}</View>
              <Text style={[styles.destinationLabel,compact&&styles.destinationLabelCompact,{color:meaning[destinationTones[item.id]].ink}]}>{item.label}</Text>
            </Pressable>)}
          </View>
        </View>)}
      </ScrollView>

      {/* This is a real layout row, not an overlay. X stays reachable when today's list is long. */}
      <XCompanion homeBlueHour placement="inline" bubbles={bubbles} onReviewToday={onOpenAgenda}
        onDismissBubbles={onDismissBubbles} onOpenMorningCheckIn={onOpenMorningCheckIn} onPoke={onPokeX}/>
      {/* Persistent destinations for the three most frequent activities and one creation action. */}
      <View testID="home-primary-dock" style={styles.bottomBar}>
        <View style={styles.bottomLinks}>
          {PRIMARY_DESTINATIONS.map(item=><Pressable key={item.id} accessibilityRole="button"
            accessibilityLabel={item.label} onPress={destinations[item.id]}
            style={({pressed})=>[styles.dockItem,pressed&&buttonArt.pressed]}>
            {starIcons?<StarlightIcon id={item.id} dock scale={3}/>:<HomeQuestGlyph id={item.id}/>}
            <Text numberOfLines={1} style={styles.railLabel}>{item.short}</Text>
          </Pressable>)}
        </View>
        <Pressable
          accessibilityLabel="Add task"
          accessibilityRole="button"
          disabled={busy}
          onPress={onOpenAddTask}
          style={({ pressed }) => [
            styles.addButton,
            busy && styles.disabled,
            pressed && buttonArt.pressed,
          ]}
        >
          <Text style={styles.addButtonPlus}>+</Text>
          <Text style={styles.addButtonLabel}>Task</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    backgroundColor: blue.night,
  },
  skyline: {
    position: 'absolute',
    bottom: theme.layout.bottomBarHeight,
    width: '100%',
    height: '39%',
    maxHeight: 235,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: theme.spacing.md,
    marginTop: theme.spacing.sm,
    marginBottom: theme.spacing.xs,
    paddingHorizontal: 9,
    paddingVertical: 5,
    backgroundColor:blue.tile,
    borderColor:blue.tileBorder,borderWidth:1,borderBottomWidth:2,borderRadius:10,
    gap: theme.spacing.sm,
  },
  identityBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  levelBadge: {
    backgroundColor: blue.shadow,
    borderColor:blue.tileBorder,borderWidth:1,borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    minWidth: 52,minHeight:44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelBadgeText: {
    color: blue.cream,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.bold,
  },
  identityExtras:{flexDirection:"row",alignItems:"center",gap:5,minWidth:0},companionRow:{flexDirection:"row",alignItems:"center",gap:2,flexShrink:0},companionLabel:{fontSize:10,color:"#e6c992",fontWeight:"700"},
  playerTitle: {color: '#e6c992',fontSize:11,fontWeight:'700',flexShrink:1},
  nameColumn: {
    flex: 1,
    gap: theme.spacing.xxs,
  },
  userName: {
    color: blue.cream,
    fontSize: theme.typography.size.lg,
    fontWeight: theme.typography.weight.bold,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',flexWrap:'wrap',
    gap: theme.spacing.xxs,
  },
  xpPill: {
    backgroundColor: meaning.muted.surface,
    flexDirection:'row',alignItems:'center',gap:3,
    borderRadius: theme.radii.pill,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
  },
  xpPillText: {
    color: meaning.muted.ink,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
  },
  coinPill: {
    backgroundColor: meaning.prayer.surface,
    flexDirection:'row',alignItems:'center',gap:3,
    borderRadius: theme.radii.pill,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
  },
  coinPillText: {
    color: meaning.prayer.ink,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
  },
  signOutBtn: {
    ...buttonArt.tile,
    minHeight:44, minWidth:56, alignItems:'center', justifyContent:'center',
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.xxs,
  },
  signOutText: {
    color: blue.cream,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  progressionNotice:{marginHorizontal:theme.spacing.md,marginBottom:theme.spacing.xs,color:blue.cream,fontSize:11,lineHeight:16},
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.xs,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    backgroundColor: theme.colors.errorBg,
    borderColor: theme.colors.errorBorder,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    gap: theme.spacing.xs,
  },
  errorText: {
    flex: 1,
    color: theme.colors.errorText,
    fontSize: theme.typography.size.sm,
  },
  errorDismiss: {
    padding: theme.spacing.xxs,
  },
  errorDismissText: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
  },
  mainBody: {flex:1,minHeight:0},
  content:{paddingHorizontal:theme.spacing.md,paddingTop:4,paddingBottom:theme.spacing.md,gap:theme.spacing.sm},
  todayFlow:{gap:theme.spacing.sm,flexShrink:0},
  taskCard: {
    backgroundColor: blue.paper,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderBottomWidth: 3,
    borderColor: blue.paperBorder,
    padding: 10,
    gap: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',gap:9,
  },
  todayEmblem:{width:40,height:40,borderRadius:8,backgroundColor:meaning.plan.surface,borderWidth:1,borderColor:meaning.plan.border,alignItems:'center',justifyContent:'center'},
  cardTitleBlock:{flex:1,gap:2,minWidth:0},
  cardMeta:{fontSize:12,color:blue.secondary},
  cardTitle: {
    color: blue.ink,
    fontSize: 23,
    fontWeight: theme.typography.weight.bold,
  },
  todayActions:{flexDirection:"row",alignItems:"center",gap:1},
  shortcutsBtn:{minHeight:44,justifyContent:"center",paddingHorizontal:5},
  shortcutsText:{fontSize:12,fontWeight:"800",color:meaning.paperLink},
  refreshBtn: {
    minHeight:44,justifyContent:"center",
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.xxs,
  },
  refreshText: {
    color: blue.secondary,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  stateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  quietState:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border,borderWidth:1,borderRadius:8,alignItems:'flex-start',padding:10},
  quietCopy:{color:meaning.care.ink,fontSize:13,lineHeight:19},
  restPanel:{flexDirection:'row',alignItems:'center',gap:9},
  restEmblem:{width:38,height:38,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:meaning.care.border,backgroundColor:'#f2f8ee'},
  restCopy:{flex:1,minWidth:0,gap:3},
  savedWindow:{minHeight:54,flexDirection:'row',alignItems:'center',gap:7,padding:7,borderWidth:1,borderRadius:9},
  savedActive:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border},
  savedUpcoming:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border},
  roadmapWindow:{backgroundColor:meaning.care.surface,borderColor:meaning.care.border},roadmapInk:{color:meaning.care.ink},
  checkinWindow:{backgroundColor:meaning.plan.surface,borderColor:meaning.plan.border},checkinInk:{color:meaning.plan.ink},
  deadlineWindow:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border},deadlineLabel:{fontSize:11,lineHeight:15,fontWeight:'800',color:meaning.pending.ink},deadlineTitle:{fontSize:14,lineHeight:19,fontWeight:'800',color:meaning.pending.ink},deadlineDate:{fontSize:12,lineHeight:17,color:meaning.pending.ink},
  savedEmblem:{width:36,height:36,alignItems:'center',justifyContent:'center',borderRadius:8,backgroundColor:blue.paper},
  savedCopy:{flex:1,minWidth:0,gap:3},savedTitle:{fontSize:14,fontWeight:'800'},savedDetail:{fontSize:13,lineHeight:18},
  savedChevron:{fontSize:24,lineHeight:26,fontWeight:'800',color:blue.secondary},
  contextBanner:{gap:4,padding:10,borderRadius:8,borderWidth:1},
  attentionState:{backgroundColor:meaning.pending.surface,borderColor:meaning.pending.border},
  attentionTitle:{color:meaning.pending.ink,fontSize:14,fontWeight:'800'},
  attentionCopy:{color:meaning.pending.ink,fontSize:12,lineHeight:17},
  priorityKicker:{color:meaning.plan.ink,fontSize:11,fontWeight:'800',letterSpacing:.3},
  emptyTitle: {
    color: meaning.care.ink,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
  },
  stateText: {
    color: blue.secondary,
    fontSize: theme.typography.size.sm,
    textAlign: 'center',
  },
  taskList: {
    gap: theme.spacing.xs,
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    minHeight: 45,
    paddingVertical: theme.spacing.sm,
    paddingHorizontal: theme.spacing.sm,
    borderBottomWidth: 1,
    borderColor: blue.paperBorder,
    backgroundColor: blue.paper,
  },
  taskRowDone:{backgroundColor:meaning.done.surface,borderRadius:6,borderColor:meaning.done.border},
  taskRowSkipped:{backgroundColor:meaning.muted.surface,borderRadius:6,borderColor:meaning.muted.border},
  taskRowPriority:{backgroundColor:meaning.plan.surface,borderWidth:1,borderLeftWidth:4,borderColor:meaning.plan.border,borderLeftColor:meaning.plan.ink,borderRadius:8},
  skippedTag:{color:meaning.muted.ink,fontSize:12,fontWeight:'700'},
  taskRowLocked: {
    backgroundColor: theme.colors.lockedBg,
    borderColor: theme.colors.errorBorder,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: blue.violet,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: blue.paper,
  },
  checkCircleDone: {
    backgroundColor: meaning.done.ink, borderColor:meaning.done.ink,
  },
  checkCircleSkipped:{backgroundColor:meaning.muted.surface,borderColor:meaning.muted.ink},skipMark:{color:meaning.muted.ink,fontWeight:"800",fontSize:13},
  checkMark: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
  },
  taskInfo: {
    flex: 1,
    gap: 2,
  },
  taskTitle: {
    color: blue.ink,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
  },
  taskTitleDone: {
    color: meaning.done.ink,
    textDecorationLine: 'line-through',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  urgentTag: {
    backgroundColor: theme.colors.urgentBg,
    color: theme.colors.urgentText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    overflow: 'hidden',
  },
  lockedTag: {
    color: theme.colors.lockedText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
  },
  metaText: {
    color: blue.secondary,
    fontSize: theme.typography.size.xs,
  },
  rewardText: {
    color: meaning.done.ink,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  previewNavigation:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingTop:2,paddingBottom:2,borderBottomWidth:1,borderBottomColor:blue.paperBorder},
  previewCopy:{flex:1,minWidth:0},
  previewCaption:{color:blue.ink,fontSize:12,lineHeight:16,fontWeight:'800'},
  previewCount:{color:blue.secondary,fontSize:11,fontWeight:'500',lineHeight:16},
  denseAgendaLink:{alignSelf:'center',minWidth:44,paddingHorizontal:4},
  denseAgendaLinkText:{color:meaning.paperLink,fontSize:12,textAlign:'right'},
  agendaLink: {
    minHeight:44,justifyContent:"center",
    alignItems: 'center',
  },
  agendaLinkText: {
    color: blue.secondary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
  },
  destinationGroup:{gap:6,marginTop:theme.spacing.sm},
  groupHeadingRow:{flexDirection:'row',alignItems:'center',gap:10},
  groupHeading:{color:blue.cream,fontWeight:'700',fontSize:13,letterSpacing:.3},
  groupRule:{flex:1,height:1,backgroundColor:blue.tileBorder,opacity:.65},
  destinationGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},
  destinationTile:{...buttonArt.tile,flexBasis:'48%',flexGrow:1,minHeight:50,borderRadius:8,borderBottomWidth:2,paddingHorizontal:8,paddingVertical:5,
    flexDirection:'row',alignItems:'center',gap:8},
  destinationTileCompact:{paddingHorizontal:6,gap:5},
  destinationEmblem:{width:36,height:36,flexShrink:0,borderRadius:7,borderWidth:1,backgroundColor:'rgba(255,255,255,.48)',alignItems:'center',justifyContent:'center'},
  destinationEmblemCompact:{width:32,height:32},
  destinationLabel:{fontSize:13,lineHeight:17,fontWeight:'700',flex:1,minWidth:0},
  destinationLabelCompact:{fontSize:12,lineHeight:16},
  railLabel:{color:blue.cream,fontSize:11,fontWeight:'600',textAlign:'center'},
  dockItem:{...buttonArt.tile,flex:1,minWidth:44,minHeight:46,alignItems:'center',justifyContent:'center',gap:0},
  bottomBar: {
    height: theme.layout.bottomBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    backgroundColor: blue.paper,
    borderTopWidth: 2,
    zIndex: 1,
    borderTopColor: blue.tileBorder,
    gap: theme.spacing.sm,
  },
  bottomLinks: {flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:5},
  addButton: { ...buttonArt.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,

    paddingHorizontal: theme.spacing.sm,
    minWidth:82,
    gap: theme.spacing.xs,
  },
  addButtonPlus: {
    color: blue.cream,
    fontSize: theme.typography.size.xl,
    fontWeight: theme.typography.weight.bold,
    lineHeight: 22,
  },
  addButtonLabel: { ...buttonArt.label,
    fontSize: theme.typography.size.md,
  },
  disabled: { opacity: 0.45 },
});

const paletteBase_buttonArt=buttonArt;
const paletteBase_styles=styles;
