import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatProjectDate, sortTasksUrgentFirst, type HomeTaskItem } from '@foundation/core';
import type { BubbleMessage, UserStateData } from '../lib/useLifeQuestData';
import { blueHourHome as blue } from '../theme/blueHourHome';
import { theme } from '../theme/theme';
import XCompanion from './XCompanion';
import FreeTimeCard from './FreeTimeCard';
import AgendaStudySection from './AgendaStudySection';
import type { useProjectCards } from '../lib/useProjectCards';

type AgendaScreenProps = {
  todayDate: string;
  initialSection?: Section;
  restPreference:number;
  upcomingOccurrences: HomeTaskItem[];
  onPreviewMove: (task: HomeTaskItem, onResult:(notice:string|null)=>void) => void;
  projects: ReturnType<typeof useProjectCards> & { reminderStatus?: string };
  onOpenCards: () => void;
  userState: UserStateData | null;
  occurrences: HomeTaskItem[];
  now: Date;
  loading: boolean;
  busy: boolean;
  error: string | null;
  bubbles: BubbleMessage[];
  isTaskLocked: (taskId: string) => boolean;
  getTaskLockRemainingMs: (taskId: string) => number;
  onClearError: () => void;
  onRefresh: () => void;
  onBackHome: () => void;
  onToggleTask: (task: HomeTaskItem) => void;
  onDeleteTask: (taskId: string) => void;
  onEditTask: (task: HomeTaskItem) => void;
  onOpenAddTask: () => void;
  onPokeX: () => void;
  onDismissBubbles: () => void;
};

const sections = ['Today', 'Coming up', 'Study'] as const;
type Section = typeof sections[number];

function formatScheduleLabel(scheduleTime?: string | null): string | null {
  if (!scheduleTime) return null;
  return scheduleTime.slice(0, 5);
}

export default function AgendaScreen({
  todayDate, initialSection = 'Today', restPreference, onPreviewMove, upcomingOccurrences,
  projects,
  onOpenCards,
  userState,
  occurrences,
  now,
  loading,
  busy,
  error,
  bubbles,
  isTaskLocked,
  getTaskLockRemainingMs,
  onClearError,
  onRefresh,
  onBackHome,
  onToggleTask,
  onDeleteTask,
  onEditTask,
  onOpenAddTask,
  onPokeX,
  onDismissBubbles,
}: AgendaScreenProps) {
  const [section, setSection] = useState<Section>(initialSection);
  const [freeTimeOpen, setFreeTimeOpen] = useState(false);
  const [moveNotice, setMoveNotice] = useState('');
  const sortedTasks = sortTasksUrgentFirst(occurrences, now);
  const completed = sortedTasks.filter(task => task.status === 'done').length;
  const remaining = sortedTasks.filter(task => task.status === 'pending').length;
  const total = completed + remaining;
  const progress = total ? completed / total : 0;

  function previewMove(task: HomeTaskItem) {
    setMoveNotice('');
    onPreviewMove(task, notice => setMoveNotice(notice ?? ''));
  }

  const Frame = Platform.OS === 'web' ? View : SafeAreaView;

  return (
    <Frame style={styles.root}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onBackHome} style={styles.backBtn}>
          <Text style={styles.backText}>← Home</Text>
        </Pressable>
        <Text style={styles.subtitle}>Lv. {userState?.level ?? 1} · {userState?.xp_total ?? 0} XP · {userState?.coins ?? 0} coins</Text>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: loading }} disabled={loading} onPress={onRefresh} style={styles.refreshBtn}>
          <Text style={styles.backText}>Refresh</Text>
        </Pressable>
      </View>
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={styles.title}>Agenda</Text>
        <Text style={styles.subtitle}>{formatProjectDate(todayDate)}</Text>
      </View>
      <View accessibilityRole="tablist" accessibilityLabel="Agenda sections" style={styles.sections}>
        {sections.map(item => (
          <Pressable
            key={item}
            accessibilityRole="tab"
            aria-selected={section === item}
            accessibilityState={{ selected: section === item }}
            onPress={() => { setMoveNotice(''); setSection(item); }}
            style={[styles.section, section === item && styles.sectionSelected]}
          >
            <Text style={[styles.sectionText, section === item && styles.sectionTextSelected]}>{item}</Text>
          </Pressable>
        ))}
      </View>

      {/* Visible Error Banner */}
      {!!error && (
        <View style={styles.errorBanner}>
          <Text accessibilityLiveRegion="polite" style={styles.errorText}>
            {error}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss error" onPress={onClearError} style={styles.errorDismiss}>
            <Text style={styles.errorDismissText}>✕</Text>
          </Pressable>
        </View>
      )}

      {/* Full Task List */}
      <View style={styles.listContainer}>
        {!!moveNotice && <Text accessibilityLiveRegion="polite" style={styles.notice}>{moveNotice}</Text>}
        <ScrollView key={section} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
          {section === 'Study' ? (
            <AgendaStudySection projects={projects} today={todayDate} onOpenCards={onOpenCards} />
          ) : loading ? (
            <View style={styles.stateBox}>
              <ActivityIndicator color={blue.violet} />
              <Text style={styles.stateText}>Loading agenda…</Text>
            </View>
          ) : section === 'Coming up' ? (
            upcomingOccurrences.length > 0 ? (
              [...upcomingOccurrences].sort((a, b) => a.occurrence_date.localeCompare(b.occurrence_date)
                || (a.scheduled_at ?? 'Z').localeCompare(b.scheduled_at ?? 'Z')).map(task => {
                const disabled = busy || isTaskLocked(task.task_id);
                return (
                  <View key={task.id} style={styles.upcomingCard}>
                    <View style={styles.taskInfo}>
                      <Text style={styles.taskTitle}>{task.title}</Text>
                      <Text style={styles.metaText}>{formatProjectDate(task.occurrence_date)} · {formatScheduleLabel(task.schedule_time) ?? 'No time set'}</Text>
                    </View>
                    <Pressable accessibilityLabel={`Move upcoming ${task.title}`} accessibilityRole="button"
                      disabled={disabled} style={[styles.editBtn, disabled && styles.disabled]}
                      onPress={() => previewMove(task)}>
                      <Text style={styles.editText}>Move</Text>
                    </Pressable>
                  </View>
                );
              })
            ) : (
              <View style={styles.stateBox}>
                <Text style={styles.emptyTitle}>Nothing coming up</Text>
                <Text style={styles.stateText}>Tasks scheduled for later will appear here.</Text>
              </View>
            )
          ) : (
            <>
              {total > 0 && (
                <View style={styles.progressCard}>
                  <View style={styles.progressLabels}>
                    <Text style={styles.taskTitle}>{completed} of {total} complete</Text>
                    <Text style={styles.metaText}>{remaining} left</Text>
                  </View>
                  <View accessibilityRole="progressbar" accessibilityLabel="Today’s task progress"
                    accessibilityValue={{ min: 0, max: total, now: completed }} style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
                  </View>
                </View>
              )}
              <FreeTimeCard tasks={sortedTasks} now={now} restPreference={restPreference}
                expanded={freeTimeOpen} onToggleExpanded={() => setFreeTimeOpen(open => !open)} />
              {sortedTasks.length === 0 && (
                <View style={styles.stateBox}>
                  <Text style={styles.emptyTitle}>No tasks today</Text>
                  <Text style={styles.stateText}>Use Add task to make a plan for today.</Text>
                </View>
              )}
              {sortedTasks.map((task) => {
                const locked = isTaskLocked(task.task_id);
                const isDone = task.status === 'done';
                const timeLabel = formatScheduleLabel(task.schedule_time);
                const canMove = task.kind === 'one_off' && task.status === 'pending';
                const toggleDisabled = busy || locked || task.status === 'skipped';
                const lockSeconds = locked ? Math.ceil(getTaskLockRemainingMs(task.task_id) / 1000) : 0;
                const isOverdue =
                  task.status === 'pending' &&
                  Boolean(task.scheduled_at) &&
                  new Date(task.scheduled_at!).getTime() <= now.getTime();

                return (
                  <View
                    key={task.id}
                    style={[
                      styles.taskCard,
                      isDone && styles.taskCardDone,
                      locked && styles.taskCardLocked,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="checkbox" aria-checked={isDone}
                      accessibilityLabel={task.title}
                      accessibilityState={{ checked: isDone, disabled: toggleDisabled }}
                      disabled={toggleDisabled}
                      onPress={() => onToggleTask(task)}
                      accessibilityHint={isOverdue ? 'This task is overdue' : undefined}
                      style={styles.taskMainPress}
                    >
                      <View style={[styles.checkCircle, isDone && styles.checkCircleDone]}>
                        {isDone && <Text style={styles.checkMark}>✓</Text>}
                      </View>
                      <View style={styles.taskInfo}>
                        <Text style={[styles.taskTitle, isDone && styles.taskTitleDone]}>
                          {task.title}
                        </Text>
                        <View style={styles.metaRow}>
                          {isOverdue && <Text style={styles.urgentTag}>Overdue</Text>}
                          {task.important && <Text style={styles.urgentTag}>Urgent</Text>}
                          {task.status === 'skipped' && <Text style={styles.metaText}>Skipped</Text>}
                          <Text style={styles.metaText}>{timeLabel ? `Scheduled ${timeLabel}` : 'Anytime'}</Text>
                          <Text style={styles.metaText}>Effort {task.effort}</Text>
                          {!!task.duration_min && <Text style={styles.metaText}>{task.duration_min} min</Text>}
                          {locked && (
                            <Text style={styles.lockedTag}>
                              Locked · {Math.floor(lockSeconds / 60)}:
                              {String(lockSeconds % 60).padStart(2, '0')}
                            </Text>
                          )}
                          {isDone && (
                            <Text style={styles.rewardText}>
                              +{task.xp_awarded} XP · +{task.coins_awarded} coins
                            </Text>
                          )}
                        </View>
                      </View>
                    </Pressable>

                    <View style={styles.taskActions}>
                      <Pressable
                        accessibilityLabel={`Edit ${task.title}`}
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => onEditTask(task)}
                        style={styles.editBtn}
                      >
                        <Text style={styles.editText}>Edit</Text>
                      </Pressable>
                      {canMove && <Pressable
                        accessibilityLabel={`Move ${task.title}`} accessibilityRole="button" disabled={busy || locked}
                        onPress={() => previewMove(task)} style={[styles.editBtn, (busy || locked) && styles.disabled]}>
                        <Text style={styles.editText}>Move</Text>
                      </Pressable>}
                      <Pressable
                        accessibilityLabel={`Delete ${task.title}`}
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => onDeleteTask(task.task_id)}
                        style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
                      >
                        <Text style={styles.deleteText}>Delete</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </>
          )}
        </ScrollView>
      </View>

      {/* Dock the portrait outside the scroll region to keep study rows readable. */}
      <View style={styles.bottomBar}>
        <XCompanion
          placement="footer"
          bubbles={bubbles}
          onPoke={onPokeX}
          onDismissBubbles={onDismissBubbles}
        />
        <Text style={styles.countText}>
          {loading ? 'Loading…' : `${remaining} left today`}
        </Text>
        <Pressable
          accessibilityLabel="Add task"
          accessibilityRole="button"
          disabled={busy}
          onPress={() => { setSection('Today'); onOpenAddTask(); }}
          style={({ pressed }) => [
            styles.addButton,
            busy && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.addButtonText}>+ Add task</Text>
        </Pressable>
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
    overflow: 'hidden',
    backgroundColor: blue.night,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.xs,
    gap: theme.spacing.xs,
  },
  backBtn: { minHeight: 44, justifyContent: 'center' },
  refreshBtn: { minHeight: 44, justifyContent: 'center' },
  backText: { color: blue.gold, fontSize: 14, fontWeight: '700' },
  heading: { paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, gap: 2 },
  title: { color: blue.cream, fontSize: 30, fontWeight: '700' },
  subtitle: { color: blue.cream, fontSize: 12, flexShrink: 1 },
  sections: {
    flexDirection: 'row',
    gap: theme.spacing.xxs,
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    padding: theme.spacing.xxs,
    backgroundColor: blue.tile,
    borderColor: blue.tileBorder,
    borderWidth: 1,
    borderRadius: theme.radii.md,
  },
  section: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: theme.radii.sm,
    paddingHorizontal: theme.spacing.xxs,
  },
  sectionSelected: { backgroundColor: blue.gold },
  sectionText: { color: blue.cream, fontSize: 13, fontWeight: '700', textAlign: 'center' },
  sectionTextSelected: { color: blue.ink },
  progressCard: {
    backgroundColor: blue.paper,
    borderRadius: theme.radii.md,
    padding: theme.spacing.sm,
    gap: theme.spacing.xs,
  },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' },
  progressTrack: { height: 5, backgroundColor: blue.paperBorder, borderRadius: theme.radii.pill },
  progressFill: { height: '100%', backgroundColor: blue.violet, borderRadius: theme.radii.pill },
  notice: { color: blue.cream, marginBottom: theme.spacing.xs },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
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
  listContainer: {
    flex: 1,
    minHeight: 0,
    paddingHorizontal: theme.spacing.md,
  },
  listContent: {
    gap: theme.spacing.xs,
    paddingBottom: theme.spacing.md,
  },
  stateBox: {
    backgroundColor: blue.paper,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.xl * 2,
    gap: theme.spacing.xs,
  },
  emptyTitle: {
    color: blue.ink,
    fontSize: theme.typography.size.base,
    fontWeight: theme.typography.weight.semibold,
  },
  stateText: {
    color: blue.secondary,
    fontSize: theme.typography.size.sm,
  },
  upcomingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: blue.paper,
    borderRadius: theme.radii.md,
    padding: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  taskCard: {
    backgroundColor: blue.paper,
    borderWidth: 1,
    borderColor: blue.paperBorder,
    borderRadius: theme.radii.md,
    padding: theme.spacing.sm,
    gap: theme.spacing.sm,
  },
  taskCardDone: {
    backgroundColor: theme.colors.doneBg,
  },
  taskCardLocked: {
    backgroundColor: theme.colors.lockedBg,
    borderColor: theme.colors.errorBorder,
  },
  taskMainPress: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: theme.radii.pill,
    borderWidth: 2,
    borderColor: blue.violet,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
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
    gap: 3,
  },
  taskTitle: {
    color: blue.ink,
    fontSize: theme.typography.size.base,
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
  taskActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: blue.paperBorder,
    gap: theme.spacing.xs,
  },
  editBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 6 },
  editText: { color: blue.violet, fontWeight: theme.typography.weight.semibold },
  deleteBtn: {
    paddingHorizontal: theme.spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
  },
  deleteText: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  bottomBar: {
    minHeight: theme.layout.bottomBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    backgroundColor: blue.tile,
    borderTopWidth: 1,
    borderTopColor: blue.tileBorder,
  },
  countText: {
    flex: 1,
    color: blue.cream,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.semibold,
  },
  addButton: {
    minHeight: 44,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radii.pill,
    backgroundColor: blue.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: blue.ink,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.bold,
  },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
});
