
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
    
    // Check if response is OK or HTML (which indicates error or redirect to auth page)
    const text = await response.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch (e) {
      console.error("Invalid JSON response from sheet (likely HTML error page):", text.substring(0, 100));
      return [];
    }

    if (result.result === "success" && Array.isArray(result.data)) {
      return result.data.map((item: any) => {
        // 날짜 파싱 안전장치
        let isoDate = new Date().toISOString();
        if (item.date) {
           if (item.date.includes('-')) {
             isoDate = new Date(item.date + 'T12:00:00').toISOString();
           } else {
             const str = String(item.date);
             if (str.length === 8) {
               const ymd = str.substring(0,4) + '-' + str.substring(4,6) + '-' + str.substring(6,8);
               isoDate = new Date(ymd + 'T12:00:00').toISOString();
             }
           }
        }
        
        return {
          studentId: 0,
          studentName: item.studentName,
          taskLabel: item.taskLabel,
          timestamp: isoDate,
          synced: true
        };
      });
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
    
    const text = await response.text();
    let result;
    try {
      result = JSON.parse(text);
    } catch (e) {
      console.warn("Invalid config response (likely HTML):", text.substring(0, 50));
      return null;
    }

    if (result.result === "success" && result.config) {
      return result.config as AppConfig;
    }
    return null;
  } catch (error) {
    console.error("Failed to fetch config from sheet", error);
    return null;
  }
};
