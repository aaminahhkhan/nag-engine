import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { Session } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';
import type { TaskDueDebugStatus } from '@foundation/core';
import { supabase } from '../lib/supabase';
import { logEvent } from '../lib/events';
import { cancelTaskReminders, syncAllTaskReminders } from '../lib/notifications';

type TaskKind = 'routine' | 'one_off';

type OccurrenceRow = {
  id: string;
  task_id: string;
  occurrence_date: string;
  scheduled_at?: string | null;
  status: 'pending' | 'done' | 'skipped';
  xp_awarded: number;
  coins_awarded: number;
};

type TaskRow = {
  id: string;
  title: string;
  effort: number;
  important: boolean;
  schedule_time?: string | null;
};

type DeveloperOccurrence = OccurrenceRow & Omit<TaskRow, 'id'>;

type UserState = {
  xp_total: number;
  level: number;
  coins: number;
};

type GenderOption = 'male' | 'female' | 'unset';

type DeveloperHomeProps = {
  session: Session;
  onSignOut: () => void;
  onBackHome?: () => void;
  taskDueDebug?: TaskDueDebugStatus[];
};

function localDateForTimezone(timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (!year || !month || !day) throw new Error('Could not determine the local date.');
  return `${year}-${month}-${day}`;
}

function formatError(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof (error as { message?: unknown }).message === 'string') {
    return (error as { message: string }).message;
  }
  if (typeof error === 'string' && error.trim()) return error;
  return fallback;
}

export default function DeveloperHome({
  session,
  onSignOut,
  onBackHome,
  taskDueDebug = [],
}: DeveloperHomeProps) {
  const [occurrences, setOccurrences] = useState<DeveloperOccurrence[]>([]);
  const [userState, setUserState] = useState<UserState | null>(null);
  const [timezone, setTimezone] = useState('UTC');
  const [gender, setGender] = useState<GenderOption>('unset');
  const [taskTitle, setTaskTitle] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [effort, setEffort] = useState('2');
  const [kind, setKind] = useState<TaskKind>('one_off');
  const [important, setImportant] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [message, setMessage] = useState('');

  async function refreshDashboard(options?: { preserveMessage?: boolean }) {
    if (!supabase) {
      setMessage('Supabase client is not configured.');
      setLoading(false);
      return;
    }
    setLoading(true);
    if (!options?.preserveMessage) setMessage('');

    try {
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('timezone, gender')
        .eq('user_id', session.user.id)
        .single();

      if (profileError) {
        setMessage(profileError.message);
        return;
      }

      setGender((profile.gender as GenderOption) || 'unset');

      let activeTimezone = profile.timezone || 'UTC';
      if (activeTimezone === 'UTC') {
        const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
        if (deviceTimezone !== 'UTC') {
          const { error } = await supabase
            .from('profiles')
            .update({ timezone: deviceTimezone })
            .eq('user_id', session.user.id)
            .eq('timezone', 'UTC');
          if (error) setMessage(error.message);
          else activeTimezone = deviceTimezone;
        }
      }
      setTimezone(activeTimezone);

      const occurrenceDate = localDateForTimezone(activeTimezone);
      const { error: ensureError } = await supabase.rpc('ensure_occurrences', {
        p_date: occurrenceDate,
      });
      if (ensureError) {
        setMessage(ensureError.message);
        return;
      }

      const { data: occurrenceData, error: occurrenceError } = await supabase
        .from('task_occurrences')
        .select('id, task_id, occurrence_date, status, xp_awarded, coins_awarded, scheduled_at')
        .eq('occurrence_date', occurrenceDate)
        .order('scheduled_at', { ascending: true, nullsFirst: false });

      if (occurrenceError) {
        setMessage(occurrenceError.message);
        return;
      }

      const occurrenceRows = (occurrenceData ?? []) as OccurrenceRow[];
      const taskIds = [...new Set(occurrenceRows.map((occurrence) => occurrence.task_id))];
      let taskRows: TaskRow[] = [];

      if (taskIds.length > 0) {
        const { data: taskData, error: taskError } = await supabase
          .from('tasks')
          .select('id, title, effort, important, schedule_time')
          .in('id', taskIds)
          .is('archived_at', null);

        if (taskError) {
          setMessage(taskError.message);
          return;
        }
        taskRows = (taskData ?? []) as TaskRow[];
      }

      const tasksById = new Map(taskRows.map((task) => [task.id, task]));
      setOccurrences(
        occurrenceRows.flatMap((occurrence) => {
          const task = tasksById.get(occurrence.task_id);
          return task ? [{ ...task, ...occurrence }] : [];
        }),
      );

      const { data: state, error: stateError } = await supabase
        .from('user_state')
        .select('xp_total, level, coins')
        .eq('user_id', session.user.id)
        .single();

      if (stateError) setMessage(stateError.message);
      else setUserState(state as UserState);

      // Sync local notification reminders with the device
      const taskContextList = occurrenceRows.flatMap((occurrence) => {
        const task = tasksById.get(occurrence.task_id);
        return task
          ? [
              {
                id: task.id,
                title: task.title,
                scheduled_at: occurrence.scheduled_at,
                status: occurrence.status,
              },
            ]
          : [];
      });
      try {
        await syncAllTaskReminders(taskContextList, {
          trust: 20,
          level: (state as UserState | null)?.level || 1,
          gender: 'female',
          nags_enabled: true,
        });
      } catch (reminderError) {
        setMessage(`Notification sync failed: ${formatError(reminderError)}`);
      }
    } catch (error) {
      setMessage(formatError(error, 'Failed to refresh dashboard.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshDashboard();
  }, [session.user.id]);

  async function updateGender(nextGender: GenderOption) {
    if (!supabase) {
      setMessage('Supabase client is not configured.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ gender: nextGender })
        .eq('user_id', session.user.id);

      if (error) {
        setMessage(error.message);
      } else {
        setGender(nextGender);
        setMessage(`Profile gender set to ${nextGender}.`);
      }
    } catch (error) {
      setMessage(formatError(error, 'Failed to update gender.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setMessage('');
    try {
      await Promise.resolve(onSignOut());
    } catch (error) {
      setMessage(formatError(error, 'Sign out failed.'));
    }
  }

  async function pokeX() {
    setBusy(true);
    setMessage('');
    try {
      await logEvent('x_poked', { count: 1 }, 'home');
      setMessage('You poked X.');
    } catch (error) {
      setMessage(formatError(error, 'Failed to poke X.'));
    } finally {
      setBusy(false);
    }
  }

  async function editTask(taskId: string, currentTitle: string) {
    if (!supabase) {
      setMessage('Supabase client is not configured.');
      return;
    }
    const newTitle = `${currentTitle} (edited)`;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase
        .from('tasks')
        .update({ title: newTitle })
        .eq('id', taskId)
        .eq('user_id', session.user.id);

      if (error) {
        setMessage(error.message);
      } else {
        await logEvent('task_edited', { task_id: taskId, title: newTitle }, 'home');
        await refreshDashboard();
      }
    } catch (error) {
      setMessage(formatError(error, 'Failed to edit task.'));
    } finally {
      setBusy(false);
    }
  }

  async function deleteTask(taskId: string) {
    if (!supabase) {
      setMessage('Supabase client is not configured.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('delete_task', {
        p_task_id: taskId,
        p_client_event_id: Crypto.randomUUID(),
      });

      if (error) {
        setMessage(error.message);
      } else {
        try {
          await cancelTaskReminders(taskId);
        } catch (reminderError) {
          setMessage(`Task deleted, but reminder cancel failed: ${formatError(reminderError)}`);
          await refreshDashboard({ preserveMessage: true });
          return;
        }
        await refreshDashboard();
      }
    } catch (error) {
      setMessage(formatError(error, 'Failed to delete task.'));
    } finally {
      setBusy(false);
    }
  }

  async function createTask() {
    if (!supabase) {
      setMessage('Supabase client is not configured.');
      return;
    }
    const trimmedTitle = taskTitle.trim();
    const parsedEffort = Number.parseInt(effort, 10);
    if (!trimmedTitle || !Number.isInteger(parsedEffort) || parsedEffort < 1 || parsedEffort > 5) {
      setMessage('Enter a title and effort from 1 to 5.');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const today = localDateForTimezone(timezone);
      const { error } = await supabase.rpc('create_task', {
        p_title: trimmedTitle,
        p_kind: kind,
        p_effort: parsedEffort,
        p_important: important,
        p_schedule_time: scheduleTime.trim() || null,
        p_duration_min: null,
        p_recurrence: kind === 'routine' ? { days: [1, 2, 3, 4, 5, 6, 7] } : null,
        p_occurrence_date: kind === 'one_off' ? today : null,
      });

      if (error) {
        setMessage(error.message);
      } else {
        await logEvent('task_created', { title: trimmedTitle, kind, effort: parsedEffort, important }, 'home');
        setTaskTitle('');
        setScheduleTime('');
        setEffort('2');
        setImportant(false);
        await refreshDashboard();
      }
    } catch (error) {
      setMessage(formatError(error, 'Failed to create task.'));
    } finally {
      setBusy(false);
    }
  }

  async function setOccurrenceDone(occurrence: DeveloperOccurrence) {
    if (!supabase) {
      setMessage('Supabase client is not configured.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { error } = occurrence.status === 'done'
        ? await supabase.rpc('uncomplete_occurrence', {
            p_occurrence_id: occurrence.id,
            p_client_event_id: Crypto.randomUUID(),
          })
        : await supabase.rpc('complete_occurrence', {
            p_occurrence_id: occurrence.id,
            p_client_event_id: Crypto.randomUUID(),
          });

      if (error) {
        setMessage(error.message);
      } else {
        if (occurrence.status !== 'done') {
          try {
            await cancelTaskReminders(occurrence.task_id);
          } catch (reminderError) {
            setMessage(`Updated occurrence, but reminder cancel failed: ${formatError(reminderError)}`);
            await refreshDashboard({ preserveMessage: true });
            return;
          }
        }
        await refreshDashboard();
      }
    } catch (error) {
      setMessage(formatError(error, 'Failed to update occurrence.'));
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    if (!supabase) {
      setMessage('Supabase client is not configured.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.functions.invoke('delete-account');
      if (error) {
        setMessage(error.message);
        return;
      }

      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' });
      if (signOutError) {
        setMessage(signOutError.message);
        return;
      }
      setConfirmDelete(false);
    } catch (error) {
      setMessage(formatError(error, 'Failed to delete account.'));
    } finally {
      setBusy(false);
    }
  }

  const today = localDateForTimezone(timezone);

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>DEVELOPER HOME</Text>
          <Text style={styles.title}>Today</Text>
          <Text style={styles.body}>{today} · {timezone}</Text>
        </View>
        <View style={styles.controlRow}>
          {onBackHome && (
            <Pressable accessibilityRole="button" disabled={busy} onPress={onBackHome} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>← Home</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" disabled={busy} onPress={handleSignOut} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Sign out</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.stats}>
        <Stat label="XP" value={userState?.xp_total ?? 0} />
        <Stat label="Level" value={userState?.level ?? 1} />
        <Stat label="Coins" value={userState?.coins ?? 0} />
      </View>

      {!!message && <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Add task</Text>
        <TextInput
          accessibilityLabel="Task title"
          onChangeText={setTaskTitle}
          placeholder="Task title"
          placeholderTextColor="#728079"
          style={styles.input}
          value={taskTitle}
        />
        <View style={styles.controlRow}>
          <View style={styles.segment}>
            <ModeButton selected={kind === 'one_off'} title="One-off" onPress={() => setKind('one_off')} />
            <ModeButton selected={kind === 'routine'} title="Routine" onPress={() => setKind('routine')} />
          </View>
          <TextInput
            accessibilityLabel="Effort"
            keyboardType="number-pad"
            maxLength={1}
            onChangeText={setEffort}
            style={[styles.input, styles.effortInput]}
            value={effort}
          />
        </View>
        <TextInput
          accessibilityLabel="Schedule time (HH:MM)"
          onChangeText={setScheduleTime}
          placeholder="Schedule time HH:MM (e.g. 14:30, optional)"
          placeholderTextColor="#728079"
          style={styles.input}
          value={scheduleTime}
        />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: important }}
          onPress={() => setImportant((value) => !value)}
          style={styles.toggleRow}
        >
          <View style={[styles.checkbox, important && styles.checkboxChecked]} />
          <Text style={styles.body}>Important</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={createTask}
          style={({ pressed }) => [styles.primaryButton, busy && styles.disabled, pressed && styles.pressed]}
        >
          <Text style={styles.primaryButtonText}>{busy ? 'Please wait…' : 'Add task'}</Text>
        </Pressable>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Occurrences</Text>
          <Pressable accessibilityRole="button" onPress={() => void refreshDashboard()} style={styles.refreshButton}>
            <Text style={styles.refreshText}>Refresh</Text>
          </Pressable>
        </View>
        {loading ? (
          <ActivityIndicator color="#174d3c" />
        ) : occurrences.length === 0 ? (
          <Text style={styles.body}>No occurrences today.</Text>
        ) : (
          occurrences.map((occurrence) => (
            <View key={occurrence.id} style={styles.occurrenceRow}>
              <View style={styles.occurrenceDetails}>
                <Text style={styles.taskTitle}>{occurrence.title}</Text>
                <Text style={styles.meta}>
                  Effort {occurrence.effort}{occurrence.important ? ' · Important' : ''}
                  {occurrence.status === 'done' ? ` · +${occurrence.xp_awarded} XP · +${occurrence.coins_awarded} Coins` : ''}
                </Text>
              </View>
              <View style={styles.controlRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => editTask(occurrence.task_id, occurrence.title)}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Edit</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => deleteTask(occurrence.task_id)}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Delete</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || occurrence.status === 'skipped'}
                  onPress={() => setOccurrenceDone(occurrence)}
                  style={({ pressed }) => [
                    occurrence.status === 'done' ? styles.secondaryButton : styles.smallPrimaryButton,
                    (busy || occurrence.status === 'skipped') && styles.disabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={occurrence.status === 'done' ? styles.secondaryButtonText : styles.smallPrimaryButtonText}>
                    {occurrence.status === 'done' ? 'Undo' : occurrence.status === 'skipped' ? 'Skipped' : 'Done'}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Profile Gender (X Title)</Text>
        <Text style={styles.body}>Controls whether X addresses you as Mr, Miss, or no title.</Text>
        <View style={styles.segment}>
          <ModeButton selected={gender === 'male'} title="Male (Mr)" onPress={() => void updateGender('male')} />
          <ModeButton selected={gender === 'female'} title="Female (Miss)" onPress={() => void updateGender('female')} />
          <ModeButton selected={gender === 'unset'} title="Unset" onPress={() => void updateGender('unset')} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Task-Due Debug (Today)</Text>
        {taskDueDebug.length === 0 ? (
          <Text style={styles.body}>No scheduled tasks with a time today.</Text>
        ) : (
          taskDueDebug.map((item) => (
            <View key={item.taskId} style={styles.debugCard}>
              <Text style={styles.taskTitle}>{item.title} ({item.status})</Text>
              <Text style={styles.meta}>
                Scheduled: {item.scheduledTime ? item.scheduledTime.slice(0, 5) : new Date(item.scheduledAt).toLocaleTimeString()}
              </Text>
              <Text style={styles.meta}>
                Fired beats: {item.firedBeats.length > 0 ? item.firedBeats.join(', ') : 'None'}
              </Text>
              <Text style={styles.meta}>
                Next beat: {item.nextBeatLabel}
                {item.nextBeatAt ? ` at ${new Date(item.nextBeatAt).toLocaleTimeString()}` : ''}
              </Text>
              <Text style={styles.meta}>
                Suppressed: {item.suppressedReason ?? 'No (eligible)'}
              </Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>X Companion (Dev)</Text>
        <Text style={styles.body}>Tap below to test X interaction events.</Text>
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={pokeX}
          style={styles.primaryButton}
        >
          <Text style={styles.primaryButtonText}>Poke X</Text>
        </Pressable>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Account</Text>
        <Text style={styles.body}>{session.user.email}</Text>
        {confirmDelete ? (
          <View style={styles.confirmBox}>
            <Text style={styles.confirmText}>Permanently delete your account and all its data?</Text>
            <View style={styles.controlRow}>
              <Pressable disabled={busy} onPress={() => setConfirmDelete(false)} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Cancel</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={deleteAccount} style={styles.dangerButton}>
                <Text style={styles.dangerButtonText}>{busy ? 'Deleting…' : 'Delete permanently'}</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => setConfirmDelete(true)} style={styles.dangerButton}>
            <Text style={styles.dangerButtonText}>Delete account</Text>
          </Pressable>
        )}
      </View>

      {!!message && <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function ModeButton({ selected, title, onPress }: { selected: boolean; title: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ selected }} onPress={onPress} style={[styles.modeButton, selected && styles.modeButtonSelected]}>
      <Text style={[styles.modeButtonText, selected && styles.modeButtonTextSelected]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 48,
    backgroundColor: '#f3f5ef',
    gap: 18,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerText: { flex: 1 },
  eyebrow: { color: '#b04e34', fontSize: 12, fontWeight: '700', letterSpacing: 1.2, marginBottom: 6 },
  title: { color: '#172c24', fontSize: 30, fontWeight: '700' },
  body: { color: '#53655c', fontSize: 14, lineHeight: 20 },
  stats: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#c9d2cb', paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center', gap: 4 },
  statValue: { color: '#174d3c', fontSize: 22, fontWeight: '700' },
  statLabel: { color: '#53655c', fontSize: 12, fontWeight: '600' },
  section: { gap: 12, paddingVertical: 6 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: '#172c24', fontSize: 18, fontWeight: '700' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#b9c5bd',
    borderRadius: 6,
    backgroundColor: '#fff',
    color: '#172c24',
    fontSize: 16,
    paddingHorizontal: 12,
  },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  segment: { flex: 1, flexDirection: 'row', borderWidth: 1, borderColor: '#b9c5bd', borderRadius: 6, overflow: 'hidden' },
  effortInput: { width: 72, textAlign: 'center' },
  modeButton: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42, paddingHorizontal: 10 },
  modeButtonSelected: { backgroundColor: '#174d3c' },
  modeButtonText: { color: '#174d3c', fontSize: 14, fontWeight: '600' },
  modeButtonTextSelected: { color: '#fff' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  checkbox: { width: 20, height: 20, borderWidth: 1, borderColor: '#74837b', borderRadius: 3, backgroundColor: '#fff' },
  checkboxChecked: { backgroundColor: '#174d3c', borderColor: '#174d3c' },
  primaryButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: '#174d3c', borderRadius: 6, paddingHorizontal: 16 },
  primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  smallPrimaryButton: { minHeight: 38, minWidth: 72, alignItems: 'center', justifyContent: 'center', backgroundColor: '#174d3c', borderRadius: 6, paddingHorizontal: 12 },
  smallPrimaryButtonText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  secondaryButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#174d3c', borderRadius: 6, paddingHorizontal: 12 },
  secondaryButtonText: { color: '#174d3c', fontSize: 14, fontWeight: '600' },
  refreshButton: { padding: 8 },
  refreshText: { color: '#174d3c', fontSize: 14, fontWeight: '600' },
  occurrenceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderBottomWidth: 1, borderColor: '#d8dfd9', paddingVertical: 10 },
  occurrenceDetails: { flex: 1, gap: 4 },
  taskTitle: { color: '#172c24', fontSize: 16, fontWeight: '600' },
  meta: { color: '#68756e', fontSize: 12 },
  dangerButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#ad3f32', borderRadius: 6, paddingHorizontal: 14 },
  dangerButtonText: { color: '#9b3028', fontSize: 14, fontWeight: '700' },
  confirmBox: { gap: 12, padding: 14, borderWidth: 1, borderColor: '#ad3f32', borderRadius: 6, backgroundColor: '#fff' },
  debugCard: { gap: 4, padding: 12, borderWidth: 1, borderColor: '#c9d2cb', borderRadius: 6, backgroundColor: '#fff' },
  confirmText: { color: '#60251f', fontSize: 14, lineHeight: 20 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
  message: { color: '#874029', fontSize: 14, lineHeight: 20 },
});