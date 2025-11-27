export interface Student {
  id: number;
  name: string;
}

export interface Task {
  id: string;
  label: string;
  icon: string;
}

export interface Submission {
  studentId?: number;
  studentName: string;
  taskLabel: string;
  timestamp: string;
  synced: boolean;
}

export interface AppConfig {
  sheetUrl: string;
  tasks: Task[];
  teacherMode: boolean;
  students: Student[];
  adminPassword?: string;
}

export enum AppView {
  STUDENT_SELECT = 'STUDENT_SELECT',
  TASK_SELECT = 'TASK_SELECT',
  SUCCESS = 'SUCCESS',
  ADMIN = 'ADMIN'
}