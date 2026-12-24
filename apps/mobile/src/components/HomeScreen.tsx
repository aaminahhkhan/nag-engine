import StarlightIcon from './StarlightIcon';
import {equippedPlayerIconSkin} from '@foundation/core';
import {usePaletteStyles} from '../theme/PlayerPalette';
import { blueHourButtons as buttonArt } from '../theme/blueHourButtons';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  selectHomeTasks,
  equippedPlayerTitle,
  equippedPlayerCharacter,
  equippedPlayerCompanion,
  taskClockNeedsReview,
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

type HomeScreenProps = {
  displayName: string;
  userState: UserStateData | null;
  occurrences: HomeTaskItem[];
  prayerOccurrences: PrayerOccurrenceItem[];
  prayerTimeZone:string;
  selectedPrayerId?:string;
  prayerDayLocked: boolean;
  prayerEarlyAttempts: number;
  hasPrayerLocation: boolean;
  prayersEnabled: boolean;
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
  onOpenChat: () => void;
  onOpenCards: () => void;
  onOpenHelp: () => void;
  onOpenMedication: () => void;
  onOpenProgress:()=>void;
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
  onPokeX?: () => void;
  onDismissBubbles: () => void;
  onOpenMorningCheckIn?:()=>void;
};

const RIGHT_MENU_ITEMS = [
  { id: 'chat', label: 'Chat with X', icon: '✎', active: true },
  { id: 'agenda', label: 'Agenda', icon: '☰', active: true },
  { id: 'promises', label: 'Promises', icon: '◈', active: true },
  { id: 'focus', label: 'Focus & earn', icon: '◷', active: true },
  { id: 'daily_gift', label: 'Daily gift', icon: '✦', active: true },
  { id: 'shop', label: 'Shop', icon: '◇', active: true },
  { id: 'x_room', label: "X's room", icon: '▣', active: true },
  { id: 'medications', label: 'Health log', icon: '+', active: true },
  { id: 'progress', label: 'Progress journal', icon: '▥', active: true },
] as const;

const BOTTOM_LINKS = [
  { id: 'achievements', label: 'Achievements', icon: '★' },
  { id: 'cards', label: 'Cards', icon: '▤' },
  { id: 'help', label: 'Help', icon: '?' },
] as const;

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

const skyline = require('../../assets/home/blue-hour-skyline.png');
const SHOW_DEV_TOOLS = process.env.EXPO_PUBLIC_DEV_TOOLS === 'true';

export default function HomeScreen({
  displayName,
  userState,
  occurrences,
  prayerOccurrences,
  prayerTimeZone,
  selectedPrayerId,
  prayerDayLocked,
  prayerEarlyAttempts,
  hasPrayerLocation,
  prayersEnabled,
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
  onOpenAgenda,
  onOpenChat,
  onOpenCards,
  onOpenHelp,
  onOpenMedication,onOpenProgress,onOpenFocusEarn,
  onOpenGift,
  onOpenShop,
  onOpenRoom,
  onOpenAchievements,
  onOpenPromises,
  onOpenAddTask,
  onOpenSettings,
  onOpenDev,onOpenPrayerLocation,
  onPokeX,
  onDismissBubbles,onOpenMorningCheckIn,
}: HomeScreenProps) {
  const buttonArt=usePaletteStyles(paletteBase_buttonArt);
  const styles=usePaletteStyles(paletteBase_styles);

  const homeTasks = selectHomeTasks(occurrences, now, 5);
  const totalCount = occurrences.length;
  const companion=equippedPlayerCompanion(userState?.equipped_companion,userState?.title_level_reached);
  const character=equippedPlayerCharacter(userState?.equipped_character,userState?.title_level_reached,userState?.player_look_owned);
  const starIcons=!!equippedPlayerIconSkin(userState?.equipped_icon_skin,userState?.title_level_reached,userState?.player_style_owned);
  const playerTitle = equippedPlayerTitle(userState?.equipped_title,userState?.title_level_reached);

  return (
    <View style={[styles.root,{backgroundColor:blue.night}]} testID="home-blue-hour">
      <View pointerEvents="none" aria-hidden style={styles.skyline}>
        <Image source={skyline} accessible={false} resizeMode="stretch" style={styles.skylineImage} />
      </View>
      {/* Top Bar: User name + Level badge (top left), XP & Coins + Sign out */}
      <View style={styles.topBar}>
        <View style={styles.identityBlock}>
          <Pressable
            accessibilityHint={SHOW_DEV_TOOLS ? 'Long press to open developer screen' : undefined}
            accessibilityRole="button"
            onLongPress={SHOW_DEV_TOOLS ? onOpenDev : undefined}
            style={styles.levelBadge}
          >
            {character&&<View testID="home-player-character"><PlayerCharacterArt character={character} scale={2}/></View>}
            <Text style={styles.levelBadgeText}>Lv.{userState?.level ?? 1}</Text>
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
                <Text style={styles.xpPillText}>{userState?.xp_total ?? 0} XP</Text>
              </View>
              <View style={styles.coinPill}>
                <Text style={styles.coinPillText}>{userState?.coins ?? 0} Coins</Text>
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

      {/* M8a Plain Streak & Trust Bar (number + tier name, no animation) */}
      <TrustMeter
        level={userState?.level ?? null}
        history={trustHistory}
        streakBest={userState?.streak_best ?? 0}
        streakCurrent={userState?.streak_current ?? 0}
        trust={userState?.trust ?? null}
      />

      {/* Main Content Area: Center Today's Tasks + Right-side Menu Rail */}
      <View style={styles.mainBody}>
        <View style={styles.centerColumn}>
          {prayersEnabled && (
            <PrayerStrip
              busy={busy}
              dayLocked={prayerDayLocked}
              earlyAttempts={prayerEarlyAttempts}
              hasLocation={hasPrayerLocation}
              now={now}
              onOpenLocation={onOpenPrayerLocation}
              onTogglePrayer={onTogglePrayer}
              prayers={prayerOccurrences}
              timeZone={prayerTimeZone}
              selectedPrayerId={selectedPrayerId}
            />
          )}
          <View style={styles.taskCard} testID="home-task-paper">
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Today</Text>
              <Pressable accessibilityRole="button" onPress={onRefresh} style={styles.refreshBtn}>
                <Text style={styles.refreshText}>Refresh</Text>
              </Pressable>
            </View>

            {loading ? (
              <View style={styles.stateBox}>
                <ActivityIndicator color={theme.colors.primary} />
                <Text style={styles.stateText}>Loading tasks…</Text>
              </View>
            ) : homeTasks.length === 0 ? (
              <View style={styles.stateBox}>
                <Text style={styles.emptyTitle}>No tasks today</Text>
                <Text style={styles.stateText}>Tap + to add your first task.</Text>
              </View>
            ) : (
              <ScrollView
                contentContainerStyle={styles.taskList}
                showsVerticalScrollIndicator={false}
              >
                {homeTasks.map((task) => {
                  const locked = isTaskLocked(task.task_id);
                  const lockRemainingMs = locked ? getTaskLockRemainingMs(task.task_id) : 0;
                  const isDone = task.status === 'done';
                  const timeLabel = taskClockNeedsReview(task)?'Time needs review · no alarm':formatScheduleLabel(task.schedule_time);
                  const isOverdue =
                    !isDone &&
                    Boolean(task.scheduled_at) &&
                    new Date(task.scheduled_at!).getTime() <= now.getTime();

                  return (
                    <Pressable
                      key={task.id}
                      accessibilityRole="checkbox" aria-checked={isDone}
                      accessibilityState={{ checked: isDone, disabled: busy || task.status === 'skipped' }}
                      disabled={busy || task.status === 'skipped'}
                      onPress={() => onToggleTask(task)}
                      style={({ pressed }) => [
                        styles.taskRow,
                        isDone && styles.taskRowDone,
                        locked && styles.taskRowLocked,
                        pressed && buttonArt.pressed,
                      ]}
                    >
                      <View style={[styles.checkCircle, isDone && styles.checkCircleDone]}>
                        {isDone && <Text style={styles.checkMark}>✓</Text>}
                      </View>
                      <View style={styles.taskInfo}>
                        <Text
                          numberOfLines={2}
                          style={[styles.taskTitle, isDone && styles.taskTitleDone]}
                        >
                          {task.title}
                        </Text>
                        <View style={styles.metaRow}>
                          {isOverdue && <Text style={styles.urgentTag}>Due</Text>}
                          {task.important && <Text style={styles.urgentTag}>Urgent</Text>}
                          {!!timeLabel && <Text style={styles.metaText}>{timeLabel}</Text>}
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
                  );
                })}
              </ScrollView>
            )}

            <Pressable
              accessibilityRole="button"
              onPress={onOpenAgenda}
              style={({ pressed }) => [styles.agendaLink, pressed && buttonArt.pressed]}
            >
              <Text style={styles.agendaLinkText}>
                See all in Agenda ({totalCount}) →
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Right-side vertical menu rail */}
        <ScrollView
          contentContainerStyle={styles.rightRailContent}
          showsVerticalScrollIndicator={false}
          style={styles.rightRail}
        >
          {RIGHT_MENU_ITEMS.filter(item=>item.id!=='focus'||!!onOpenFocusEarn).map((item) => (
            <Pressable
              key={item.id}
              accessibilityLabel={item.active ? item.label : `${item.label} (coming soon)`}
              accessibilityRole="button"
              disabled={!item.active}
              onPress={
                item.id === 'agenda'
                  ? onOpenAgenda
                  : item.id === 'promises'
                    ? onOpenPromises
                    : item.id === 'chat' ? onOpenChat
                      : item.id === 'daily_gift' ? onOpenGift
                      : item.id === 'shop' ? onOpenShop
                      : item.id === 'focus' ? onOpenFocusEarn
                      : item.id === 'medications' ? onOpenMedication : item.id==='progress'?onOpenProgress:onOpenRoom
              }
              style={({ pressed }) => [
                styles.railItem,
                !item.active && styles.railItemDisabled,
                item.id === 'x_room' && styles.roomEntry,
                pressed && item.active && buttonArt.pressed,
              ]}
            >
              {starIcons?<StarlightIcon id={item.id}/>:<Text style={[styles.railIcon, !item.active && styles.railTextMuted]}>
                {item.icon}
              </Text>}
              <Text
                numberOfLines={2}
                style={[styles.railLabel, !item.active && styles.railTextMuted]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Bottom-left X Companion (icon + bubbles cleanly right above it) */}
      <XCompanion
        homeBlueHour
        bubbles={bubbles}
        onDismissBubbles={onDismissBubbles} onOpenMorningCheckIn={onOpenMorningCheckIn}
        onPoke={onPokeX}
      />

      {/* Bottom navigation and add-task button */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomLinks}>
          {BOTTOM_LINKS.map((item) => (
            <Pressable key={item.id} accessibilityLabel={item.label} accessibilityRole="button"
              onPress={item.id==='cards' ? onOpenCards : item.id==='help' ? onOpenHelp : onOpenAchievements}
              style={[styles.bottomItem,item.id==='achievements'&&styles.bottomItemWide]}>
              {starIcons?<StarlightIcon id={item.id} dock/>:<Text style={styles.bottomIcon}>{item.icon}</Text>}
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.bottomLabel,item.id==='achievements'&&styles.bottomLabelCompact]}>{item.label}</Text>
            </Pressable>
          ))}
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
    justifyContent: 'space-between',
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
  skylineImage: { width: '100%', height: '100%' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
    gap: theme.spacing.sm,
  },
  identityBlock: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  levelBadge: {
    backgroundColor: blue.violet,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    minWidth: 52,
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
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  xpPill: {
    backgroundColor: '#e6d9bc',
    borderRadius: theme.radii.pill,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
  },
  xpPillText: {
    color: blue.secondary,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
  },
  coinPill: {
    backgroundColor: blue.paper,
    borderRadius: theme.radii.pill,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: 2,
  },
  coinPillText: {
    color: theme.colors.coinText,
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
  mainBody: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'row',
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.layout.xAvatarSize + theme.spacing.md,
    gap: theme.spacing.sm,
  },
  centerColumn: {
    flex: 1,
    minHeight: 0,
    justifyContent: 'flex-start',
    gap: theme.spacing.xs,
  },
  taskCard: {
    flexShrink: 1,
    minHeight: 0,
    backgroundColor: blue.paper,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderBottomWidth: 3,
    borderColor: blue.paperBorder,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
    maxHeight: '100%',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    color: blue.ink,
    fontSize: theme.typography.size.base,
    fontWeight: theme.typography.weight.bold,
  },
  refreshBtn: {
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
    paddingVertical: theme.spacing.xl,
    gap: theme.spacing.xs,
  },
  emptyTitle: {
    color: blue.ink,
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
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    backgroundColor: blue.paper,
  },
  taskRowDone: {
    backgroundColor: theme.colors.doneBg,
  },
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
    backgroundColor: blue.violet,
  },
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
    color: theme.colors.doneText,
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
    color: theme.colors.xpText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  agendaLink: {
    paddingTop: theme.spacing.xs,
    borderTopWidth: 1,
    borderTopColor: blue.paperBorder,
    alignItems: 'center',
  },
  agendaLinkText: {
    color: blue.secondary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
  },
  rightRail: {
    width: theme.layout.rightRailWidth,
    flexGrow: 0,
    minHeight: 0,
  },
  rightRailContent: {
    gap: theme.spacing.xs,
    alignItems: 'stretch',
  },
  railItem: { ...buttonArt.tile,
    minHeight: 44,

    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xxs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  roomEntry: { backgroundColor: blue.ember },
  railItemDisabled: {
    backgroundColor: theme.colors.surfaceDisabled,
    borderColor: theme.colors.borderSubtle,
    opacity: 0.65,
  },
  railIcon: {
    color: blue.gold,
    fontSize: theme.typography.size.base,
    fontWeight: theme.typography.weight.bold,
  },
  railLabel: {
    color: blue.cream,
    fontSize: 10,
    fontWeight: theme.typography.weight.semibold,
    textAlign: 'center',
  },
  railTextMuted: {
    color: theme.colors.textMuted,
  },
  trustRailSlot: {
    marginTop: theme.spacing.sm,
    alignItems: 'center',
  },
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
  bottomLinks: {
    flex: 1,
    minWidth:0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  bottomItem: {
    flex:1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
    gap: 2,
  },
  bottomItemWide:{flex:1.45,minWidth:76},
  bottomLabelCompact:{fontSize:10},
  bottomIcon: {
    color: blue.ink,
    fontSize: theme.typography.size.base,
  },
  bottomLabel: {
    color: blue.ink,
    textAlign:'center',
    fontSize: 12,
    fontWeight: theme.typography.weight.bold,
  },
  addButton: { ...buttonArt.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,

    paddingHorizontal: theme.spacing.lg,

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
