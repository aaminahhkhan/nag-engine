import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import * as Crypto from 'expo-crypto';
import {
  buildBeatSchedule,
  type HomeTaskItem,
  type Nag,
  shouldPreemptInFlightNag,
  type TaskContext,
  type TaskDueDebugStatus,
  type UserState as EngineUserState,
  XSessionController,
} from '@foundation/core';
import { supabase } from './supabase';
import { logEvent } from './events';
import { cancelTaskReminders, syncAllTaskReminders } from './notifications';

export type GenderOption = 'male' | 'female' | 'unset';

export type ProfileData = {
  display_name: string | null;
  gender: GenderOption;
  timezone: string;
  intensity: number;
  quiet_hours_start: string | null;
  quiet_hours_end: string | null;
  nags_enabled: boolean;
};

export type UserStateData = {
  xp_total: number;
  level: number;
  coins: number;
  trust: number;
  streak_current: number;
  streak_best: number;
};

export type BubbleMessage = {
  id: string;
  text: string;
  ruleId: string;
};

export type CreateTaskInput = {
  title: string;
  kind: 'routine' | 'one_off';
  effort: number;
  important: boolean;
  scheduleTime: string;
};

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
  kind: 'routine' | 'one_off';
  effort: number;
  important: boolean;
  schedule_time?: string | null;
};

export function localDateForTimezone(timezone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (!year || !month || !day) {
    throw new Error('Could not determine the local date.');
  }
  return `${year}-${month}-${day}`;
}

export function formatError(error: unknown, fallback = 'Something went wrong.'): string {
  if (error instanceof Error && error.message) return error.message;
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  if (typeof error === 'string' && error.trim()) return error;
  return fallback;
}

function toEngineState(profile: ProfileData | null, userState: UserStateData | null): EngineUserState {
  const quietHours =
    profile?.quiet_hours_start && profile?.quiet_hours_end
      ? {
          start: profile.quiet_hours_start.slice(0, 5),
          end: profile.quiet_hours_end.slice(0, 5),
        }
      : null;

  return {
    trust: userState?.trust ?? 20,
    level: userState?.level ?? 1,
    coins: userState?.coins ?? 0,
    streak_current: userState?.streak_current ?? 0,
    streak_best: userState?.streak_best ?? 0,
    gender: profile?.gender ?? 'unset',
    intensity: profile?.intensity ?? 2,
    quiet_hours: quietHours,
    nags_enabled: profile?.nags_enabled ?? true,
  };
}

function toTaskContexts(items: HomeTaskItem[]): TaskContext[] {
  return items.map((item) => ({
    id: item.task_id,
    title: item.title,
    scheduled_time: item.schedule_time,
    scheduled_at: item.scheduled_at,
    occurrence_date: item.occurrence_date,
    status: item.status,
    important: item.important,
  }));
}

export function useLifeQuestData(session: Session, currentScreen: string) {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [userState, setUserState] = useState<UserStateData | null>(null);
  const [occurrences, setOccurrences] = useState<HomeTaskItem[]>([]);
  const [timezone, setTimezone] = useState('UTC');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bubbles, setBubbles] = useState<BubbleMessage[]>([]);
  const [activeRuleId, setActiveRuleId] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => new Date());

  const controllerRef = useRef<XSessionController>(new XSessionController());
  const beatTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const pendingBeatsCountRef = useRef(0);
  const activeRuleIdRef = useRef<string | null>(null);
  const latestRef = useRef({
    profile: null as ProfileData | null,
    userState: null as UserStateData | null,
    occurrences: [] as HomeTaskItem[],
    screen: currentScreen,
  });

  latestRef.current = {
    profile,
    userState,
    occurrences,
    screen: currentScreen,
  };

  const clearBeatTimers = useCallback(() => {
    for (const timer of beatTimersRef.current) {
      clearTimeout(timer);
    }
    beatTimersRef.current = [];
    pendingBeatsCountRef.current = 0;
  }, []);

  useEffect(() => {
    return () => clearBeatTimers();
  }, [clearBeatTimers]);

  const presentNag = useCallback(
    (nag: Nag | null, screen: string) => {
      if (!nag || nag.beats.length === 0) return;

      // Never let a lower-priority nag (e.g. poke) cancel an in-flight higher-priority
      // multi-beat nag (e.g. B1_task_due_unmarked waiting for Beat 3).
      if (!shouldPreemptInFlightNag(activeRuleIdRef.current, nag.rule_id, pendingBeatsCountRef.current > 0)) {
        return;
      }

      clearBeatTimers();
      activeRuleIdRef.current = nag.rule_id;
      setActiveRuleId(nag.rule_id);
      setBubbles([]);

      void logEvent('nag_shown', { rule_id: nag.rule_id }, screen);

      const schedule = buildBeatSchedule(nag);
      const nagNonce = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      for (const beat of schedule) {
        if (beat.showAtOffsetMs === 0) {
          setBubbles((prev) => [
            ...prev,
            { id: `${nagNonce}-${beat.index}`, text: beat.text, ruleId: nag.rule_id },
          ]);
        } else {
          pendingBeatsCountRef.current += 1;
          const timer = setTimeout(() => {
            pendingBeatsCountRef.current = Math.max(0, pendingBeatsCountRef.current - 1);
            setBubbles((prev) => [
              ...prev,
              { id: `${nagNonce}-${beat.index}`, text: beat.text, ruleId: nag.rule_id },
            ]);
          }, beat.showAtOffsetMs);
          beatTimersRef.current.push(timer);
        }
      }
    },
    [clearBeatTimers]
  );

  const runDueTaskCheck = useCallback(
    (overrideOccurrences?: HomeTaskItem[], overrideProfile?: ProfileData | null, overrideState?: UserStateData | null) => {
      const now = new Date();
      setNowTick(now);

      const activeOccurrences = overrideOccurrences ?? latestRef.current.occurrences;
      const activeProfile = overrideProfile !== undefined ? overrideProfile : latestRef.current.profile;
      const activeState = overrideState !== undefined ? overrideState : latestRef.current.userState;
      const screen = latestRef.current.screen;

      if (activeOccurrences.length === 0) return;

      const nag = controllerRef.current.evaluateDueTasks({
        now,
        screen,
        state: toEngineState(activeProfile, activeState),
        tasks: toTaskContexts(activeOccurrences),
      });

      if (nag) {
        presentNag(nag, screen);
      }
    },
    [presentNag]
  );

  const refreshData = useCallback(
    async (options?: { silent?: boolean }) => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        setLoading(false);
        return;
      }

      if (!options?.silent) {
        setLoading(true);
      }
      setError(null);

      try {
        const { data: profileRow, error: profileError } = await supabase
          .from('profiles')
          .select('display_name, gender, timezone, intensity, quiet_hours_start, quiet_hours_end, nags_enabled')
          .eq('user_id', session.user.id)
          .single();

        if (profileError) {
          setError(profileError.message);
          return;
        }

        let activeTimezone = profileRow.timezone || 'UTC';
        if (activeTimezone === 'UTC') {
          const deviceTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
          if (deviceTimezone !== 'UTC') {
            const { error: tzError } = await supabase
              .from('profiles')
              .update({ timezone: deviceTimezone })
              .eq('user_id', session.user.id)
              .eq('timezone', 'UTC');
            if (!tzError) {
              activeTimezone = deviceTimezone;
            }
          }
        }
        setTimezone(activeTimezone);

        const nextProfile: ProfileData = {
          display_name: profileRow.display_name ?? null,
          gender: (profileRow.gender as GenderOption) || 'unset',
          timezone: activeTimezone,
          intensity: profileRow.intensity ?? 2,
          quiet_hours_start: profileRow.quiet_hours_start ?? null,
          quiet_hours_end: profileRow.quiet_hours_end ?? null,
          nags_enabled: profileRow.nags_enabled ?? true,
        };
        setProfile(nextProfile);

        const occurrenceDate = localDateForTimezone(activeTimezone);
        const { error: ensureError } = await supabase.rpc('ensure_occurrences', {
          p_date: occurrenceDate,
        });
        if (ensureError) {
          setError(ensureError.message);
          return;
        }

        const { data: occurrenceData, error: occurrenceError } = await supabase
          .from('task_occurrences')
          .select('id, task_id, occurrence_date, status, xp_awarded, coins_awarded, scheduled_at')
          .eq('occurrence_date', occurrenceDate)
          .order('scheduled_at', { ascending: true, nullsFirst: false });

        if (occurrenceError) {
          setError(occurrenceError.message);
          return;
        }

        const occurrenceRows = (occurrenceData ?? []) as OccurrenceRow[];
        const taskIds = [...new Set(occurrenceRows.map((row) => row.task_id))];
        let taskRows: TaskRow[] = [];

        if (taskIds.length > 0) {
          const { data: taskData, error: taskError } = await supabase
            .from('tasks')
            .select('id, title, kind, effort, important, schedule_time')
            .in('id', taskIds)
            .is('archived_at', null);

          if (taskError) {
            setError(taskError.message);
            return;
          }
          taskRows = (taskData ?? []) as TaskRow[];
        }

        const tasksById = new Map(taskRows.map((task) => [task.id, task]));
        const mergedOccurrences: HomeTaskItem[] = occurrenceRows.flatMap((occurrence) => {
          const task = tasksById.get(occurrence.task_id);
          return task
            ? [
                {
                  id: occurrence.id,
                  task_id: occurrence.task_id,
                  title: task.title,
                  kind: task.kind,
                  effort: task.effort,
                  important: task.important,
                  schedule_time: task.schedule_time,
                  scheduled_at: occurrence.scheduled_at,
                  occurrence_date: occurrence.occurrence_date,
                  status: occurrence.status,
                  xp_awarded: occurrence.xp_awarded,
                  coins_awarded: occurrence.coins_awarded,
                },
              ]
            : [];
        });
        setOccurrences(mergedOccurrences);

        const { data: stateRow, error: stateError } = await supabase
          .from('user_state')
          .select('xp_total, level, coins, trust, streak_current, streak_best')
          .eq('user_id', session.user.id)
          .single();

        let nextState: UserStateData | null = null;
        if (stateError) {
          setError(stateError.message);
        } else {
          nextState = stateRow as UserStateData;
          setUserState(nextState);
        }

        // Sync native reminders (no-op on web)
        try {
          await syncAllTaskReminders(
            toTaskContexts(mergedOccurrences),
            toEngineState(nextProfile, nextState)
          );
        } catch (reminderError) {
          setError(`Notification sync failed: ${formatError(reminderError)}`);
        }

        // Run task_due check after load/task change
        runDueTaskCheck(mergedOccurrences, nextProfile, nextState);
      } catch (err) {
        setError(formatError(err, 'Failed to load your tasks.'));
      } finally {
        setLoading(false);
      }
    },
    [session.user.id, runDueTaskCheck]
  );

  // Initial load
  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  // 30s tick + app/window focus check for task_due nags while app is open
  useEffect(() => {
    const interval = setInterval(() => {
      runDueTaskCheck();
    }, 30_000);

    const appSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        runDueTaskCheck();
      }
    });

    const handleWebFocus = () => {
      runDueTaskCheck();
    };
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.addEventListener('focus', handleWebFocus);
    }

    return () => {
      clearInterval(interval);
      appSub.remove();
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.removeEventListener('focus', handleWebFocus);
      }
    };
  }, [runDueTaskCheck]);

  const pokeX = useCallback(async () => {
    setError(null);
    try {
      const now = new Date();
      await logEvent('x_poked', { count: 1 }, latestRef.current.screen);

      const nag = controllerRef.current.recordPoke({
        now,
        screen: latestRef.current.screen,
        state: toEngineState(latestRef.current.profile, latestRef.current.userState),
        tasks: toTaskContexts(latestRef.current.occurrences),
      });
      presentNag(nag, latestRef.current.screen);
    } catch (err) {
      setError(formatError(err, 'Failed to poke X.'));
    }
  }, [presentNag]);

  const toggleOccurrence = useCallback(
    async (occurrence: HomeTaskItem) => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return;
      }

      const now = new Date();
      if (controllerRef.current.isTaskLocked(occurrence.task_id, now)) {
        setError(`Marking "${occurrence.title}" is temporarily locked.`);
        return;
      }

      setBusy(true);
      setError(null);
      try {
        const nextStatus: 'done' | 'pending' = occurrence.status === 'done' ? 'pending' : 'done';
        const clientEventId = Crypto.randomUUID();

        // Server RPC transactionally logs task_completed / task_uncompleted once.
        const { error: rpcError } =
          occurrence.status === 'done'
            ? await supabase.rpc('uncomplete_occurrence', {
                p_occurrence_id: occurrence.id,
                p_client_event_id: clientEventId,
              })
            : await supabase.rpc('complete_occurrence', {
                p_occurrence_id: occurrence.id,
                p_client_event_id: clientEventId,
              });

        if (rpcError) {
          setError(rpcError.message);
          return;
        }

        if (nextStatus === 'done') {
          try {
            await cancelTaskReminders(occurrence.task_id);
          } catch (reminderError) {
            setError(`Task updated, but reminder cancel failed: ${formatError(reminderError)}`);
          }
        }

        // Feed the toggle into the in-memory rules engine (without double-logging to DB)
        const updatedTasks = latestRef.current.occurrences.map((item) =>
          item.id === occurrence.id ? { ...item, status: nextStatus } : item
        );
        const { nag, requiresUnmark } = controllerRef.current.recordTaskToggle({
          taskId: occurrence.task_id,
          occurrenceId: occurrence.id,
          taskTitle: occurrence.title,
          nextStatus,
          now: new Date(),
          screen: latestRef.current.screen,
          state: toEngineState(latestRef.current.profile, latestRef.current.userState),
          tasks: toTaskContexts(updatedTasks),
        });

        // If 6-flip lock fired while the task was marked done, immediately uncomplete it
        // so XP and Coins reverse exactly and the task ends up UNMARKED and locked.
        if (requiresUnmark) {
          const { error: revertError } = await supabase.rpc('uncomplete_occurrence', {
            p_occurrence_id: occurrence.id,
            p_client_event_id: Crypto.randomUUID(),
          });
          if (revertError) {
            setError(`Flip lock triggered, but undo failed: ${revertError.message}`);
          }
        }

        if (nag) {
          presentNag(nag, latestRef.current.screen);
        }

        await refreshData({ silent: true });
      } catch (err) {
        setError(formatError(err, 'Failed to update task.'));
      } finally {
        setBusy(false);
      }
    },
    [presentNag, refreshData]
  );

  const createTask = useCallback(
    async (input: CreateTaskInput): Promise<boolean> => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return false;
      }

      const trimmedTitle = input.title.trim();
      if (!trimmedTitle || !Number.isInteger(input.effort) || input.effort < 1 || input.effort > 5) {
        setError('Enter a title and effort from 1 to 5.');
        return false;
      }

      setBusy(true);
      setError(null);
      try {
        const today = localDateForTimezone(timezone);
        const { error: rpcError } = await supabase.rpc('create_task', {
          p_title: trimmedTitle,
          p_kind: input.kind,
          p_effort: input.effort,
          p_important: input.important,
          p_schedule_time: input.scheduleTime.trim() || null,
          p_duration_min: null,
          p_recurrence: input.kind === 'routine' ? { days: [1, 2, 3, 4, 5, 6, 7] } : null,
          p_occurrence_date: input.kind === 'one_off' ? today : null,
        });

        if (rpcError) {
          setError(rpcError.message);
          return false;
        }

        await logEvent(
          'task_created',
          { title: trimmedTitle, kind: input.kind, effort: input.effort, important: input.important },
          latestRef.current.screen
        );
        await refreshData({ silent: true });
        return true;
      } catch (err) {
        setError(formatError(err, 'Failed to create task.'));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [refreshData, timezone]
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      if (!supabase) {
        setError('Supabase client is not configured.');
        return;
      }

      setBusy(true);
      setError(null);
      try {
        // delete_task RPC logs task_deleted once server-side.
        const { error: rpcError } = await supabase.rpc('delete_task', {
          p_task_id: taskId,
          p_client_event_id: Crypto.randomUUID(),
        });

        if (rpcError) {
          setError(rpcError.message);
          return;
        }

        try {
          await cancelTaskReminders(taskId);
        } catch (reminderError) {
          setError(`Task deleted, but reminder cancel failed: ${formatError(reminderError)}`);
        }

        await refreshData({ silent: true });
      } catch (err) {
        setError(formatError(err, 'Failed to delete task.'));
      } finally {
        setBusy(false);
      }
    },
    [refreshData]
  );

  const dismissBubbles = useCallback(() => {
    clearBeatTimers();
    if (activeRuleId) {
      void logEvent('nag_dismissed', { rule_id: activeRuleId }, latestRef.current.screen);
    }
    activeRuleIdRef.current = null;
    setActiveRuleId(null);
    setBubbles([]);
  }, [activeRuleId, clearBeatTimers]);

  const isTaskLocked = useCallback((taskId: string) => {
    return controllerRef.current.isTaskLocked(taskId, new Date());
  }, []);

  const taskDueDebug: TaskDueDebugStatus[] = controllerRef.current.inspectTaskDueStatuses({
    now: nowTick,
    screen: currentScreen,
    state: toEngineState(profile, userState),
    tasks: toTaskContexts(occurrences),
    activeNagRuleId: activeRuleId,
    hasPendingBeats: pendingBeatsCountRef.current > 0,
  });

  const displayName =
    profile?.display_name?.trim() ||
    session.user.email?.split('@')[0] ||
    'Adventurer';

  return {
    profile,
    displayName,
    userState,
    occurrences,
    timezone,
    todayDate: localDateForTimezone(timezone, nowTick),
    now: nowTick,
    loading,
    busy,
    error,
    clearError: () => setError(null),
    bubbles,
    dismissBubbles,
    refreshData,
    pokeX,
    toggleOccurrence,
    createTask,
    deleteTask,
    isTaskLocked,
    taskDueDebug,
  };
}
