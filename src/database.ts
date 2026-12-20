import * as SQLite from 'expo-sqlite';
import type { Task, TaskDraft } from './types';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function getDB(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('daily-tracker.db').then(async db => {
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS tasks (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          hour INTEGER NOT NULL,
          minute INTEGER NOT NULL,
          repeatDaily INTEGER NOT NULL DEFAULT 0,
          completedDate TEXT,
          notificationId TEXT,
          createdAt TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS tasks_time_idx ON tasks(hour, minute);
      `);
      return db;
    });
  }
  return dbPromise;
}

export async function listTasks(): Promise<Task[]> {
  const db = await getDB();
  const rows = await db.getAllAsync<Omit<Task, 'repeatDaily'> & { repeatDaily: number }>(
    'SELECT * FROM tasks ORDER BY hour ASC, minute ASC, createdAt ASC'
  );
  return rows.map(row => ({ ...row, repeatDaily: row.repeatDaily === 1 }));
}

export async function getTask(id: string): Promise<Task | null> {
  const db = await getDB();
  const row = await db.getFirstAsync<Omit<Task, 'repeatDaily'> & { repeatDaily: number }>(
    'SELECT * FROM tasks WHERE id = ?', id
  );
  return row ? { ...row, repeatDaily: row.repeatDaily === 1 } : null;
}

export async function insertTask(id: string, draft: TaskDraft, notificationId: string | null): Promise<void> {
  const db = await getDB();
  await db.runAsync(
    `INSERT INTO tasks (id, title, hour, minute, repeatDaily, completedDate, notificationId, createdAt)
     VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
    id, draft.title, draft.hour, draft.minute, draft.repeatDaily ? 1 : 0,
    notificationId, new Date().toISOString()
  );
}

export async function updateTask(
  id: string,
  draft: TaskDraft,
  notificationId: string | null
): Promise<void> {
  const db = await getDB();
  await db.runAsync(
    `UPDATE tasks SET title = ?, hour = ?, minute = ?, repeatDaily = ?,
     completedDate = NULL, notificationId = ? WHERE id = ?`,
    draft.title, draft.hour, draft.minute, draft.repeatDaily ? 1 : 0,
    notificationId, id
  );
}

export async function setTaskCompleted(id: string, completed: boolean): Promise<void> {
  const db = await getDB();
  await db.runAsync(
    'UPDATE tasks SET completedDate = ? WHERE id = ?',
    completed ? todayKey() : null,
    id
  );
}

export async function setNotificationId(id: string, notificationId: string | null): Promise<void> {
  const db = await getDB();
  await db.runAsync(
    'UPDATE tasks SET notificationId = ? WHERE id = ?',
    notificationId, id
  );
}

export async function deleteTask(id: string): Promise<void> {
  const db = await getDB();
  await db.runAsync('DELETE FROM tasks WHERE id = ?', id);
}
