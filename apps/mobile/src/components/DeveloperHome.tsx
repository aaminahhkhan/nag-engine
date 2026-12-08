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
import {
  computeAddOffsetMinutes,
  computeOffsetToNextPrayer,
  computeOffsetToTomorrow0005,
  DEFAULT_LIVE_CONFIG,
  parseLiveConfig,
  type LiveConfigValues,
  type ManualScenarioDefinition,
  type PrayerOccurrenceItem,
  type PromiseItem,
  type ScenarioSetupAction,
  type TaskDueDebugStatus,
} from '@foundation/core';
import ScenarioRunnerTab from './ScenarioRunnerTab';
import { supabase } from '../lib/supabase';
import { logEvent } from '../lib/events';
import { cancelTaskReminders, syncAllTaskReminders } from '../lib/notifications';
import type {
  BubbleMessage,
  ProfileData,
  UserStateData,
} from '../lib/useLifeQuestData';

type TaskKind = 'routine' | 'one_off';
type GenderOption = 'male' | 'female' | 'unset';
type DevTab = 'scenarios' | 'tests' | 'tasks' | 'prayers' | 'logs' | 'account';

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

type EventRow = {
  id: string;
  type: string;
  screen: string | null;
  occurred_at: string;
  payload: Record<string, unknown> | null;
};

type NagLogRow = {
  id: string;
  rule_id: string;
  line_text: string | null;
  delivered_via: string;
  shown_at: string;
};

type LedgerRow = {
  id: string;
  delta: number;
  reason: string;
  ref_type: string | null;
  created_at: string;
};

type DeveloperHomeProps = {
  session: Session;
  onSignOut: () => void;
  onBackHome?: () => void;
  onOpenPromises?: () => void;
  onOpenAgenda?: () => void;
  userStateLive?: UserStateData | null;
  profileLive?: ProfileData | null;
  promisesLive?: PromiseItem[];
  prayersLive?: PrayerOccurrenceItem[];
  cooldownRemainingMs?: number;
  bubblesLive?: BubbleMessage[];
  onSimulateEarlyPrayer?: () => void;
  onDevUnlockPrayers?: () => void;
  onTriggerShutdownTest?: () => void;
  onSeedThreeTasks?: () => void;
  onAddScheduledTaskOffset?: (offsetMinutes: number, title: string, durationMinutes?: number) => Promise<boolean>;
  onBurstPokeX?: (count: number) => void;
  onResetOnboarding?: () => Promise<boolean>;
  onSeedSamplePromises?: () => Promise<void>;
  onEvaluatePromises?: () => Promise<Record<string, unknown> | null>;
  onCloseToday?: () => Promise<Record<string, unknown> | null>;
  onRecordPromiseResult?: (promise: PromiseItem, result: 'kept' | 'broken') => Promise<void>;
  onEndPromise?: (promiseId: string) => Promise<void>;
  taskDueDebug?: TaskDueDebugStatus[];
  devClockOffsetMinutes?: number;
  devClockBanner?: string | null;
  onSetDevClockOffset?: (offsetMinutes: number) => Promise<boolean>;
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

function getTrustTierLabel(trust: number): string {
  if (trust < 25) return 'sus';
  if (trust < 50) return 'wary';
  if (trust < 75) return 'grudging';
  return 'warm';
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function DeveloperHome({
  session,
  onSignOut,
  onBackHome,
  onOpenPromises,
  onOpenAgenda,
  userStateLive,
  profileLive,
  promisesLive = [],
  prayersLive = [],
  cooldownRemainingMs = 0,
  bubblesLive = [],
  onSimulateEarlyPrayer,
  onDevUnlockPrayers,
  onTriggerShutdownTest,
  onSeedThreeTasks,
  onAddScheduledTaskOffset,
  onBurstPokeX,
  onResetOnboarding,
  onSeedSamplePromises,
  onEvaluatePromises,
  onCloseToday,
  onRecordPromiseResult,
  onEndPromise,
  taskDueDebug = [],
  devClockOffsetMinutes = 0,
  devClockBanner = null,
  onSetDevClockOffset,
}: DeveloperHomeProps) {
  const [activeTab, setActiveTab] = useState<DevTab>('tests');
  const [occurrences, setOccurrences] = useState<DeveloperOccurrence[]>([]);
  const [userState, setUserState] = useState<UserStateData | null>(userStateLive ?? null);
  const [timezone, setTimezone] = useState(profileLive?.timezone || 'UTC');
  const [gender, setGender] = useState<GenderOption>(profileLive?.gender || 'unset');
  const [onboardedAt, setOnboardedAt] = useState<string | null>(profileLive?.onboarded_at ?? null);
  const [prayerLat, setPrayerLat] = useState('');
  const [prayerLng, setPrayerLng] = useState('');
  const [prayerMethod, setPrayerMethod] = useState('1');
  const [prayerSchool, setPrayerSchool] = useState('1');
  const [devTrustValue, setDevTrustValue] = useState('28');
  const [devSeedDays, setDevSeedDays] = useState('7');
  const [devSeedRatio, setDevSeedRatio] = useState('1.0');
  const [taskTitle, setTaskTitle] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [effort, setEffort] = useState('2');
  const [kind, setKind] = useState<TaskKind>('one_off');
  const [important, setImportant] = useState(false);

  // Logs & Ledgers inspector state
  const [recentEvents, setRecentEvents] = useState<EventRow[]>([]);
  const [recentNags, setRecentNags] = useState<NagLogRow[]>([]);
  const [ledgerType, setLedgerType] = useState<'trust' | 'xp' | 'coin'>('trust');
  const [recentLedger, setRecentLedger] = useState<LedgerRow[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmSafeReset, setConfirmSafeReset] = useState(false);
  const [safeResetText, setSafeResetText] = useState('');
  const [liveConfig, setLiveConfig] = useState<LiveConfigValues>(DEFAULT_LIVE_CONFIG);
  const [message, setMessage] = useState('');

  function notifyOtherTabs() {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem('lifequest_dev_sync_ts', String(Date.now()));
      } catch {
        // ignore storage errors
      }
    }
  }

  async function refreshDashboard(options?: { preserveMessage?: boolean }) {
    notifyOtherTabs();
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
        .select('timezone, gender, prayer_location, onboarded_at')
        .eq('user_id', session.user.id)
        .single();

      if (profileError) {
        setMessage(profileError.message);
        return;
      }

      const { data: cfgRows } = await supabase.from('config').select('key, value');
      if (cfgRows) {
        setLiveConfig(parseLiveConfig(cfgRows as Array<{ key: string; value: unknown }>));
      }

      setGender((profile.gender as GenderOption) || 'unset');
      setOnboardedAt((profile.onboarded_at as string | null) ?? null);
      const loc = (profile.prayer_location as Record<string, unknown> | null) ?? null;
      if (loc) {
        if (loc.lat !== undefined && loc.lat !== null) setPrayerLat(String(loc.lat));
        if (loc.lng !== undefined && loc.lng !== null) setPrayerLng(String(loc.lng));
        if (loc.method !== undefined && loc.method !== null) setPrayerMethod(String(loc.method));
        if (loc.school !== undefined && loc.school !== null) setPrayerSchool(String(loc.school));
      }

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
        .select('xp_total, level, coins, trust, streak_current, streak_best, cooldown_until, shutdowns_today')
        .eq('user_id', session.user.id)
        .single();

      if (stateError) setMessage(stateError.message);
      else setUserState(state as UserStateData);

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
          trust: (state as UserStateData | null)?.trust ?? 20,
          level: (state as UserStateData | null)?.level || 1,
          gender: (profile.gender as GenderOption) || 'unset',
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

  async function refreshLogs(selectedLedger: 'trust' | 'xp' | 'coin' = ledgerType) {
    if (!supabase) return;
    setLogsLoading(true);
    try {
      const ledgerTable =
        selectedLedger === 'trust'
          ? 'trust_ledger'
          : selectedLedger === 'xp'
            ? 'xp_ledger'
            : 'coin_ledger';

      const [eventsRes, nagsRes, ledgerRes] = await Promise.all([
        supabase
          .from('events')
          .select('id, type, screen, occurred_at, payload')
          .eq('user_id', session.user.id)
          .order('occurred_at', { ascending: false })
          .limit(15),
        supabase
          .from('nag_log')
          .select('id, rule_id, line_text, delivered_via, shown_at')
          .eq('user_id', session.user.id)
          .order('shown_at', { ascending: false })
          .limit(10),
        supabase
          .from(ledgerTable)
          .select('id, delta, reason, ref_type, created_at')
          .eq('user_id', session.user.id)
          .order('created_at', { ascending: false })
          .limit(10),
      ]);

      if (!eventsRes.error) setRecentEvents((eventsRes.data ?? []) as EventRow[]);
      if (!nagsRes.error) setRecentNags((nagsRes.data ?? []) as NagLogRow[]);
      if (!ledgerRes.error) setRecentLedger((ledgerRes.data ?? []) as LedgerRow[]);
    } catch (error) {
      setMessage(formatError(error, 'Failed to load logs.'));
    } finally {
      setLogsLoading(false);
    }
  }

  useEffect(() => {
    void refreshDashboard();
  }, [session.user.id]);

  useEffect(() => {
    if (activeTab === 'logs') {
      void refreshLogs(ledgerType);
    }
  }, [activeTab, ledgerType]);

  async function updateGender(nextGender: GenderOption) {
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ gender: nextGender })
        .eq('user_id', session.user.id);
      if (error) setMessage(error.message);
      else {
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

  async function editTask(taskId: string, currentTitle: string) {
    if (!supabase) return;
    const newTitle = `${currentTitle} (edited)`;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase
        .from('tasks')
        .update({ title: newTitle })
        .eq('id', taskId)
        .eq('user_id', session.user.id);
      if (error) setMessage(error.message);
      else {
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
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase.rpc('delete_task', {
        p_task_id: taskId,
        p_client_event_id: Crypto.randomUUID(),
      });
      if (error) setMessage(error.message);
      else {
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
    if (!supabase) return;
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

      if (error) setMessage(error.message);
      else {
        await logEvent('task_created', { title: trimmedTitle, kind, effort: parsedEffort, important }, 'home');
        setTaskTitle('');
        setScheduleTime('');
        setEffort('2');
        setImportant(false);
        setMessage(`Created task "${trimmedTitle}".`);
        await refreshDashboard({ preserveMessage: true });
      }
    } catch (error) {
      setMessage(formatError(error, 'Failed to create task.'));
    } finally {
      setBusy(false);
    }
  }

  async function setOccurrenceDone(occurrence: DeveloperOccurrence) {
    if (!supabase) return;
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

      if (error) setMessage(error.message);
      else {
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
    if (!supabase) return;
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

  async function savePrayerLocation(override?: { lat: number; lng: number; method: number; school: number }) {
    if (!supabase) return;
    const lat = override ? override.lat : Number(prayerLat);
    const lng = override ? override.lng : Number(prayerLng);
    const method = override ? override.method : Number(prayerMethod);
    const school = override ? override.school : Number(prayerSchool);

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setMessage('Enter valid latitude (-90..90) and longitude (-180..180).');
      return;
    }

    setBusy(true);
    setMessage('');
    try {
      const nextLoc = {
        lat,
        lng,
        method: Number.isInteger(method) ? method : 1,
        school: school === 0 || school === 1 ? school : 1,
        enabled: true,
      };
      const { error } = await supabase
        .from('profiles')
        .update({ prayer_location: nextLoc })
        .eq('user_id', session.user.id);
      if (error) {
        setMessage(error.message);
        return;
      }
      setPrayerLat(String(nextLoc.lat));
      setPrayerLng(String(nextLoc.lng));
      setPrayerMethod(String(nextLoc.method));
      setPrayerSchool(String(nextLoc.school));
      setMessage(`Saved prayer_location (${nextLoc.lat}, ${nextLoc.lng}, method ${nextLoc.method}, school ${nextLoc.school}).`);
    } finally {
      setBusy(false);
    }
  }

  async function runDevSetTrust(value?: number) {
    if (!supabase) return;
    const parsed = value !== undefined ? value : Number(devTrustValue);
    if (!Number.isFinite(parsed)) {
      setMessage('Enter a valid trust number.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.rpc('dev_set_trust', {
        p_value: Math.round(parsed),
      });
      if (error) {
        setMessage(error.message);
        return;
      }
      setDevTrustValue(String(data?.trust ?? parsed));
      setMessage(`Trust set to ${data?.trust} (ceiling ${data?.ceiling}).`);
      await refreshDashboard({ preserveMessage: true });
    } finally {
      setBusy(false);
    }
  }

  async function runDevSeedHistory(daysOverride?: number, ratioOverride?: number) {
    if (!supabase) return;
    const days = daysOverride !== undefined ? daysOverride : Number(devSeedDays);
    const ratio = ratioOverride !== undefined ? ratioOverride : Number(devSeedRatio);
    if (!Number.isFinite(days) || !Number.isFinite(ratio)) {
      setMessage('Enter valid days (1-60) and completion ratio (0.0-1.0).');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.rpc('dev_seed_history', {
        p_days: Math.round(days),
        p_completion_ratio: ratio,
      });
      if (error) {
        setMessage(error.message);
        return;
      }
      const closure = data?.last_closure;
      setMessage(
        `Seeded ${data?.days_seeded}d (ratio ${data?.completion_ratio}). Streak: ${closure?.streak_current} (best ${closure?.streak_best}), Trust: ${closure?.trust}.`,
      );
      await refreshDashboard({ preserveMessage: true });
    } finally {
      setBusy(false);
    }
  }

  async function runDevClearHistory() {
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await supabase.rpc('dev_clear_history');
      if (error) {
        setMessage(error.message);
        return;
      }
      setMessage(`Cleared all history & reset state (trust=${data?.trust ?? 20}, streak=0, cooldown=none).`);
      await refreshDashboard({ preserveMessage: true });
    } finally {
      setBusy(false);
    }
  }

  async function runDevTeaseDays(days: number) {
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const rpcName = days === 0 ? 'dev_clear_tease_days' : 'dev_seed_tease_days';
      const args = days === 0 ? {} : { n: days };
      const { error } = await supabase.rpc(rpcName, args);
      if (error) {
        setMessage(`${rpcName} failed: ${error.message}`);
        return;
      }
      setMessage(days === 0 ? 'Cleared tease days (fresh fatigue tier).' : `Seeded ${days} tease days.`);
      await refreshDashboard({ preserveMessage: true });
    } finally {
      setBusy(false);
    }
  }

  async function runEvaluatePromises() {
    if (!onEvaluatePromises) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await onEvaluatePromises();
      if (res) {
        setMessage(`evaluate_promises result: ${JSON.stringify(res)}`);
      }
      await refreshDashboard({ preserveMessage: true });
    } finally {
      setBusy(false);
    }
  }

  async function runCloseToday() {
    if (!onCloseToday) return;
    setBusy(true);
    setMessage('');
    try {
      const res = await onCloseToday();
      if (res) {
        setMessage(`close_day result: ${JSON.stringify(res)}`);
      }
      await refreshDashboard({ preserveMessage: true });
    } finally {
      setBusy(false);
    }
  }

  function shiftIsoDate(baseDate: string, deltaDays: number): string {
    const d = new Date(`${baseDate}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.toISOString().slice(0, 10);
  }

  async function runDevRpc(rpcName: string, params?: Record<string, unknown>, label?: string) {
    if (!supabase) return null;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = params
        ? await supabase.rpc(rpcName, params)
        : await supabase.rpc(rpcName);
      if (error) {
        setMessage(`${rpcName} failed: ${error.message}`);
        return null;
      }
      setMessage(`${label ?? rpcName}: ${JSON.stringify(data)}`);
      await refreshDashboard({ preserveMessage: true });
      return data;
    } catch (err) {
      setMessage(formatError(err, `${rpcName} failed.`));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function updateProfileDev(patch: Record<string, unknown>, label: string) {
    if (!supabase) return;
    setBusy(true);
    setMessage('');
    try {
      const { error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('user_id', session.user.id);
      if (error) {
        setMessage(`${label} failed: ${error.message}`);
        return;
      }
      setMessage(`${label} updated.`);
      await refreshDashboard({ preserveMessage: true });
    } catch (err) {
      setMessage(formatError(err, `${label} failed.`));
    } finally {
      setBusy(false);
    }
  }

  async function setQuietHoursAroundNow(enable: boolean) {
    if (!enable) {
      await updateProfileDev({ quiet_hours_start: null, quiet_hours_end: null }, 'Quiet hours cleared');
      return;
    }
    const now = new Date(Date.now() + devClockOffsetMinutes * 60_000);
    const startH = (now.getUTCHours() + 23) % 24;
    const endH = (now.getUTCHours() + 1) % 24;
    const fmt = (h: number) => `${String(h).padStart(2, '0')}:00`;
    await updateProfileDev(
      { quiet_hours_start: fmt(startH), quiet_hours_end: fmt(endH) },
      `Quiet hours set to ${fmt(startH)}–${fmt(endH)} UTC`
    );
  }

  async function runSafeResetTestData() {
    if (safeResetText.trim() !== 'RESET') return;
    setConfirmSafeReset(false);
    setSafeResetText('');
    await runDevRpc('dev_reset_my_test_data', undefined, 'Safe Reset My Test Data');
    if (onSetDevClockOffset && devClockOffsetMinutes !== 0) {
      await onSetDevClockOffset(0);
    }
  }

  async function runScenarioSetup(action: ScenarioSetupAction, scenario: ManualScenarioDefinition) {
    if (!supabase) return;
    setBusy(true);
    setMessage(`Running setup for ${scenario.id}…`);
    try {
      const baseToday = localDateForTimezone(timezone);
      if (onSetDevClockOffset) {
        await onSetDevClockOffset(0);
      }
      await supabase.rpc('dev_reset_my_test_data');

      switch (action) {
        case 'm2_normal_task':
          await supabase.from('profiles').update({ timezone: 'Asia/Karachi' }).eq('user_id', session.user.id);
          await supabase.rpc('dev_seed_tasks', { p_count: 1, p_effort: 2, p_important: false, p_kind: 'one_off' });
          break;
        case 'm2_important_level_boundary':
          await supabase.rpc('dev_set_xp', { p_xp_total: Math.max(0, liveConfig.level_xp_base - 5) });
          await supabase.rpc('dev_seed_tasks', { p_count: 1, p_effort: 4, p_important: true, p_kind: 'one_off' });
          break;
        case 'm2_trivial_rule':
          await supabase.rpc('dev_seed_trivial_completions', { p_count: liveConfig.trivial_full_xp_per_day });
          await supabase.rpc('dev_seed_tasks', { p_count: 1, p_effort: 1, p_important: false, p_kind: 'one_off' });
          break;
        case 'm2_edit_window':
          await supabase.rpc('dev_create_occurrence', { p_task_id: null, p_date: shiftIsoDate(baseToday, -(liveConfig.edit_window_days + 2)) });
          await supabase.rpc('dev_create_occurrence', { p_task_id: null, p_date: shiftIsoDate(baseToday, -1) });
          break;
        case 'm2_future_guard':
          await supabase.from('profiles').update({ timezone: 'America/Los_Angeles' }).eq('user_id', session.user.id);
          await supabase.rpc('dev_create_occurrence', { p_task_id: null, p_date: shiftIsoDate(baseToday, 1) });
          break;
        case 'm2_soft_delete':
          await supabase.rpc('dev_seed_tasks', { p_count: 2, p_effort: 2, p_important: false, p_kind: 'one_off' });
          await supabase.rpc('dev_mark_all_done');
          await supabase.rpc('dev_seed_tasks', { p_count: 1, p_effort: 1, p_important: false, p_kind: 'one_off' });
          break;
        case 'm3_idempotent_events':
        case 'm3_reload_persistence':
          await supabase.from('profiles').update({ timezone: 'UTC', gender: 'male' }).eq('user_id', session.user.id);
          await supabase.rpc('dev_seed_tasks', { p_count: 1, p_effort: 2, p_important: false, p_kind: 'one_off' });
          break;
        case 'm45_pokes_female_fresh':
          await supabase.from('profiles').update({ gender: 'female', nags_enabled: true }).eq('user_id', session.user.id);
          await supabase.rpc('dev_set_tease_tier', { p_tier: 'fresh' });
          break;
        case 'm45_pokes_male_tired':
          await supabase.from('profiles').update({ gender: 'male', nags_enabled: true }).eq('user_id', session.user.id);
          await supabase.rpc('dev_set_tease_tier', { p_tier: 'tired' });
          break;
        case 'm45_flip_lock_sus':
          await supabase.rpc('dev_set_tease_tier', { p_tier: 'fresh' });
          await supabase.rpc('dev_seed_tasks', { p_count: 1, p_effort: 2, p_important: false, p_kind: 'one_off' });
          break;
        case 'm45_flip_lock_exhausted':
          await supabase.rpc('dev_set_tease_tier', { p_tier: 'exhausted' });
          await supabase.rpc('dev_seed_tasks', { p_count: 1, p_effort: 2, p_important: false, p_kind: 'one_off' });
          break;
        case 'm45_task_due_beats':
          if (onAddScheduledTaskOffset) {
            await onAddScheduledTaskOffset(0, 'gym', 5);
          }
          break;
        case 'm45_quiet_hours_and_off':
          await setQuietHoursAroundNow(true);
          if (onAddScheduledTaskOffset) {
            await onAddScheduledTaskOffset(-6, 'quiet check');
          }
          break;
        case 'prayer_in_window_faisalabad':
          await supabase.rpc('dev_set_prayer_location_preset', { p_preset: 'faisalabad' });
          break;
        case 'prayer_late_london':
          await supabase.rpc('dev_set_prayer_location_preset', { p_preset: 'london' });
          if (onSetDevClockOffset) await onSetDevClockOffset(360);
          break;
        case 'prayer_early_lock_ny':
          await supabase.rpc('dev_set_prayer_location_preset', { p_preset: 'new_york' });
          break;
        case 'prayer_all_five_bonus':
          await supabase.rpc('dev_set_prayer_location_preset', { p_preset: 'faisalabad' });
          break;
        case 'm8a_good_day_streak':
          await supabase.rpc('dev_seed_history', { p_days: 7, p_completion_ratio: 1.0 });
          break;
        case 'm8a_bad_day_important':
          await supabase.rpc('dev_seed_history', { p_days: 3, p_completion_ratio: 1.0 });
          await supabase.rpc('dev_seed_tasks', { p_count: 1, p_effort: 2, p_important: true, p_kind: 'one_off', p_date: shiftIsoDate(baseToday, -1) });
          break;
        case 'm8a_zero_task_kiritimati':
          await supabase.from('profiles').update({ timezone: 'Pacific/Kiritimati' }).eq('user_id', session.user.id);
          await supabase.rpc('dev_seed_history', { p_days: 3, p_completion_ratio: 1.0 });
          break;
        case 'm8a_rare_praise_wary':
          await supabase.rpc('dev_set_xp', { p_xp_total: 100 });
          await supabase.rpc('dev_set_trust', { p_value: 26 });
          await supabase.rpc('dev_seed_tasks', { p_count: 2, p_effort: 2, p_important: false, p_kind: 'one_off' });
          break;
        case 'm8b_cooldown_1st':
          await supabase.rpc('dev_set_shutdowns_today', { p_count: 0 });
          await supabase.rpc('dev_clear_cooldown');
          break;
        case 'm8b_cooldown_escalate_midnight':
          await supabase.rpc('dev_set_shutdowns_today', { p_count: 1 });
          await supabase.rpc('dev_clear_cooldown');
          break;
        case 'm8b_fatigue_tiers':
          await supabase.rpc('dev_set_tease_tier', { p_tier: 'done' });
          break;
        case 'm8b_bulk_and_add_delete':
          await supabase.rpc('dev_seed_tasks', { p_count: 4, p_effort: 1, p_important: false, p_kind: 'one_off' });
          break;
        case 'm9_task_promise_kept':
          await supabase.rpc('dev_set_xp', { p_xp_total: 4500 });
          await supabase.rpc('dev_seed_tasks', { p_count: 2, p_effort: 2, p_important: false, p_kind: 'one_off' });
          await supabase.rpc('dev_mark_all_done');
          await supabase.rpc('create_promise', { p_text: 'Finish all daily tasks', p_check_type: 'task_linked' });
          break;
        case 'm9_broken_collateral_cap':
          await supabase.rpc('dev_set_xp', { p_xp_total: 4500 });
          await supabase.rpc('dev_set_trust', { p_value: 40 });
          await supabase.rpc('create_promise', { p_text: 'Daily tasks', p_check_type: 'task_linked' });
          await supabase.rpc('create_promise', { p_text: 'All 5 prayers', p_check_type: 'prayer_linked' });
          await supabase.rpc('create_promise', { p_text: 'Vow 1', p_check_type: 'vow' });
          await supabase.rpc('create_promise', { p_text: 'Vow 2', p_check_type: 'vow' });
          await supabase.rpc('create_promise', { p_text: 'Vow 3', p_check_type: 'vow' });
          break;
        case 'm9_vow_kept_and_cap':
          await supabase.rpc('create_promise', { p_text: 'No doomscrolling tonight', p_check_type: 'vow' });
          await supabase.rpc('create_promise', { p_text: 'Speak kindly today', p_check_type: 'vow' });
          break;
        case 'm9_vow_broke_and_guard':
          await supabase.rpc('create_promise', { p_text: 'No late caffeine', p_check_type: 'vow' });
          break;
        default:
          break;
      }

      setMessage(`Setup complete for ${scenario.id}. Follow the card instruction now.`);
      await refreshDashboard({ preserveMessage: true });
    } catch (err) {
      setMessage(`Setup ${scenario.id} failed: ${formatError(err)}`);
    } finally {
      setBusy(false);
    }
  }

  const today = localDateForTimezone(timezone);
  const effectiveState = userState ?? userStateLive;
  const level = effectiveState?.level ?? 1;
  const trust = effectiveState?.trust ?? 20;
  const trustCeiling = Math.min(100, 25 + 3 * level);
  const activePromises = promisesLive.filter((p) => p.status === 'active');
  const prayersDoneCount = prayersLive.filter((p) => p.status === 'done').length;
  const tasksDoneCount = occurrences.filter((o) => o.status === 'done').length;

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.eyebrow}>LIFEQUEST DEV TEST CENTER</Text>
          <Text style={styles.title}>Developer Tools</Text>
          <Text style={styles.body}>
            {today} · {timezone} · Gender: {gender}
          </Text>
        </View>
        <View style={styles.controlRow}>
          {onBackHome && (
            <Pressable accessibilityRole="button" disabled={busy} onPress={onBackHome} style={styles.primaryButtonCompact}>
              <Text style={styles.primaryButtonText}>← Home</Text>
            </Pressable>
          )}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void refreshDashboard()} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Refresh</Text>
          </Pressable>
        </View>
      </View>

      {/* Live HUD Stats */}
      <View style={styles.statsGrid}>
        <Stat label="Level" value={String(level)} />
        <Stat label="XP" value={String(effectiveState?.xp_total ?? 0)} />
        <Stat label="Coins" value={String(effectiveState?.coins ?? 0)} />
        <Stat label={`Trust (${getTrustTierLabel(trust)})`} value={`${trust}/${trustCeiling}`} />
        <Stat label="Streak" value={`${effectiveState?.streak_current ?? 0}d (best ${effectiveState?.streak_best ?? 0})`} />
        <Stat
          label="Cooldown"
          value={
            cooldownRemainingMs > 0
              ? `${Math.ceil(cooldownRemainingMs / 1000)}s`
              : `0s (${effectiveState?.shutdowns_today ?? 0} today)`
          }
        />
      </View>

      {/* Quick summary chips */}
      <View style={styles.summaryStrip}>
        <Text style={styles.summaryChip}>Tasks: {tasksDoneCount}/{occurrences.length}</Text>
        <Text style={styles.summaryChip}>Prayers: {prayersDoneCount}/5</Text>
        <Text style={styles.summaryChip}>Active Promises: {activePromises.length}</Text>
        <Text style={styles.summaryChip}>Onboarded: {onboardedAt ? 'Yes' : 'No'}</Text>
      </View>

      {!!message && (
        <View style={styles.messageBanner}>
          <Text accessibilityLiveRegion="polite" style={styles.message}>{message}</Text>
          <Pressable onPress={() => setMessage('')} style={styles.dismissBtn}>
            <Text style={styles.dismissBtnText}>✕</Text>
          </Pressable>
        </View>
      )}

      {/* Tab Bar */}
      <View style={styles.tabBar}>
        <TabButton active={activeTab === 'scenarios'} label="Scenarios" onPress={() => setActiveTab('scenarios')} />
        <TabButton active={activeTab === 'tests'} label="Quick Tests" onPress={() => setActiveTab('tests')} />
        <TabButton active={activeTab === 'tasks'} label="Tasks" onPress={() => setActiveTab('tasks')} />
        <TabButton active={activeTab === 'prayers'} label="Prayers" onPress={() => setActiveTab('prayers')} />
        <TabButton active={activeTab === 'logs'} label="Logs & Ledgers" onPress={() => setActiveTab('logs')} />
        <TabButton active={activeTab === 'account'} label="Account" onPress={() => setActiveTab('account')} />
      </View>

      {/* TAB 0: SCENARIO RUNNER (T3) */}
      {activeTab === 'scenarios' && (
        <View style={styles.tabContent}>
          <ScenarioRunnerTab
            busy={busy}
            liveConfig={liveConfig}
            onNotify={(msg) => setMessage(msg)}
            onRunSetup={runScenarioSetup}
          />
        </View>
      )}

      {/* TAB 1: QUICK TESTS (ALL BUILT REQUIREMENTS M1-M9) */}
      {activeTab === 'tests' && (
        <View style={styles.tabContent}>
          {/* T1: Dev Clock */}
          {!!onSetDevClockOffset && (
            <View style={styles.card}>
              <Text style={styles.cardBadge}>T1 · DEV CLOCK</Text>
              <Text style={styles.sectionTitle}>
                Dev Clock ({devClockBanner ?? 'Real Time · +0m'})
              </Text>
              <Text style={styles.body}>
                Shifts server public._now() and client DevClock together (only active when config.dev_tools_enabled = true).
              </Text>
              <View style={styles.rowWrap}>
                <ActionBtn
                  label="+1 hour"
                  onPress={() => void onSetDevClockOffset(computeAddOffsetMinutes(devClockOffsetMinutes, 60))}
                  disabled={busy}
                  tone="outline"
                />
                <ActionBtn
                  label="+1 day"
                  onPress={() => void onSetDevClockOffset(computeAddOffsetMinutes(devClockOffsetMinutes, 1440))}
                  disabled={busy}
                  tone="outline"
                />
                <ActionBtn
                  label="To next prayer"
                  onPress={() => {
                    const target = computeOffsetToNextPrayer(new Date(), devClockOffsetMinutes, prayersLive, 0);
                    if (target === null) {
                      setMessage('No upcoming prayer window found today.');
                    } else {
                      void onSetDevClockOffset(target);
                    }
                  }}
                  disabled={busy}
                  tone="outline"
                />
                <ActionBtn
                  label="Just before next prayer"
                  onPress={() => {
                    const target = computeOffsetToNextPrayer(new Date(), devClockOffsetMinutes, prayersLive, 2);
                    if (target === null) {
                      setMessage('No upcoming prayer window found today.');
                    } else {
                      void onSetDevClockOffset(target);
                    }
                  }}
                  disabled={busy}
                  tone="outline"
                />
                <ActionBtn
                  label="Tomorrow 00:05"
                  onPress={() =>
                    void onSetDevClockOffset(computeOffsetToTomorrow0005(new Date(), devClockOffsetMinutes, timezone))
                  }
                  disabled={busy}
                  tone="outline"
                />
                <ActionBtn
                  label="Reset Clock"
                  onPress={() => void onSetDevClockOffset(0)}
                  disabled={busy || devClockOffsetMinutes === 0}
                  tone="secondary"
                />
              </View>
            </View>
          )}

          {/* T2: Complete Dev Tools Matrix */}
          <View style={styles.card}>
            <Text style={styles.cardBadge}>T2 · DEV TOOLS</Text>
            <Text style={styles.sectionTitle}>Tasks, XP/Coins, Timezones, Teasing, Prayers & Profile</Text>

            <Text style={styles.subLabel}>Tasks & Occurrences</Text>
            <View style={styles.rowWrap}>
              <ActionBtn label="Seed 3 E2" onPress={() => void runDevRpc('dev_seed_tasks', { p_count: 3, p_effort: 2, p_important: false })} disabled={busy} tone="outline" />
              <ActionBtn label="Seed 1 E4 ★" onPress={() => void runDevRpc('dev_seed_tasks', { p_count: 1, p_effort: 4, p_important: true })} disabled={busy} tone="outline" />
              <ActionBtn label="Seed 3 Trivial Done" onPress={() => void runDevRpc('dev_seed_trivial_completions', { p_count: 3 })} disabled={busy} tone="outline" />
              <ActionBtn label="Past Inside Window (-1d)" onPress={() => void runDevRpc('dev_create_occurrence', { p_task_id: null, p_date: shiftIsoDate(today, -1) })} disabled={busy} tone="outline" />
              <ActionBtn label="Past Outside Window (-5d)" onPress={() => void runDevRpc('dev_create_occurrence', { p_task_id: null, p_date: shiftIsoDate(today, -5) })} disabled={busy} tone="outline" />
              <ActionBtn label="Future (+1d)" onPress={() => void runDevRpc('dev_create_occurrence', { p_task_id: null, p_date: shiftIsoDate(today, 1) })} disabled={busy} tone="outline" />
              <ActionBtn label="Mark All Done" onPress={() => void runDevRpc('dev_mark_all_done')} disabled={busy} tone="secondary" />
            </View>

            <Text style={styles.subLabel}>XP, Coins & Level Boundaries</Text>
            <View style={styles.rowWrap}>
              <ActionBtn label={`XP Below Lv.2 (${liveConfig.level_xp_base - 5})`} onPress={() => void runDevRpc('dev_set_xp', { p_xp_total: Math.max(0, liveConfig.level_xp_base - 5) })} disabled={busy} tone="outline" />
              <ActionBtn label={`XP Above Lv.2 (${liveConfig.level_xp_base + 5})`} onPress={() => void runDevRpc('dev_set_xp', { p_xp_total: liveConfig.level_xp_base + 5 })} disabled={busy} tone="outline" />
              <ActionBtn label="+25 Coins" onPress={() => void runDevRpc('dev_adjust_coins', { p_delta: 25 })} disabled={busy} tone="outline" />
              <ActionBtn label="-25 Coins" onPress={() => void runDevRpc('dev_adjust_coins', { p_delta: -25 })} disabled={busy} tone="outline" />
            </View>

            <Text style={styles.subLabel}>Timezone Presets</Text>
            <View style={styles.rowWrap}>
              {(['Asia/Karachi', 'Europe/London', 'America/Los_Angeles', 'Pacific/Kiritimati'] as const).map((tz) => (
                <ActionBtn key={tz} label={tz} onPress={() => void updateProfileDev({ timezone: tz }, `Timezone ${tz}`)} disabled={busy} tone="outline" />
              ))}
            </View>

            <Text style={styles.subLabel}>Teasing Tiers & Cooldowns</Text>
            <View style={styles.rowWrap}>
              {(['fresh', 'tired', 'exhausted', 'done'] as const).map((tier) => (
                <ActionBtn key={tier} label={`Tier: ${tier}`} onPress={() => void runDevRpc('dev_set_tease_tier', { p_tier: tier })} disabled={busy} tone="outline" />
              ))}
              <ActionBtn label="Shutdowns=0" onPress={() => void runDevRpc('dev_set_shutdowns_today', { p_count: 0 })} disabled={busy} tone="outline" />
              <ActionBtn label="Shutdowns=1" onPress={() => void runDevRpc('dev_set_shutdowns_today', { p_count: 1 })} disabled={busy} tone="outline" />
              <ActionBtn label="Cooldown +30s" onPress={() => void runDevRpc('dev_set_cooldown_until', { p_seconds_from_now: 30 })} disabled={busy} tone="outline" />
              <ActionBtn label="Clear Cooldown" onPress={() => void runDevRpc('dev_clear_cooldown')} disabled={busy} tone="secondary" />
            </View>

            <Text style={styles.subLabel}>Prayer Location Presets & Locks</Text>
            <View style={styles.rowWrap}>
              <ActionBtn label="Faisalabad" onPress={() => void runDevRpc('dev_set_prayer_location_preset', { p_preset: 'faisalabad' })} disabled={busy} tone="outline" />
              <ActionBtn label="London" onPress={() => void runDevRpc('dev_set_prayer_location_preset', { p_preset: 'london' })} disabled={busy} tone="outline" />
              <ActionBtn label="New York" onPress={() => void runDevRpc('dev_set_prayer_location_preset', { p_preset: 'new_york' })} disabled={busy} tone="outline" />
              <ActionBtn label="Clear Prayer Locks" onPress={() => void runDevRpc('dev_clear_prayer_locks')} disabled={busy} tone="outline" />
              <ActionBtn label="Clear Today Prayers" onPress={() => void runDevRpc('dev_clear_today_prayers')} disabled={busy} tone="outline" />
            </View>

            <Text style={styles.subLabel}>Promises Templates & Vows</Text>
            <View style={styles.rowWrap}>
              <ActionBtn label="+ Task Promise" onPress={() => void runDevRpc('create_promise', { p_text: 'Finish daily tasks', p_check_type: 'task_linked' })} disabled={busy} tone="outline" />
              <ActionBtn label="+ Prayer Promise" onPress={() => void runDevRpc('create_promise', { p_text: 'Pray all 5 prayers', p_check_type: 'prayer_linked' })} disabled={busy} tone="outline" />
              <ActionBtn label="+ Streak Promise" onPress={() => void runDevRpc('create_promise', { p_text: 'Keep 3-day streak', p_check_type: 'streak' })} disabled={busy} tone="outline" />
              <ActionBtn label="+ Vow" onPress={() => void runDevRpc('create_promise', { p_text: 'No doomscrolling tonight', p_check_type: 'vow' })} disabled={busy} tone="outline" />
              <ActionBtn label="Reset Today Vow Check-in" onPress={() => void runDevRpc('dev_reset_vow_checkin')} disabled={busy} tone="secondary" />
            </View>

            <Text style={styles.subLabel}>Profile (Gender, Intensity, Quiet Hours, Nags)</Text>
            <View style={styles.rowWrap}>
              <ActionBtn label="Male" onPress={() => void updateProfileDev({ gender: 'male' }, 'Gender male')} disabled={busy} tone="outline" />
              <ActionBtn label="Female" onPress={() => void updateProfileDev({ gender: 'female' }, 'Gender female')} disabled={busy} tone="outline" />
              <ActionBtn label="Unset" onPress={() => void updateProfileDev({ gender: 'unset' }, 'Gender unset')} disabled={busy} tone="outline" />
              <ActionBtn label="Intensity 1" onPress={() => void updateProfileDev({ intensity: 1 }, 'Intensity 1')} disabled={busy} tone="outline" />
              <ActionBtn label="Intensity 2" onPress={() => void updateProfileDev({ intensity: 2 }, 'Intensity 2')} disabled={busy} tone="outline" />
              <ActionBtn label="Intensity 3" onPress={() => void updateProfileDev({ intensity: 3 }, 'Intensity 3')} disabled={busy} tone="outline" />
              <ActionBtn label="Quiet Hours Now" onPress={() => void setQuietHoursAroundNow(true)} disabled={busy} tone="outline" />
              <ActionBtn label="Clear Quiet Hours" onPress={() => void setQuietHoursAroundNow(false)} disabled={busy} tone="outline" />
              <ActionBtn label="Nags ON" onPress={() => void updateProfileDev({ nags_enabled: true }, 'Nags ON')} disabled={busy} tone="outline" />
              <ActionBtn label="Nags OFF" onPress={() => void updateProfileDev({ nags_enabled: false }, 'Nags OFF')} disabled={busy} tone="outline" />
            </View>
          </View>

          {/* M2 / M5 / M6: Tasks & Due Nags */}
          <View style={styles.card}>
            <Text style={styles.cardBadge}>M2 · M5 · M6</Text>
            <Text style={styles.sectionTitle}>Tasks, XP/Coins & Due Notifications</Text>
            <Text style={styles.body}>
              Seed tasks or create time-offset tasks to immediately test task-start reminders and post-work check-ins and Overdue nags on Home.
            </Text>
            <View style={styles.buttonGrid}>
              {!!onSeedThreeTasks && (
                <ActionBtn label="Seed 3 Tasks → Home" onPress={onSeedThreeTasks} disabled={busy} tone="primary" />
              )}
              {!!onAddScheduledTaskOffset && (
                <ActionBtn
                  label="Task Due in +1m → Home"
                  onPress={() => void onAddScheduledTaskOffset(1, 'Test due task (+1m)')}
                  disabled={busy}
                  tone="secondary"
                />
              )}
              {!!onAddScheduledTaskOffset && (
                <ActionBtn
                  label="Overdue Task (-15m) → Home"
                  onPress={() => void onAddScheduledTaskOffset(-15, 'Test overdue task (-15m)')}
                  disabled={busy}
                  tone="secondary"
                />
              )}
              {!!onOpenAgenda && (
                <ActionBtn label="Open Agenda Screen" onPress={onOpenAgenda} disabled={busy} tone="outline" />
              )}
            </View>
          </View>

          {/* M4 / M8b: X Companion, Pokes, Teasing Fatigue & Cooldown */}
          <View style={styles.card}>
            <Text style={styles.cardBadge}>M4 · M8b</Text>
            <Text style={styles.sectionTitle}>X Pokes, Teasing Fatigue & Shutdown Lockout</Text>
            <Text style={styles.body}>
              Test escalating poke reactions (flat → irritated → annoyed → angry), 30s shutdown lockout, and fatigue tiers.
            </Text>
            <View style={styles.buttonGrid}>
              {!!onBurstPokeX && (
                <>
                  <ActionBtn label="Poke 1x → Home" onPress={() => onBurstPokeX(1)} disabled={busy} tone="secondary" />
                  <ActionBtn label="Burst 6x (Annoyed) → Home" onPress={() => onBurstPokeX(6)} disabled={busy} tone="secondary" />
                  <ActionBtn label="Burst 10x (Angry) → Home" onPress={() => onBurstPokeX(10)} disabled={busy} tone="warn" />
                </>
              )}
              {!!onTriggerShutdownTest && (
                <ActionBtn label="Trigger 30s Shutdown → Home" onPress={onTriggerShutdownTest} disabled={busy} tone="danger" />
              )}
            </View>
            <Text style={styles.subLabel}>Teasing Fatigue Tiers (dev_seed_tease_days)</Text>
            <View style={styles.rowWrap}>
              <ActionBtn label="3d (Tired)" onPress={() => void runDevTeaseDays(3)} disabled={busy} tone="outline" />
              <ActionBtn label="6d (Exhausted)" onPress={() => void runDevTeaseDays(6)} disabled={busy} tone="outline" />
              <ActionBtn label="10d (Done)" onPress={() => void runDevTeaseDays(10)} disabled={busy} tone="outline" />
              <ActionBtn label="Clear (Fresh)" onPress={() => void runDevTeaseDays(0)} disabled={busy} tone="outline" />
            </View>
            {bubblesLive.length > 0 && (
              <View style={styles.debugCard}>
                <Text style={styles.subLabel}>Last X Bubble(s)</Text>
                {bubblesLive.map((b) => (
                  <Text key={b.id} style={styles.meta}>[{b.ruleId}] "{b.text}"</Text>
                ))}
              </View>
            )}
          </View>

          {/* M7: Onboarding & Prayers */}
          <View style={styles.card}>
            <Text style={styles.cardBadge}>M7</Text>
            <Text style={styles.sectionTitle}>Onboarding & Prayer Tracker</Text>
            <Text style={styles.body}>
              Re-open onboarding, trigger X&apos;s early-prayer reaction, or unlock today&apos;s prayers immediately.
            </Text>
            <View style={styles.buttonGrid}>
              {!!onResetOnboarding && (
                <ActionBtn
                  label="Reset Onboarding → Home"
                  onPress={() => void onResetOnboarding()}
                  disabled={busy}
                  tone="secondary"
                />
              )}
              {!!onSimulateEarlyPrayer && (
                <ActionBtn
                  label="Simulate Early Prayer → Home"
                  onPress={onSimulateEarlyPrayer}
                  disabled={busy}
                  tone="warn"
                />
              )}
              {!!onDevUnlockPrayers && (
                <ActionBtn
                  label="Unlock Prayers Now → Home"
                  onPress={onDevUnlockPrayers}
                  disabled={busy}
                  tone="primary"
                />
              )}
              <ActionBtn
                label="Set Faisalabad Location"
                onPress={() => void savePrayerLocation({ lat: 31.4504, lng: 73.135, method: 1, school: 1 })}
                disabled={busy}
                tone="outline"
              />
            </View>
          </View>

          {/* M8a: Trust, Streaks & Day Closure */}
          <View style={styles.card}>
            <Text style={styles.cardBadge}>M8a</Text>
            <Text style={styles.sectionTitle}>Trust, Streaks & History Seeding</Text>
            <Text style={styles.body}>
              Jump directly to any trust tier, seed multi-day streaks, close today, or wipe all history back to a clean slate.
            </Text>
            <View style={styles.row}>
              <TextInput
                accessibilityLabel="Trust value"
                keyboardType="number-pad"
                onChangeText={setDevTrustValue}
                placeholder="Trust (0-100)"
                placeholderTextColor="#728079"
                style={[styles.input, styles.flex1]}
                value={devTrustValue}
              />
              <ActionBtn label="Set Trust" onPress={() => void runDevSetTrust()} disabled={busy} tone="primary" />
            </View>
            <View style={styles.rowWrap}>
              <ActionBtn label="10 (low)" onPress={() => void runDevSetTrust(10)} disabled={busy} tone="outline" />
              <ActionBtn label="20 (sus)" onPress={() => void runDevSetTrust(20)} disabled={busy} tone="outline" />
              <ActionBtn label="28 (wary)" onPress={() => void runDevSetTrust(28)} disabled={busy} tone="outline" />
              <ActionBtn label="55 (grudging)" onPress={() => void runDevSetTrust(55)} disabled={busy} tone="outline" />
              <ActionBtn label="80 (warm)" onPress={() => void runDevSetTrust(80)} disabled={busy} tone="outline" />
            </View>

            <View style={styles.row}>
              <TextInput
                accessibilityLabel="Seed days"
                keyboardType="number-pad"
                onChangeText={setDevSeedDays}
                placeholder="Days"
                placeholderTextColor="#728079"
                style={[styles.input, styles.flex1]}
                value={devSeedDays}
              />
              <TextInput
                accessibilityLabel="Completion ratio"
                keyboardType="numeric"
                onChangeText={setDevSeedRatio}
                placeholder="Ratio (0-1)"
                placeholderTextColor="#728079"
                style={[styles.input, styles.flex1]}
                value={devSeedRatio}
              />
              <ActionBtn label="Seed History" onPress={() => void runDevSeedHistory()} disabled={busy} tone="primary" />
            </View>
            <View style={styles.rowWrap}>
              <ActionBtn label="3d (100%)" onPress={() => void runDevSeedHistory(3, 1.0)} disabled={busy} tone="outline" />
              <ActionBtn label="7d (100%)" onPress={() => void runDevSeedHistory(7, 1.0)} disabled={busy} tone="outline" />
              <ActionBtn label="14d (100%)" onPress={() => void runDevSeedHistory(14, 1.0)} disabled={busy} tone="outline" />
              <ActionBtn label="1 Bad Day" onPress={() => void runDevSeedHistory(1, 0.25)} disabled={busy} tone="outline" />
              {!!onCloseToday && (
                <ActionBtn label="Close Today (close_day)" onPress={() => void runCloseToday()} disabled={busy} tone="secondary" />
              )}
            </View>
          </View>

          {/* M9: Promises & Vows */}
          <View style={styles.card}>
            <Text style={styles.cardBadge}>M9</Text>
            <Text style={styles.sectionTitle}>Promises & Trust Evaluation</Text>
            <Text style={styles.body}>
              Seed sample promises, run server auto-evaluation, or force a promise Kept/Broken to test trust changes and X&apos;s reaction.
            </Text>
            <View style={styles.buttonGrid}>
              {!!onSeedSamplePromises && (
                <ActionBtn
                  label="Seed 3 Promises → Promises"
                  onPress={() => void onSeedSamplePromises()}
                  disabled={busy}
                  tone="primary"
                />
              )}
              {!!onEvaluatePromises && (
                <ActionBtn
                  label="Run evaluate_promises()"
                  onPress={() => void runEvaluatePromises()}
                  disabled={busy}
                  tone="secondary"
                />
              )}
              {!!onOpenPromises && (
                <ActionBtn label="Open Promises Screen" onPress={onOpenPromises} disabled={busy} tone="outline" />
              )}
            </View>

            {activePromises.length > 0 && (
              <View style={{ gap: 8, marginTop: 4 }}>
                <Text style={styles.subLabel}>Active Promises ({activePromises.length})</Text>
                {activePromises.map((p) => (
                  <View key={p.id} style={styles.debugCard}>
                    <Text style={styles.taskTitle}>{p.text}</Text>
                    <Text style={styles.meta}>
                      Type: {p.check_type} · Weight: {p.weight}
                    </Text>
                    <View style={styles.rowWrap}>
                      {!!onRecordPromiseResult && (
                        <>
                          <ActionBtn
                            label="Mark Kept (+Trust)"
                            onPress={() => void onRecordPromiseResult(p, 'kept')}
                            disabled={busy}
                            tone="primary"
                          />
                          <ActionBtn
                            label="Mark Broken (-Trust)"
                            onPress={() => void onRecordPromiseResult(p, 'broken')}
                            disabled={busy}
                            tone="danger"
                          />
                        </>
                      )}
                      {!!onEndPromise && (
                        <ActionBtn
                          label="End"
                          onPress={() => void onEndPromise(p.id)}
                          disabled={busy}
                          tone="outline"
                        />
                      )}
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      )}

      {/* TAB 2: TASKS & TASK-DUE DEBUG */}
      {activeTab === 'tasks' && (
        <View style={styles.tabContent}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Add Custom Task</Text>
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
            <ActionBtn label={busy ? 'Please wait…' : 'Add Task'} onPress={() => void createTask()} disabled={busy} tone="primary" />
          </View>

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Today&apos;s Occurrences ({occurrences.length})</Text>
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
                      Effort {occurrence.effort}
                      {occurrence.important ? ' · Important' : ''}
                      {occurrence.schedule_time ? ` · ${occurrence.schedule_time.slice(0, 5)}` : ''}
                      {occurrence.status === 'done'
                        ? ` · +${occurrence.xp_awarded} XP · +${occurrence.coins_awarded}c`
                        : ''}
                    </Text>
                  </View>
                  <View style={styles.controlRow}>
                    <Pressable disabled={busy} onPress={() => void editTask(occurrence.task_id, occurrence.title)} style={styles.secondaryButton}>
                      <Text style={styles.secondaryButtonText}>Edit</Text>
                    </Pressable>
                    <Pressable disabled={busy} onPress={() => void deleteTask(occurrence.task_id)} style={styles.secondaryButton}>
                      <Text style={styles.secondaryButtonText}>Del</Text>
                    </Pressable>
                    <Pressable
                      disabled={busy || occurrence.status === 'skipped'}
                      onPress={() => void setOccurrenceDone(occurrence)}
                      style={occurrence.status === 'done' ? styles.secondaryButton : styles.smallPrimaryButton}
                    >
                      <Text style={occurrence.status === 'done' ? styles.secondaryButtonText : styles.smallPrimaryButtonText}>
                        {occurrence.status === 'done' ? 'Undo' : occurrence.status === 'skipped' ? 'Skip' : 'Done'}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Task-Due Debug Inspector (M6)</Text>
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
        </View>
      )}

      {/* TAB 3: PRAYERS & PROFILE */}
      {activeTab === 'prayers' && (
        <View style={styles.tabContent}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Prayer Location (profiles.prayer_location)</Text>
            <Text style={styles.body}>
              Method 1 = Karachi, School 1 = Hanafi (0 = Shafi/Standard). Times are fetched via the Aladhan Edge Function and cached.
            </Text>
            <View style={styles.row}>
              <TextInput
                accessibilityLabel="Latitude"
                keyboardType="numeric"
                onChangeText={setPrayerLat}
                placeholder="Lat (e.g. 31.4504)"
                placeholderTextColor="#728079"
                style={[styles.input, styles.flex1]}
                value={prayerLat}
              />
              <TextInput
                accessibilityLabel="Longitude"
                keyboardType="numeric"
                onChangeText={setPrayerLng}
                placeholder="Lng (e.g. 73.1350)"
                placeholderTextColor="#728079"
                style={[styles.input, styles.flex1]}
                value={prayerLng}
              />
            </View>
            <View style={styles.row}>
              <TextInput
                accessibilityLabel="Calculation Method ID"
                keyboardType="number-pad"
                onChangeText={setPrayerMethod}
                placeholder="Method (1)"
                placeholderTextColor="#728079"
                style={[styles.input, styles.flex1]}
                value={prayerMethod}
              />
              <TextInput
                accessibilityLabel="Asr School (0 or 1)"
                keyboardType="number-pad"
                onChangeText={setPrayerSchool}
                placeholder="School (1=Hanafi)"
                placeholderTextColor="#728079"
                style={[styles.input, styles.flex1]}
                value={prayerSchool}
              />
            </View>
            <View style={styles.row}>
              <ActionBtn
                label="Use Faisalabad"
                onPress={() => void savePrayerLocation({ lat: 31.4504, lng: 73.135, method: 1, school: 1 })}
                disabled={busy}
                tone="secondary"
              />
              <ActionBtn label="Save Location" onPress={() => void savePrayerLocation()} disabled={busy} tone="primary" />
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Today&apos;s Prayer Windows ({prayersDoneCount}/5 done)</Text>
            {prayersLive.length === 0 ? (
              <Text style={styles.body}>No prayer occurrences loaded yet.</Text>
            ) : (
              prayersLive.map((p) => (
                <View key={p.id} style={styles.debugCard}>
                  <Text style={styles.taskTitle}>
                    {p.prayer.toUpperCase()} — {p.status}
                  </Text>
                  <Text style={styles.meta}>
                    Window: {formatShortTime(p.window_start)} → {formatShortTime(p.window_end)}
                  </Text>
                </View>
              ))
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Profile Gender (X Title)</Text>
            <Text style={styles.body}>Controls whether X addresses you as Mr, Miss, or no title.</Text>
            <View style={styles.segment}>
              <ModeButton selected={gender === 'male'} title="Male (Mr)" onPress={() => void updateGender('male')} />
              <ModeButton selected={gender === 'female'} title="Female (Miss)" onPress={() => void updateGender('female')} />
              <ModeButton selected={gender === 'unset'} title="Unset" onPress={() => void updateGender('unset')} />
            </View>
          </View>
        </View>
      )}

      {/* TAB 4: LOGS & LEDGERS */}
      {activeTab === 'logs' && (
        <View style={styles.tabContent}>
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Server Ledgers (M2 · M8a · M9)</Text>
              <Pressable onPress={() => void refreshLogs(ledgerType)} style={styles.refreshButton}>
                <Text style={styles.refreshText}>{logsLoading ? 'Loading…' : 'Refresh'}</Text>
              </Pressable>
            </View>
            <View style={styles.segment}>
              <ModeButton selected={ledgerType === 'trust'} title="Trust" onPress={() => setLedgerType('trust')} />
              <ModeButton selected={ledgerType === 'xp'} title="XP" onPress={() => setLedgerType('xp')} />
              <ModeButton selected={ledgerType === 'coin'} title="Coins" onPress={() => setLedgerType('coin')} />
            </View>
            {recentLedger.length === 0 ? (
              <Text style={styles.body}>No {ledgerType} ledger rows yet.</Text>
            ) : (
              recentLedger.map((row) => (
                <View key={row.id} style={styles.logRow}>
                  <Text style={[styles.logDelta, row.delta >= 0 ? styles.pos : styles.neg]}>
                    {row.delta >= 0 ? `+${row.delta}` : row.delta}
                  </Text>
                  <View style={styles.flex1}>
                    <Text style={styles.taskTitle}>{row.reason}</Text>
                    <Text style={styles.meta}>
                      {row.ref_type ?? 'system'} · {formatShortTime(row.created_at)}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Recent X Nags (nag_log, last 10)</Text>
            {recentNags.length === 0 ? (
              <Text style={styles.body}>No persisted nags yet.</Text>
            ) : (
              recentNags.map((n) => (
                <View key={n.id} style={styles.debugCard}>
                  <Text style={styles.taskTitle}>[{n.rule_id}] ({n.delivered_via})</Text>
                  {!!n.line_text && <Text style={styles.body}>"{n.line_text}"</Text>}
                  <Text style={styles.meta}>{formatShortTime(n.shown_at)}</Text>
                </View>
              ))
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Recent Events (events, last 15)</Text>
            {recentEvents.length === 0 ? (
              <Text style={styles.body}>No events logged yet.</Text>
            ) : (
              recentEvents.map((ev) => (
                <View key={ev.id} style={styles.debugCard}>
                  <Text style={styles.taskTitle}>
                    {ev.type} {ev.screen ? `@ ${ev.screen}` : ''}
                  </Text>
                  <Text style={styles.meta}>
                    {formatShortTime(ev.occurred_at)} · {JSON.stringify(ev.payload ?? {})}
                  </Text>
                </View>
              ))
            )}
          </View>
        </View>
      )}

      {/* TAB 5: ACCOUNT & DANGER ZONE */}
      {activeTab === 'account' && (
        <View style={styles.tabContent}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Session Info</Text>
            <Text style={styles.body}>Email: {session.user.email}</Text>
            <Text style={styles.meta}>User ID: {session.user.id}</Text>
            <Text style={styles.meta}>
              Nags enabled: {profileLive?.nags_enabled === false ? 'No' : 'Yes'} · Intensity: {profileLive?.intensity ?? 2}
            </Text>
            <ActionBtn label="Sign Out" onPress={() => void handleSignOut()} disabled={busy} tone="outline" />
          </View>

          <View style={[styles.card, { borderColor: '#ad3f32' }]}>
            <Text style={styles.cardBadge}>DANGER ZONE</Text>
            <Text style={styles.sectionTitle}>Danger Zone</Text>
            <Text style={styles.body}>
              Destructive actions live here, separated from Quick Tests. All require explicit confirmation.
            </Text>

            {confirmSafeReset ? (
              <View style={styles.confirmBox}>
                <Text style={styles.confirmText}>
                  Wipe all your tasks, events, ledgers, promises, and state (keeps auth account)? Type RESET below to confirm.
                </Text>
                <TextInput
                  accessibilityLabel="Type RESET to confirm test data wipe"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  onChangeText={setSafeResetText}
                  placeholder="Type RESET"
                  placeholderTextColor="#728079"
                  style={styles.input}
                  value={safeResetText}
                />
                <View style={styles.controlRow}>
                  <Pressable
                    disabled={busy}
                    onPress={() => {
                      setConfirmSafeReset(false);
                      setSafeResetText('');
                    }}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy || safeResetText.trim() !== 'RESET'}
                    onPress={() => void runSafeResetTestData()}
                    style={[
                      styles.dangerButton,
                      safeResetText.trim() !== 'RESET' && { opacity: 0.45 },
                    ]}
                  >
                    <Text style={styles.dangerButtonText}>{busy ? 'Resetting…' : 'Confirm RESET'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <ActionBtn
                label="Reset My Test Data (type RESET)"
                onPress={() => {
                  setSafeResetText('');
                  setConfirmSafeReset(true);
                }}
                disabled={busy}
                tone="danger"
              />
            )}

            {confirmReset ? (
              <View style={styles.confirmBox}>
                <Text style={styles.confirmText}>
                  Reset all dev history, trust, streaks, and cooldown state via dev_clear_history?
                </Text>
                <View style={styles.controlRow}>
                  <Pressable disabled={busy} onPress={() => setConfirmReset(false)} style={styles.secondaryButton}>
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy}
                    onPress={() => {
                      setConfirmReset(false);
                      void runDevClearHistory();
                    }}
                    style={styles.dangerButton}
                  >
                    <Text style={styles.dangerButtonText}>{busy ? 'Resetting…' : 'Confirm Reset'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <ActionBtn
                label="Reset Everything (dev_clear_history)"
                onPress={() => setConfirmReset(true)}
                disabled={busy}
                tone="danger"
              />
            )}

            {confirmDelete ? (
              <View style={styles.confirmBox}>
                <Text style={styles.confirmText}>
                  Permanently delete your account and all its data? Type DELETE below to confirm.
                </Text>
                <TextInput
                  accessibilityLabel="Type DELETE to confirm account deletion"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  onChangeText={setDeleteConfirmText}
                  placeholder="Type DELETE"
                  placeholderTextColor="#728079"
                  style={styles.input}
                  value={deleteConfirmText}
                />
                <View style={styles.controlRow}>
                  <Pressable
                    disabled={busy}
                    onPress={() => {
                      setConfirmDelete(false);
                      setDeleteConfirmText('');
                    }}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>
                  <Pressable
                    disabled={busy || deleteConfirmText.trim() !== 'DELETE'}
                    onPress={() => void deleteAccount()}
                    style={[
                      styles.dangerButton,
                      deleteConfirmText.trim() !== 'DELETE' && { opacity: 0.45 },
                    ]}
                  >
                    <Text style={styles.dangerButtonText}>{busy ? 'Deleting…' : 'Delete permanently'}</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <ActionBtn
                label="Delete Account Permanently"
                onPress={() => {
                  setDeleteConfirmText('');
                  setConfirmDelete(true);
                }}
                disabled={busy}
                tone="danger"
              />
            )}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function TabButton({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.tabBtn, active && styles.tabBtnActive]}
    >
      <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>{label}</Text>
    </Pressable>
  );
}

function ActionBtn({
  label,
  onPress,
  disabled,
  tone = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'secondary' | 'outline' | 'warn' | 'danger';
}) {
  const btnStyle =
    tone === 'primary'
      ? styles.primaryButton
      : tone === 'secondary'
        ? styles.tealButton
        : tone === 'warn'
          ? styles.warnButton
          : tone === 'danger'
            ? styles.dangerFillButton
            : styles.secondaryButton;

  const textStyle = tone === 'outline' ? styles.secondaryButtonText : styles.primaryButtonText;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [btnStyle, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <Text style={textStyle}>{label}</Text>
    </Pressable>
  );
}

function ModeButton({ selected, title, onPress }: { selected: boolean; title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.modeButton, selected && styles.modeButtonSelected]}
    >
      <Text style={[styles.modeButtonText, selected && styles.modeButtonTextSelected]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: {
    width: '100%',
    maxWidth: 780,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 48,
    backgroundColor: '#f3f5ef',
    gap: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerText: { flex: 1 },
  eyebrow: { color: '#b04e34', fontSize: 11, fontWeight: '800', letterSpacing: 1.2, marginBottom: 4 },
  title: { color: '#172c24', fontSize: 26, fontWeight: '700' },
  body: { color: '#53655c', fontSize: 13, lineHeight: 19 },
  subLabel: { color: '#172c24', fontSize: 13, fontWeight: '700', marginTop: 4 },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#c9d2cb',
    paddingVertical: 10,
  },
  stat: {
    minWidth: '30%',
    flexGrow: 1,
    backgroundColor: '#fff',
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#d8dfd9',
    alignItems: 'center',
    gap: 2,
  },
  statValue: { color: '#174d3c', fontSize: 16, fontWeight: '700' },
  statLabel: { color: '#53655c', fontSize: 11, fontWeight: '600' },
  summaryStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  summaryChip: {
    backgroundColor: '#e2e9e4',
    color: '#172c24',
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  messageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 6,
    backgroundColor: '#fdf2ec',
    borderWidth: 1,
    borderColor: '#e5b8a8',
  },
  message: { flex: 1, color: '#874029', fontSize: 13, lineHeight: 18 },
  dismissBtn: { padding: 4 },
  dismissBtnText: { color: '#874029', fontWeight: '700', fontSize: 14 },
  tabBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#b9c5bd',
    backgroundColor: '#fff',
  },
  tabBtnActive: { backgroundColor: '#174d3c', borderColor: '#174d3c' },
  tabBtnText: { color: '#174d3c', fontSize: 13, fontWeight: '600' },
  tabBtnTextActive: { color: '#fff' },
  tabContent: { gap: 14 },
  card: {
    gap: 10,
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d0dad3',
  },
  cardBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#e7f0ec',
    color: '#174d3c',
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: '#172c24', fontSize: 17, fontWeight: '700' },
  input: {
    minHeight: 42,
    borderWidth: 1,
    borderColor: '#b9c5bd',
    borderRadius: 6,
    backgroundColor: '#f9fbf9',
    color: '#172c24',
    fontSize: 14,
    paddingHorizontal: 10,
  },
  controlRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  buttonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  flex1: { flex: 1 },
  segment: { flex: 1, flexDirection: 'row', borderWidth: 1, borderColor: '#b9c5bd', borderRadius: 6, overflow: 'hidden' },
  effortInput: { width: 64, textAlign: 'center' },
  modeButton: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 38, paddingHorizontal: 8 },
  modeButtonSelected: { backgroundColor: '#174d3c' },
  modeButtonText: { color: '#174d3c', fontSize: 13, fontWeight: '600' },
  modeButtonTextSelected: { color: '#fff' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  checkbox: { width: 20, height: 20, borderWidth: 1, borderColor: '#74837b', borderRadius: 3, backgroundColor: '#fff' },
  checkboxChecked: { backgroundColor: '#174d3c', borderColor: '#174d3c' },
  primaryButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: '#174d3c', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8 },
  primaryButtonCompact: { minHeight: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: '#174d3c', borderRadius: 6, paddingHorizontal: 12 },
  tealButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2c5e4f', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8 },
  warnButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: '#b5671f', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8 },
  dangerFillButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: '#9c3622', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 8 },
  primaryButtonText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  smallPrimaryButton: { minHeight: 34, minWidth: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: '#174d3c', borderRadius: 6, paddingHorizontal: 10 },
  smallPrimaryButtonText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  secondaryButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#174d3c', borderRadius: 6, paddingHorizontal: 12, paddingVertical: 6 },
  secondaryButtonText: { color: '#174d3c', fontSize: 13, fontWeight: '600' },
  refreshButton: { padding: 6 },
  refreshText: { color: '#174d3c', fontSize: 13, fontWeight: '600' },
  occurrenceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, borderBottomWidth: 1, borderColor: '#e2e8e4', paddingVertical: 8 },
  occurrenceDetails: { flex: 1, gap: 2 },
  taskTitle: { color: '#172c24', fontSize: 14, fontWeight: '600' },
  meta: { color: '#68756e', fontSize: 12 },
  dangerButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#ad3f32', borderRadius: 6, paddingHorizontal: 12 },
  dangerButtonText: { color: '#9b3028', fontSize: 13, fontWeight: '700' },
  confirmBox: { gap: 10, padding: 12, borderWidth: 1, borderColor: '#ad3f32', borderRadius: 6, backgroundColor: '#fff' },
  debugCard: { gap: 4, padding: 10, borderWidth: 1, borderColor: '#d8dfd9', borderRadius: 6, backgroundColor: '#f9fbf9' },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderColor: '#e6ece8' },
  logDelta: { minWidth: 44, textAlign: 'center', fontSize: 14, fontWeight: '800' },
  pos: { color: '#176b45' },
  neg: { color: '#ad3f32' },
  confirmText: { color: '#60251f', fontSize: 13, lineHeight: 18 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
});
