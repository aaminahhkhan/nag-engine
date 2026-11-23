import {
  computeAllNotificationSchedules,
  computeTaskNotificationSchedule,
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
    handleNotification: async () => ({
      shouldShowAlert: !isForeground,
      shouldPlaySound: !isForeground,
      shouldSetBadge: false,
      shouldShowBanner: !isForeground,
      shouldShowList: !isForeground,
    }),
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
  if (existing.granted || (existing.ios && existing.ios.status === Notifications.IosAuthorizationStatus.PROVISIONAL)) {
    return true;
  }

  const result = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: true,
      allowSound: true,
    },
  });

  return !!result.granted;
}

/**
 * Schedules local notifications (Beats 1, 2, 3) for a single task using the rules engine lines.
 */
export async function scheduleTaskReminders(
  task: TaskContext & { archived_at?: string | null },
  userState: UserState,
  now: Date = new Date()
) {
  // First cancel existing notifications for this task
  await cancelTaskReminders(task.id);

  const items = computeTaskNotificationSchedule(task, userState, now);
  for (const item of items) {
    await scheduleItem(item);
  }
}

/**
 * Cancels all scheduled reminder beats for a given task ID.
 */
export async function cancelTaskReminders(taskId: string) {
  if (Platform.OS === 'web') return;

  const beatIds = [
    `task_${taskId}_beat1`,
    `task_${taskId}_beat2`,
    `task_${taskId}_beat3`,
  ];

  for (const id of beatIds) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // Ignore if not found
    }
  }
}

/**
 * Synchronizes all task reminders.
 * Cancels obsolete tasks (done, skipped, deleted) and schedules active tasks.
 */
export async function syncAllTaskReminders(
  tasks: Array<TaskContext & { archived_at?: string | null }>,
  userState: UserState,
  now: Date = new Date()
) {
  if (Platform.OS === 'web') return;

  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const existingIds = scheduled.map((s) => s.identifier).filter(Boolean);

    const desiredItems = computeAllNotificationSchedules(tasks, userState, now);
    const diff = diffNotificationSchedules(existingIds, desiredItems);

    for (const cancelId of diff.toCancel) {
      try {
        await Notifications.cancelScheduledNotificationAsync(cancelId);
      } catch {
        // Ignore
      }
    }

    for (const item of diff.toSchedule) {
      await scheduleItem(item);
    }
  } catch (err) {
    console.error('Error synchronizing task notifications:', err);
  }
}

async function scheduleItem(item: ScheduledNotificationItem) {
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: item.id,
      content: {
        title: item.title,
        body: item.body,
        data: item.data,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: item.triggerTime,
        channelId: CHANNEL_ID,
      },
    });
  } catch (err) {
    console.warn(`Failed to schedule notification ${item.id}:`, err);
  }
}
