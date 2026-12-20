export type TaskStatus = 'completed' | 'overdue' | 'pending';

export interface Task {
  id: string;
  title: string;
  hour: number;
  minute: number;
  repeatDaily: boolean;
  completedDate: string | null;
  notificationId: string | null;
  createdAt: string;
}

export interface TaskDraft {
  title: string;
  hour: number;
  minute: number;
  repeatDaily: boolean;
}
