import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, FlatList, SafeAreaView,
  StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';

import './src/notificationBackground';
import {
  deleteTask, insertTask, listTasks, setNotificationId,
  setTaskCompleted, todayKey, updateTask,
} from './src/database';
import {
  cancelNotification, completeTaskFromNotification,
  configureNotifications, reconcileNotifications, scheduleTask,
} from './src/notifications';
import { registerNotificationBackgroundTask } from './src/notificationBackground';
import TaskEditor from './src/components/TaskEditor';
import type { Task, TaskDraft, TaskStatus } from './src/types';

function taskStatus(task: Task, dateKey: string): TaskStatus {
  if (task.completedDate === dateKey) return 'completed';
  const now = new Date();
  const taskMinute = task.hour * 60 + task.minute;
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  return taskMinute < currentMinute ? 'overdue' : 'pending';
}

function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export default function App() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [dateKey, setDateKey] = useState(todayKey());
  const [editorVisible, setEditorVisible] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [loading, setLoading] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState<boolean | null>(null);

  const refresh = useCallback(async () => {
    const currentDate = todayKey();
    setDateKey(currentDate);
    const all = await listTasks();
    const visible = all.filter(task =>
      task.repeatDaily || task.createdAt.slice(0, 10) === currentDate
    );
    visible.sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
    setTasks(visible);
  }, []);

  useEffect(() => {
    let responseSubscription: Notifications.EventSubscription | undefined;
    let appStateSubscription: { remove: () => void } | undefined;
    let alive = true;

    async function boot() {
      try {
        const granted = await configureNotifications();
        if (alive) setNotificationPermission(granted);
        await registerNotificationBackgroundTask();
        if (granted) await reconcileNotifications();

        const lastResponse = await Notifications.getLastNotificationResponseAsync();
        if (lastResponse) {
          const taskId = lastResponse.notification.request.content.data?.taskId;
          if (
            lastResponse.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER &&
            typeof taskId === 'string'
          ) {
            await completeTaskFromNotification(taskId);
            await Notifications.clearLastNotificationResponseAsync();
          }
        }
        await refresh();
      } catch (error) {
        console.error('App initialization failed:', error);
        Alert.alert('Ошибка запуска', 'Не удалось подготовить базу данных или уведомления.');
      } finally {
        if (alive) setLoading(false);
      }
    }

    boot();

    responseSubscription = Notifications.addNotificationResponseReceivedListener(
      async response => {
        if (response.actionIdentifier === 'COMPLETE_TASK') {
          const taskId = response.notification.request.content.data?.taskId;
          if (typeof taskId === 'string') {
            await completeTaskFromNotification(taskId);
            await refresh();
          }
        }
      }
    );

    appStateSubscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh().catch(console.error);
      }
    });

    return () => {
      alive = false;
      responseSubscription?.remove();
      appStateSubscription?.remove();
    };
  }, [refresh]);

  const completedCount = useMemo(
    () => tasks.filter(task => task.completedDate === dateKey).length,
    [tasks, dateKey]
  );
  const progress = tasks.length ? completedCount / tasks.length : 0;

  async function saveTask(draft: TaskDraft) {
    const id = editingTask?.id ??
      `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    if (editingTask) {
      await cancelNotification(editingTask.notificationId);
    }

    const notificationId = notificationPermission
      ? await scheduleTask(id, draft.title, draft.hour, draft.minute, draft.repeatDaily)
      : null;

    try {
      if (editingTask) {
        await updateTask(id, draft, notificationId);
      } else {
        await insertTask(id, draft, notificationId);
      }
    } catch (error) {
      await cancelNotification(notificationId);
      throw error;
    }

    setEditorVisible(false);
    setEditingTask(null);
    await refresh();
  }

  function askDelete(task: Task) {
    Alert.alert('Удалить задачу?', task.title, [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Удалить',
        style: 'destructive',
        onPress: async () => {
          await cancelNotification(task.notificationId);
          await deleteTask(task.id);
          await refresh();
        },
      },
    ]);
  }

  async function toggleComplete(task: Task) {
    const isCompleted = task.completedDate === dateKey;
    if (isCompleted) {
      await setTaskCompleted(task.id, false);
      if (task.notificationId) await cancelNotification(task.notificationId);
      const nextId = notificationPermission
        ? await scheduleTask(task.id, task.title, task.hour, task.minute, task.repeatDaily)
        : null;
      await setNotificationId(task.id, nextId);
    } else {
      await completeTaskFromNotification(task.id);
    }
    await refresh();
  }

  function openCreate() {
    setEditingTask(null);
    setEditorVisible(true);
  }

  function openEdit(task: Task) {
    setEditingTask(task);
    setEditorVisible(true);
  }

  function renderTask({ item }: { item: Task }) {
    const status = taskStatus(item, dateKey);
    const isDone = status === 'completed';

    return (
      <TouchableOpacity
        activeOpacity={0.9}
        style={[styles.taskCard, isDone && styles.taskCardDone]}
        onPress={() => openEdit(item)}
      >
        <TouchableOpacity
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isDone }}
          style={[styles.checkbox, isDone && styles.checkboxDone]}
          onPress={() => toggleComplete(item)}
        >
          {isDone ? <Text style={styles.checkmark}>✓</Text> : null}
        </TouchableOpacity>

        <View style={styles.taskMain}>
          <Text style={[styles.taskTitle, isDone && styles.doneTitle]} numberOfLines={2}>
            {item.title}
          </Text>
          <View style={styles.metaRow}>
            <Text style={styles.taskTime}>{formatTime(item.hour, item.minute)}</Text>
            {item.repeatDaily ? <Text style={styles.repeatTag}>КАЖДЫЙ ДЕНЬ</Text> : null}
          </View>
          <Text style={[
            styles.status,
            status === 'completed' ? styles.statusDone :
              status === 'overdue' ? styles.statusLate : styles.statusPending,
          ]}>
            {status === 'completed' ? 'Выполнено' :
              status === 'overdue' ? 'Просрочено' : 'Ожидает'}
          </Text>
        </View>

        <TouchableOpacity
          accessibilityLabel="Удалить задачу"
          style={styles.deleteButton}
          onPress={() => askDelete(item)}
        >
          <Text style={styles.deleteIcon}>×</Text>
        </TouchableOpacity>
      </TouchableOpacity>
    );
  }

  const dateLabel = new Date().toLocaleDateString('ru-RU', {
    weekday: 'long', day: 'numeric', month: 'long',
  });

  if (loading) {
    return (
      <SafeAreaView style={styles.loading}>
        <StatusBar style="light" />
        <ActivityIndicator size="large" color="#65C9CC" />
        <Text style={styles.loadingText}>Подготавливаем задачи…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <View style={styles.brandDot} />
          <Text style={styles.brand}>DAILY TRACKER</Text>
          <View style={{ flex: 1 }} />
          <Text style={styles.offline}>ОФЛАЙН</Text>
        </View>

        <Text style={styles.heading}>Задачи на сегодня</Text>
        <Text style={styles.date}>{dateLabel}</Text>

        <View style={styles.progressCard}>
          <View style={styles.progressTop}>
            <Text style={styles.progressLabel}>Твой прогресс</Text>
            <Text style={styles.progressCount}>Выполнено {completedCount} из {tasks.length}</Text>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
        </View>

        {notificationPermission === false ? (
          <TouchableOpacity
            style={styles.permissionWarning}
            onPress={() => configureNotifications().then(async granted => {
              setNotificationPermission(granted);
              if (granted) await reconcileNotifications();
            })}
          >
            <Text style={styles.permissionText}>Уведомления выключены · Нажми, чтобы разрешить</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>РАСПИСАНИЕ</Text>
        <Text style={styles.sectionCount}>{tasks.length} задач</Text>
      </View>

      <FlatList
        data={tasks}
        keyExtractor={item => item.id}
        renderItem={renderTask}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>✦</Text>
            <Text style={styles.emptyTitle}>Пока свободно</Text>
            <Text style={styles.emptyDescription}>Добавь первую задачу и собери план на день.</Text>
          </View>
        }
      />

      <TouchableOpacity style={styles.addButton} activeOpacity={0.85} onPress={openCreate}>
        <Text style={styles.addIcon}>+</Text>
        <Text style={styles.addLabel}>Добавить задачу</Text>
      </TouchableOpacity>

      <TaskEditor
        visible={editorVisible}
        task={editingTask}
        onClose={() => {
          setEditorVisible(false);
          setEditingTask(null);
        }}
        onSave={saveTask}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#090B0C' },
  loading: { flex: 1, backgroundColor: '#090B0C', alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: '#89939D', marginTop: 14, fontSize: 13 },
  header: { paddingHorizontal: 22, paddingTop: 16, paddingBottom: 8 },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  brandDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#65C9CC', marginRight: 9 },
  brand: { color: '#65C9CC', fontSize: 11, fontWeight: '900', letterSpacing: 2.8 },
  offline: { color: '#69737D', fontSize: 9, fontWeight: '800', letterSpacing: 1.4 },
  heading: { color: '#F3F6F7', fontSize: 29, fontWeight: '800', marginTop: 19, letterSpacing: -0.8 },
  date: { color: '#89939D', fontSize: 14, marginTop: 5, textTransform: 'capitalize' },
  progressCard: { backgroundColor: '#171D23', borderRadius: 17, padding: 16, marginTop: 22, borderWidth: 1, borderColor: '#202830' },
  progressTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 13 },
  progressLabel: { color: '#AAB4BD', fontSize: 12, fontWeight: '600' },
  progressCount: { color: '#F1F5F6', fontSize: 12, fontWeight: '700' },
  progressTrack: { height: 7, backgroundColor: '#303941', borderRadius: 8, overflow: 'hidden' },
  progressFill: { height: 7, backgroundColor: '#65C9CC', borderRadius: 8 },
  permissionWarning: { backgroundColor: '#33291A', borderRadius: 10, padding: 11, marginTop: 12 },
  permissionText: { color: '#F0C77B', fontSize: 11, fontWeight: '600' },
  listHeader: { paddingHorizontal: 22, paddingTop: 22, paddingBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: '#7D8994', fontSize: 10, fontWeight: '900', letterSpacing: 2 },
  sectionCount: { color: '#69747E', fontSize: 11 },
  listContent: { paddingHorizontal: 17, paddingBottom: 115, flexGrow: 1 },
  taskCard: { backgroundColor: '#171D23', borderRadius: 16, borderWidth: 1, borderColor: '#222A32', padding: 15, marginBottom: 10, flexDirection: 'row', alignItems: 'center' },
  taskCardDone: { opacity: 0.62 },
  checkbox: { width: 25, height: 25, borderWidth: 1.6, borderColor: '#64717C', borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  checkboxDone: { backgroundColor: '#65C9CC', borderColor: '#65C9CC' },
  checkmark: { color: '#071113', fontSize: 16, fontWeight: '900', lineHeight: 19 },
  taskMain: { flex: 1, marginLeft: 13 },
  taskTitle: { color: '#EDF1F3', fontSize: 14, fontWeight: '700', lineHeight: 19 },
  doneTitle: { textDecorationLine: 'line-through', color: '#9BA5AE' },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 5 },
  taskTime: { color: '#65C9CC', fontSize: 12, fontWeight: '800', fontVariant: ['tabular-nums'] },
  repeatTag: { color: '#89949E', fontSize: 8, fontWeight: '900', letterSpacing: 1, marginLeft: 9 },
  status: { fontSize: 10, fontWeight: '700', marginTop: 5 },
  statusDone: { color: '#65C9CC' },
  statusLate: { color: '#F18C86' },
  statusPending: { color: '#8D9FE0' },
  deleteButton: { width: 34, height: 40, alignItems: 'flex-end', justifyContent: 'center', paddingLeft: 8 },
  deleteIcon: { color: '#75808A', fontSize: 27, fontWeight: '300' },
  emptyCard: { marginTop: 35, alignItems: 'center', padding: 28, borderRadius: 18, borderWidth: 1, borderColor: '#222A32', backgroundColor: '#12171C' },
  emptyIcon: { color: '#65C9CC', fontSize: 30, marginBottom: 10 },
  emptyTitle: { color: '#E8EEF0', fontSize: 17, fontWeight: '800' },
  emptyDescription: { color: '#7F8A94', fontSize: 12, textAlign: 'center', marginTop: 7, lineHeight: 18 },
  addButton: { position: 'absolute', left: 18, right: 18, bottom: 17, height: 58, borderRadius: 17, backgroundColor: '#65C9CC', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', elevation: 8 },
  addIcon: { color: '#071113', fontSize: 28, fontWeight: '500', marginRight: 9, lineHeight: 31 },
  addLabel: { color: '#071113', fontSize: 14, fontWeight: '900' },
});
