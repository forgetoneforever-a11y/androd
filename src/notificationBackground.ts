import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import {
  BACKGROUND_TASK,
  COMPLETE_ACTION,
  completeTaskFromNotification,
} from './notifications';

type NotificationActionPayload = {
  actionIdentifier?: string;
  notification?: {
    request?: {
      content?: {
        data?: Record<string, unknown>;
      };
      identifier?: string;
    };
  };
};

TaskManager.defineTask(BACKGROUND_TASK, async ({ data, error }) => {
  if (error || !data) return;

  const payload = data as NotificationActionPayload;
  if (payload.actionIdentifier !== COMPLETE_ACTION) return;

  const taskId = payload.notification?.request?.content?.data?.taskId;
  if (typeof taskId !== 'string') return;

  try {
    await completeTaskFromNotification(taskId);
  } catch (e) {
    console.error('Unable to complete task from notification action', e);
  }
});

export async function registerNotificationBackgroundTask(): Promise<void> {
  const registered = await TaskManager.isTaskRegisteredAsync(BACKGROUND_TASK);
  if (!registered) {
    await Notifications.registerTaskAsync(BACKGROUND_TASK);
  }
}
