import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  deleteTask,
  getTask,
  setNotificationId,
  setTaskCompleted,
  todayKey,
} from './database';

export const TASK_CATEGORY = 'DAILY_TASK_ACTIONS';
export const COMPLETE_ACTION = 'COMPLETE_TASK';
export const BACKGROUND_TASK = 'DAILY_TRACKER_NOTIFICATION_ACTION';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function configureNotifications(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('tasks', {
      name: 'Напоминания',
      description: 'Напоминания о задачах на день',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 250, 150, 250],
      enableVibrate: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }

  await Notifications.setNotificationCategoryAsync(TASK_CATEGORY, [
    {
      identifier: COMPLETE_ACTION,
      buttonTitle: '✅ Выполнено',
      options: { opensAppToForeground: Platform.OS === 'ios' },
    },
  ]);

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function scheduleTask(
  taskId: string,
  title: string,
  hour: number,
  minute: number,
  repeatDaily: boolean
): Promise<string | null> {
  let trigger: Notifications.SchedulableNotificationTriggerInput;

  if (repeatDaily) {
    trigger = {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      ...(Platform.OS === 'android' ? { channelId: 'tasks' } : {}),
    };
  } else {
    const date = new Date();
    date.setHours(hour, minute, 0, 0);
    if (date.getTime() <= Date.now()) return null;

    trigger = {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date,
      ...(Platform.OS === 'android' ? { channelId: 'tasks' } : {}),
    };
  }

  return Notifications.scheduleNotificationAsync({
    content: {
      title: '⏰ Напоминание',
      body: title,
      sound: 'default',
      categoryIdentifier: TASK_CATEGORY,
      data: { taskId },
    },
    trigger,
  });
}

export async function cancelNotification(id: string | null): Promise<void> {
  if (!id) return;
  await Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined);
}

export async function completeTaskFromNotification(taskId: string): Promise<void> {
  const task = await getTask(taskId);
  if (!task || task.completedDate === todayKey()) return;

  await setTaskCompleted(taskId, true);

  if (task.notificationId) {
    await cancelNotification(task.notificationId);
  }

  if (task.repeatDaily) {
    // Re-arm the recurring system trigger after acknowledging today's reminder.
    const nextId = await scheduleTask(
      task.id, task.title, task.hour, task.minute, true
    );
    await setNotificationId(task.id, nextId);
  } else {
    await setNotificationId(task.id, null);
  }
}

export async function removeTaskAndNotification(
  taskId: string,
  notificationId: string | null
): Promise<void> {
  await cancelNotification(notificationId);
  await deleteTask(taskId);
}

export async function reconcileNotifications(): Promise<void> {
  const { listTasks } = await import('./database');
  const tasks = await listTasks();
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const scheduledIds = new Set(scheduled.map(item => item.identifier));

  for (const task of tasks) {
    if (task.completedDate === todayKey() && !task.repeatDaily) continue;
    if (task.notificationId && scheduledIds.has(task.notificationId)) continue;
    if (!task.repeatDaily && task.completedDate) continue;

    const id = await scheduleTask(
      task.id, task.title, task.hour, task.minute, task.repeatDaily
    );
    await setNotificationId(task.id, id);
  }
}
