import {
  computeAllNotificationSchedules,
  diffStudyReminders,
  diffNotificationSchedules,
  ScheduledNotificationItem,
  TaskContext,
  UserState
} from '@foundation/core';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID = 'task-reminders';

let isForeground = true;

export function setAppForeground(foreground: boolean) {
  isForeground = foreground;
}

export function isAppForeground(): boolean {
  return isForeground;
}

/**
 * Configure foreground presentation handling and Android notification channels.
 * When the app is in the foreground, alert banners are suppressed so that X's
 * message bubble speaks instead (G11).
 */
export async function initNotifications() {
  if (Platform.OS === 'web') return;

  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const visible = !isForeground || notification.request.content.data?.kind === 'study-reminder';
      return {shouldShowAlert: visible, shouldPlaySound: visible, shouldSetBadge: false,
        shouldShowBanner: visible, shouldShowList: visible};
    },
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Task Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
      enableVibrate: true,
      sound: 'default',
    });
  }
}

/**
 * Requests notification permissions from the user.
 * Supports Android 13+ (POST_NOTIFICATIONS) runtime permission prompt.
 */
export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  const existing = await Notifications.getPermissionsAsync();
  if (hasNotificationPermission(existing)) return true;
  if (!existing.canAskAgain) return false;

  const result = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });

  return hasNotificationPermission(result);
}

let notificationStartup: Promise<boolean> | undefined;
export function prepareTaskNotificationAccess() {
  return notificationStartup ??= initNotifications().then(requestNotificationPermissions).catch(() => false);
}

function hasNotificationPermission(status: Notifications.NotificationPermissionsStatus) {
  return status.granted || status.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
}

let studySync = Promise.resolve();
export function syncStudyReminders(
  items: Array<{id: string; at: Date}>, isCurrent: () => boolean = () => true,
): Promise<'ok' | 'permission' | 'error'> {
  if (Platform.OS === 'web') return Promise.resolve('ok');
  const run = studySync.then(async () => {
    if (!isCurrent()) return 'ok' as const;
    const existing = await Notifications.getAllScheduledNotificationsAsync();
    if (items.length) await notificationStartup;
    const permitted = !items.length || hasNotificationPermission(await Notifications.getPermissionsAsync());
    if (!isCurrent()) return 'ok' as const;
    const {cancel, schedule} = diffStudyReminders(
      existing.map(request => request.identifier), permitted ? items : [],
    );
    for (const id of cancel) {
      if (!isCurrent()) return 'ok' as const;
      await Notifications.cancelScheduledNotificationAsync(id);
    }
    for (const item of schedule) {
      if (!isCurrent()) return 'ok' as const;
      if (item.at <= new Date()) continue;
      await scheduleLocalDateNotification(item.id, item.at, {
        title: 'LifeQuest', body: 'Time for your study session.', data: {kind: 'study-reminder'},
      });
      // An OS callback may finish after the user moved the study session or
      // left this account. Don't keep a reminder written by an obsolete plan.
      if (!isCurrent()) {
        await Notifications.cancelScheduledNotificationAsync(item.id);
        return 'ok' as const;
      }
    }
    return permitted ? 'ok' as const : 'permission' as const;
  }).catch(() => 'error' as const);
  studySync = run.then(() => {});
  return run;
}

function scheduleLocalDateNotification(id: string, date: Date, content: Notifications.NotificationContentInput) {
  return Notifications.scheduleNotificationAsync({
    identifier: id, content, trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL_ID,
    },
  });
}

const taskReminderId = /^task_.+_beat[123]$/;
let taskSync: Promise<void> = Promise.resolve();

function queueTaskSync<T>(work: () => Promise<T>) {
  const result = taskSync.then(work);
  // Let later edits retry after a platform failure rather than poisoning the queue.
  taskSync = result.then(() => {}, () => {});
  return result;
}

export function cancelTaskReminders(taskId: string, occurrenceId?: string) {
  if (Platform.OS === 'web') return Promise.resolve();
  return queueTaskSync(async () => {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    // Remove legacy task-wide IDs during migration as well.
    const legacy = new Set([1, 2, 3].map(beat => `task_${taskId}_beat${beat}`));
    const selected = new Set(occurrenceId
      ? [1, 2, 3].map(beat => `task_occurrence:${occurrenceId}_beat${beat}`)
      : []);
    for (const {identifier, content} of scheduled) {
      if (legacy.has(identifier) || selected.has(identifier) ||
          (!occurrenceId && taskReminderId.test(identifier) && content.data?.taskId === taskId)) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      }
    }
  });
}

export function clearTaskReminders() {
  return reconcileTaskReminders([], () => true);
}

export function syncAllTaskReminders(
  tasks: Array<TaskContext & { archived_at?: string | null }>,
  userState: UserState,
  now: Date = new Date(),
  isCurrent: () => boolean = () => true,
) {
  return reconcileTaskReminders(computeAllNotificationSchedules(tasks, userState, now), isCurrent);
}

function reconcileTaskReminders(items: ScheduledNotificationItem[], isCurrent: () => boolean): Promise<'ok' | 'permission'> {
  if (Platform.OS === 'web') return Promise.resolve('ok');
  return queueTaskSync(async () => {
    if (!isCurrent()) return 'ok';
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    if (items.length) await notificationStartup;
    const enabled = !items.length || hasNotificationPermission(await Notifications.getPermissionsAsync());
    if (!isCurrent()) return 'ok';
    const now = Date.now();
    const diff = diffNotificationSchedules(
      scheduled.filter(({identifier}) => taskReminderId.test(identifier)).map(({identifier, content}) => ({
        id: identifier,
        triggerMs: typeof content.data?.lifeQuestAtMs === 'number' ? content.data.lifeQuestAtMs : null,
        title: content.title,
        body: content.body,
      })),
      enabled ? items.filter(item => item.triggerTime.getTime() > now) : [],
    );
    for (const id of diff.toCancel) {
      if (!isCurrent()) return 'ok';
      await Notifications.cancelScheduledNotificationAsync(id);
    }
    for (const item of diff.toSchedule) {
      if (!isCurrent()) return 'ok';
      if (item.triggerTime.getTime() <= Date.now()) continue;
      await scheduleLocalDateNotification(item.id, item.triggerTime, {
        title: item.title, body: item.body,
        data: {...item.data, lifeQuestAtMs: item.triggerTime.getTime()},
      });
      if (!isCurrent()) {
        await Notifications.cancelScheduledNotificationAsync(item.id);
        return 'ok';
      }
    }
    return enabled ? 'ok' : 'permission';
  });
}
