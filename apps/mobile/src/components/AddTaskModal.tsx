import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { HomeTaskItem } from '@foundation/core';
import type { CreateTaskInput } from '../lib/useLifeQuestData';
import { theme } from '../theme/theme';

type AddTaskModalProps = {
  visible: boolean;
  task?: HomeTaskItem | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (input: CreateTaskInput) => Promise<boolean>;
};

function formatHHMM(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export default function AddTaskModal({
  visible,
  task,
  busy,
  error,
  onClose,
  onSubmit,
}: AddTaskModalProps) {
  const [title, setTitle] = useState(task?.title ?? '');
  const [kind, setKind] = useState<'one_off' | 'routine'>(task?.kind ?? 'one_off');
  const [effort, setEffort] = useState(String(task?.effort ?? 2));
  const [scheduleTime, setScheduleTime] = useState(task?.schedule_time?.slice(0, 5) ?? '');
  const [duration, setDuration] = useState(task?.duration_min ? String(task.duration_min) : '');
  const [important, setImportant] = useState(task?.important ?? false);
  const [localError, setLocalError] = useState<string | null>(null);

  function resetForm() {
    setTitle('');
    setKind('one_off');
    setEffort('2');
    setScheduleTime('');
    setDuration('');
    setImportant(false);
    setLocalError(null);
  }

  function handleClose() {
    if (busy) return;
    resetForm();
    onClose();
  }

  function setTwoMinutesFromNow() {
    const target = new Date(Date.now() + 2 * 60_000);
    setScheduleTime(formatHHMM(target));
  }

  async function handleSave() {
    const trimmed = title.trim();
    const parsedEffort = Number.parseInt(effort, 10);
    if (!trimmed) {
      setLocalError('Please enter a task title.');
      return;
    }
    if (!Number.isInteger(parsedEffort) || parsedEffort < 1 || parsedEffort > 5) {
      setLocalError('Effort must be a number from 1 to 5.');
      return;
    }
    if (scheduleTime.trim() && !/^\d{2}:\d{2}$/.test(scheduleTime.trim())) {
      setLocalError('Schedule time must be HH:MM (e.g. 14:30).');
      return;
    }

    const durationText = duration.trim();
    const durationMinutes = durationText ? Number(durationText) : null;
    if (durationMinutes !== null && (!/^\d+$/.test(durationText)
      || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 1440)) {
      setLocalError('Enter a duration from 1 to 1440 minutes, or leave it blank.');
      return;
    }

    setLocalError(null);
    const ok = await onSubmit({
      title: trimmed,
      kind,
      effort: parsedEffort,
      important,
      scheduleTime: scheduleTime.trim(),
      durationMinutes,
    });
    if (ok) {
      resetForm();
      onClose();
    }
  }

  const displayError = localError || error;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title}>{task ? 'Edit task' : 'New task'}</Text>
            <Pressable accessibilityRole="button" onPress={handleClose} style={styles.closeButton}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>

          <Text style={styles.label}>Title</Text>
          <TextInput
            accessibilityLabel="Task title"
            onChangeText={setTitle}
            placeholder="e.g. gym, read 20 pages"
            placeholderTextColor={theme.colors.textMuted}
            style={styles.input}
            value={title}
          />

          <View style={styles.row}>
            {!task && <View style={styles.flexOne}>
              <Text style={styles.label}>Type</Text>
              <View style={styles.segment}>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: kind === 'one_off' }}
                  onPress={() => setKind('one_off')}
                  style={[styles.segmentBtn, kind === 'one_off' && styles.segmentBtnSelected]}
                >
                  <Text style={[styles.segmentText, kind === 'one_off' && styles.segmentTextSelected]}>
                    One-off
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: kind === 'routine' }}
                  onPress={() => setKind('routine')}
                  style={[styles.segmentBtn, kind === 'routine' && styles.segmentBtnSelected]}
                >
                  <Text style={[styles.segmentText, kind === 'routine' && styles.segmentTextSelected]}>
                    Routine
                  </Text>
                </Pressable>
              </View>
            </View>}

            <View style={styles.effortCol}>
              <Text style={styles.label}>Effort (1-5)</Text>
              <TextInput
                accessibilityLabel="Effort"
                keyboardType="number-pad"
                maxLength={1}
                onChangeText={setEffort}
                style={[styles.input, styles.effortInput]}
                value={effort}
              />
            </View>
          </View>

          {!task && <>
          <View style={styles.scheduleHeader}>
            <Text style={styles.label}>Time (HH:MM, optional)</Text>
            <Pressable accessibilityRole="button" onPress={setTwoMinutesFromNow} style={styles.quickBtn}>
              <Text style={styles.quickBtnText}>+2 min</Text>
            </Pressable>
          </View>
          <TextInput
            accessibilityLabel="Schedule time"
            onChangeText={setScheduleTime}
            placeholder="14:30"
            placeholderTextColor={theme.colors.textMuted}
            style={styles.input}
            value={scheduleTime}
          />
          </>}

          <View>
              <Text style={styles.label}>Work time in minutes (optional)</Text>
              <TextInput
                accessibilityLabel="Work time in minutes"
                keyboardType="number-pad"
                maxLength={4}
                onChangeText={setDuration}
                placeholder="e.g. 30"
                placeholderTextColor={theme.colors.textMuted}
                style={styles.input}
                value={duration}
              />
              <Text style={styles.hint}>{scheduleTime ? 'Leave blank for a start reminder only.' : 'Helps X suggest work that fits your free time.'}</Text>
          </View>

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: important }}
            onPress={() => setImportant((v) => !v)}
            style={styles.checkRow}
          >
            <View style={[styles.checkbox, important && styles.checkboxChecked]}>
              {important && <Text style={styles.checkmark}>✓</Text>}
            </View>
            <Text style={styles.checkLabel}>Mark as important (urgent)</Text>
          </Pressable>

          {!!displayError && (
            <View style={styles.errorBox}>
              <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                {displayError}
              </Text>
            </View>
          )}

          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => void handleSave()}
            style={({ pressed }) => [
              styles.submitBtn,
              busy && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.submitText}>{busy ? 'Saving…' : task ? 'Save changes' : 'Add task'}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 28, 24, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: theme.spacing.md,
  },
  sheet: {
    width: '100%',
    maxWidth: theme.layout.phoneWidth - 24,
    flexGrow: 0,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  sheetContent: {
    padding: theme.spacing.lg,
    gap: theme.spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.xxs,
  },
  title: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.lg,
    fontWeight: theme.typography.weight.bold,
  },
  closeButton: {
    padding: theme.spacing.xs,
  },
  closeText: {
    color: theme.colors.textSecondary,
    fontSize: theme.typography.size.md,
    fontWeight: theme.typography.weight.semibold,
  },
  label: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.semibold,
    marginBottom: theme.spacing.xxs,
  },
  hint: {
    color: theme.colors.textSecondary,
    fontSize: theme.typography.size.sm,
    marginTop: theme.spacing.xxs,
  },
  input: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.surfaceMuted,
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.base,
    paddingHorizontal: theme.spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    alignItems: 'flex-end',
  },
  flexOne: { flex: 1 },
  effortCol: { width: 84 },
  effortInput: { textAlign: 'center' },
  segment: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    overflow: 'hidden',
  },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.surfaceMuted,
  },
  segmentBtnSelected: {
    backgroundColor: theme.colors.primary,
  },
  segmentText: {
    color: theme.colors.primary,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.semibold,
  },
  segmentTextSelected: {
    color: theme.colors.textInverse,
  },
  scheduleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quickBtn: {
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xxs,
    borderRadius: theme.radii.pill,
    backgroundColor: theme.colors.xpBg,
  },
  quickBtnText: {
    color: theme.colors.xpText,
    fontSize: theme.typography.size.xs,
    fontWeight: theme.typography.weight.bold,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: theme.colors.borderAccent,
    backgroundColor: theme.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: theme.colors.primary,
  },
  checkmark: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.sm,
    fontWeight: theme.typography.weight.bold,
  },
  checkLabel: {
    color: theme.colors.textPrimary,
    fontSize: theme.typography.size.md,
  },
  errorBox: {
    backgroundColor: theme.colors.errorBg,
    borderColor: theme.colors.errorBorder,
    borderWidth: 1,
    borderRadius: theme.radii.sm,
    padding: theme.spacing.sm,
  },
  errorText: {
    color: theme.colors.errorText,
    fontSize: theme.typography.size.sm,
  },
  submitBtn: {
    minHeight: 48,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: theme.spacing.xs,
  },
  submitText: {
    color: theme.colors.textInverse,
    fontSize: theme.typography.size.base,
    fontWeight: theme.typography.weight.bold,
  },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});
