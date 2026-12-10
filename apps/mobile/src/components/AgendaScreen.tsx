import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatProjectDate, sortTasksUrgentFirst, type AgendaSuggestion, type HomeTaskItem } from '@foundation/core';
import type { BubbleMessage, UserStateData } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';
import XCompanion from './XCompanion';
import FreeTimeCard from './FreeTimeCard';
import AgendaStudySection from './AgendaStudySection';
import type { useProjectCards } from '../lib/useProjectCards';

type AgendaScreenProps = {
  todayDate: string;
  timeZone: string;
  restPreference:number;
  upcomingOccurrences: HomeTaskItem[];
  onReviewSuggestion: (suggestion:AgendaSuggestion, onResult:(notice:string|null)=>void)=>void;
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

function formatScheduleLabel(scheduleTime?: string | null): string | null {
  if (!scheduleTime) return null;
  return scheduleTime.slice(0, 5);
}

export default function AgendaScreen({
  todayDate, timeZone, restPreference, onPreviewMove, onReviewSuggestion, upcomingOccurrences,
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
  const [moveNotice,setMoveNotice] = useState('');
  const sortedTasks = sortTasksUrgentFirst(occurrences, now);

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onBackHome} style={styles.backBtn}>
          <Text style={styles.backText}>← Home</Text>
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={styles.title}>Agenda</Text>
          <Text style={styles.subtitle}>{todayDate}</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onRefresh} style={styles.refreshBtn}>
          <Text style={styles.refreshText}>Refresh</Text>
        </Pressable>
      </View>

      {/* Compact Stats Bar */}
      <View style={styles.statsStrip}>
        <Text style={styles.statText}>Lv.{userState?.level ?? 1}</Text>
        <Text style={styles.statDivider}>·</Text>
        <Text style={styles.statText}>{userState?.xp_total ?? 0} XP</Text>
        <Text style={styles.statDivider}>·</Text>
        <Text style={styles.statText}>{userState?.coins ?? 0} Coins</Text>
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

      {/* Full Task List */}
      <View style={styles.listContainer}>
        <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {!loading && <FreeTimeCard tasks={sortedTasks} now={now} restPreference={restPreference}
            dayPlanner={projects.ready ? { timeZone, cards: projects.cards } : undefined}
            onReviewSuggestion={suggestion=>{
              setMoveNotice('');
              onReviewSuggestion(suggestion,notice=>{if(notice)setMoveNotice(notice);});
            }} />}
          {!!moveNotice && <Text accessibilityLiveRegion="polite" style={styles.metaText}>{moveNotice}</Text>}
          {!loading && upcomingOccurrences.length>0 && <View style={styles.taskCard} accessible={false}>
            <View style={styles.taskInfo}>
              <Text accessibilityRole="header" style={styles.taskTitle}>Coming up</Text>
              {[...upcomingOccurrences].sort((a,b)=>a.occurrence_date.localeCompare(b.occurrence_date)
                || (a.scheduled_at ?? 'Z').localeCompare(b.scheduled_at ?? 'Z')).map(task=>(
                <View key={task.id} style={styles.metaRow}>
                  <View style={styles.taskInfo}>
                    <Text style={styles.taskTitle}>{task.title}</Text>
                    <Text style={styles.metaText}>{formatProjectDate(task.occurrence_date)} · {formatScheduleLabel(task.schedule_time) ?? 'No time set'}</Text>
                  </View>
                  <Pressable accessibilityLabel={`Move upcoming ${task.title}`} accessibilityRole="button"
                    disabled={busy||isTaskLocked(task.task_id)} style={styles.editBtn}
                    onPress={()=>{setMoveNotice('');onPreviewMove(task,notice=>{if(notice)setMoveNotice(notice);});}}>
                    <Text style={styles.editText}>Move</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </View>}
          <AgendaStudySection projects={projects} today={todayDate} onOpenCards={onOpenCards} />
          {loading ? <View style={styles.stateBox}>
            <ActivityIndicator color={theme.colors.primary} />
            <Text style={styles.stateText}>Loading today’s tasks…</Text>
          </View> : <>
            {sortedTasks.length === 0 && (
              <View style={styles.stateBox}>
                <Text style={styles.emptyTitle}>No tasks today</Text>
                <Text style={styles.stateText}>Add a task to start your list.</Text>
              </View>
            )}
            {sortedTasks.map((task) => {
              const locked = isTaskLocked(task.task_id);
              const isDone = task.status === 'done';
              const timeLabel = formatScheduleLabel(task.schedule_time);
              const isOverdue =
                !isDone &&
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
                    accessibilityState={{ checked: isDone, disabled: busy || task.status === 'skipped' }}
                    disabled={busy || task.status === 'skipped'}
                    onPress={() => onToggleTask(task)}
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
                        {isOverdue && <Text style={styles.urgentTag}>Due</Text>}
                        {task.important && <Text style={styles.urgentTag}>Urgent</Text>}
                        {!!timeLabel && <Text style={styles.metaText}>{timeLabel}</Text>}
                        <Text style={styles.metaText}>Effort {task.effort}</Text>
                        {!!task.duration_min && <Text style={styles.metaText}>{task.duration_min} min</Text>}
                        {locked && (
                          <Text style={styles.lockedTag}>
                            Locked · {Math.floor(Math.ceil(getTaskLockRemainingMs(task.task_id) / 1000) / 60)}:
                            {String(Math.ceil(getTaskLockRemainingMs(task.task_id) / 1000) % 60).padStart(2, '0')}
                          </Text>
                        )}
                        {isDone && (
                          <Text style={styles.rewardText}>
                            +{task.xp_awarded} XP · +{task.coins_awarded}c
                          </Text>
                        )}
                      </View>
                    </View>
                  </Pressable>

                  <Pressable
                    accessibilityLabel={`Edit ${task.title}`}
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => onEditTask(task)}
                    style={styles.editBtn}
                  >
                    <Text style={styles.editText}>Edit</Text>
                  </Pressable>
                  {task.kind==='one_off' && task.status==='pending' && <Pressable
                    accessibilityLabel={`Move ${task.title}`} accessibilityRole="button" disabled={busy||locked}
                    onPress={()=>{setMoveNotice('');onPreviewMove(task,notice=>{if(notice)setMoveNotice(notice);});}} style={styles.editBtn}>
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
              );
            })}
          </>}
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
          {sortedTasks.length} {sortedTasks.length === 1 ? 'task' : 'tasks'} today
        </Text>
        <Pressable
          accessibilityLabel="Add task"
          accessibilityRole="button"
          disabled={busy}
          onPress={onOpenAddTask}
          style={({ pressed }) => [
            styles.addButton,
            busy && styles.disabled,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.addButtonText}>+ Add task</Text>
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
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  backBtn: {
    paddingVertical: theme.spacing.xs,
    paddingRight: theme.spacing.sm,
  },
  backText: {
    color: theme.colors.primary,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.bold,
  },
  headerCenter: {
    alignItems: 'center',
  },
  title: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.lg,
    fontWeight: theme.typography.weight.bold,
  },
  subtitle: {
    color: theme.colors.textMuted,
    fontSize: theme.typography.size.xs,
  },
  refreshBtn: {
    paddingVertical: theme.spacing.xs,
    paddingLeft: theme.spacing.sm,
  },
  refreshText: {
    color: theme.colors.primary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.semibold,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingVertical: theme.spacing.xs,
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.borderSubtle,
  },
  statText: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
  },
  statDivider: {
    color: theme.colors.textMuted,
  },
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.xl * 2,
    gap: theme.spacing.xs,
  },
  emptyTitle: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.base,
    fontWeight: theme.typography.weight.semibold,
  },
  stateText: {
    color: theme.colors.textMuted,
    fontSize: theme.typography.size.sm,
  },
  taskCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderWidth: 1,
    borderColor: theme.colors.border,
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
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: theme.radii.pill,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surface,
  },
  checkCircleDone: {
    backgroundColor: theme.colors.primary,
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
    color: theme.colors.textPrimary,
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
    color: theme.colors.textMuted,
    fontSize: theme.typography.size.xs,
  },
  rewardText: {
    color: theme.colors.xpText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  editBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' },
  editText: { color: theme.colors.primary, fontWeight: theme.typography.weight.semibold },
  deleteBtn: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surfaceMuted,
  },
  deleteText: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.semibold,
  },
  bottomBar: {
    height: theme.layout.bottomBarHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    backgroundColor: theme.colors.surface,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border,
  },
  countText: {
    flex: 1,
    color: theme.colors.textSecondary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.semibold,
  },
  addButton: {
    height: 44,
    paddingHorizontal: theme.spacing.lg,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.bold,
  },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
});
