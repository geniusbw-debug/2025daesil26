import { Submission, Student, AppConfig } from './types';

const STORAGE_KEY = 'kiosk_submissions';

export const saveSubmissionLocal = (submission: Submission): void => {
  const existing = getSubmissions();
  localStorage.setItem(STORAGE_KEY, JSON.stringify([submission, ...existing]));
};

export const getSubmissions = (): Submission[] => {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored ? JSON.parse(stored) : [];
};

export const clearSubmissions = (): void => {
  localStorage.removeItem(STORAGE_KEY);
};

export const overwriteSubmissions = (submissions: Submission[]): void => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(submissions));
};

export const syncToGoogleSheet = async (submission: Submission, scriptUrl: string): Promise<boolean> => {
  if (!scriptUrl) return false;

  try {
    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors', 
      headers: {
        'Content-Type': 'text/plain', 
      },
      body: JSON.stringify(submission),
    });
    return true;
  } catch (error) {
    console.error("Failed to sync to sheet:", error);
    return false;
  }
};

export const deleteLogFromSheet = async (scriptUrl: string, studentName: string, taskLabel: string, dateStr: string): Promise<boolean> => {
  if (!scriptUrl) return false;
  try {
    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        action: "DELETE_LOG",
        studentName: studentName,
        task: taskLabel,
        date: dateStr
      })
    });
    return true;
  } catch (error) {
    console.error("Delete log failed", error);
    return false;
  }
};

export const syncRosterToSheet = async (students: Student[], scriptUrl: string): Promise<boolean> => {
  if (!scriptUrl) return false;
  try {
    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        action: "SYNC_ROSTER",
        students: students
      })
    });
    return true;
  } catch (error) {
    return false;
  }
};

export const resetSheet = async (scriptUrl: string, students: Student[]): Promise<boolean> => {
  if (!scriptUrl) return false;
  try {
    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        action: "RESET_SHEET", 
        students: students
      })
    });
    return true;
  } catch (error) {
    return false;
  }
};

export const fetchSubmissionsFromSheet = async (scriptUrl: string): Promise<Submission[]> => {
  if (!scriptUrl) return [];
  try {
    const response = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: "FETCH_DATA" })
    });
    
    const result = await response.json();
    if (result.result === "success" && Array.isArray(result.data)) {
      return result.data.map((item: any) => ({
        studentId: 0,
        studentName: item.studentName,
        taskLabel: item.taskLabel,
        timestamp: new Date(item.date + 'T12:00:00').toISOString(),
        synced: true
      }));
    }
    return [];
  } catch (error) {
    console.error("Fetch failed", error);
    return [];
  }
};

export const saveConfigToSheet = async (config: AppConfig, scriptUrl: string): Promise<boolean> => {
  if (!scriptUrl) return false;
  try {
    await fetch(scriptUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({
        action: "SAVE_CONFIG",
        config: config
      })
    });
    return true;
  } catch (error) {
    console.error("Failed to save config to sheet", error);
    return false;
  }
};

export const fetchConfigFromSheet = async (scriptUrl: string): Promise<AppConfig | null> => {
  if (!scriptUrl) return null;
  try {
    const response = await fetch(scriptUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: "LOAD_CONFIG" })
    });
    const result = await response.json();
    if (result.result === "success" && result.config) {
      return result.config as AppConfig;
    }
    return null;
  } catch (error) {
    console.error("Failed to fetch config from sheet", error);
    return null;
  }
};