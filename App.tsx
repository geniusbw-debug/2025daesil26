
import React, { useState, useEffect } from 'react';
import StudentGrid from './StudentGrid';
import TaskSelector from './TaskSelector';
import AdminPanel from './AdminPanel';
import { AppView, Student, Task, Submission, AppConfig } from './types';
import { DEFAULT_TASKS, DEFAULT_STUDENTS } from './constants';
import { saveSubmissionLocal, syncToGoogleSheet, fetchConfigFromSheet } from './submissionService';

// [수정됨] 라이브러리 주소가 아닌, 이전에 사용하던 정상적인 웹 앱 URL(/exec)로 복구했습니다.
// 만약 이 주소가 아니라면, 관리자 패널에서 올바른 URL을 입력해주세요.
const FIXED_SHEET_URL = "https://script.google.com/macros/s/AKfycby1E1KhyFmO-_lskmKucDnoHrfrYe9sXZUZ4dRiE_qFhXfP_zJiZCveeBLAla7R3fpn/exec";

const App: React.FC = () => {
  const [view, setView] = useState<AppView>(AppView.STUDENT_SELECT);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [config, setConfig] = useState<AppConfig>(() => {
    const saved = localStorage.getItem('kiosk_config');
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        ...parsed,
        sheetUrl: FIXED_SHEET_URL, // 고정 URL 적용
        students: parsed.students || DEFAULT_STUDENTS,
        adminPassword: parsed.adminPassword || '0000'
      };
    }
    return { 
      sheetUrl: FIXED_SHEET_URL, 
      tasks: DEFAULT_TASKS, 
      teacherMode: false,
      students: DEFAULT_STUDENTS,
      adminPassword: '0000'
    };
  });
  
  const [adminOpen, setAdminOpen] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Load config from Sheet on startup
  useEffect(() => {
    const loadRemoteConfig = async () => {
      if (config.sheetUrl) {
        try {
          const remoteConfig = await fetchConfigFromSheet(config.sheetUrl);
          if (remoteConfig) {
            console.log("Loaded config from Sheet:", remoteConfig);
            const newConfig = {
              ...remoteConfig,
              sheetUrl: FIXED_SHEET_URL,
            };
            setConfig(newConfig);
            localStorage.setItem('kiosk_config', JSON.stringify(newConfig));
          }
        } catch (e) {
          console.warn("Failed to load remote config (offline or bad URL):", e);
        }
      }
    };
    loadRemoteConfig();
  }, []);

  useEffect(() => {
    localStorage.setItem('kiosk_config', JSON.stringify(config));
  }, [config]);

  const handleStudentSelect = (student: Student) => {
    setSelectedStudent(student);
    setView(AppView.TASK_SELECT);
  };

  const handleTaskSelect = async (task: Task) => {
    if (!selectedStudent) return;
    
    setIsSubmitting(true);

    const submission: Submission = {
      studentId: selectedStudent.id,
      studentName: selectedStudent.name,
      taskLabel: task.label,
      timestamp: new Date().toISOString(),
      synced: false
    };

    saveSubmissionLocal(submission);

    if (config.sheetUrl) {
      syncToGoogleSheet(submission, config.sheetUrl);
    }

    setIsSubmitting(false);
    setView(AppView.SUCCESS);

    setTimeout(() => {
      setView(AppView.STUDENT_SELECT);
      setSelectedStudent(null);
    }, 1000);
  };

  const handleAdminUpdate = (newConfig: AppConfig) => {
    setConfig(newConfig);
  };

  const handleAdminClick = () => {
    setShowPasswordModal(true);
    setPasswordInput('');
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const currentPass = config.adminPassword || '0000';
    
    if (passwordInput === currentPass) {
      setShowPasswordModal(false);
      setAdminOpen(true);
    } else {
      alert('비밀번호가 틀렸습니다.');
      setPasswordInput('');
    }
  };

  return (
    <div className="min-h-screen bg-[#FDFBF7] flex flex-col font-sans text-slate-800 relative selection:bg-indigo-100 h-screen overflow-hidden">
      
      {/* Header - Reduced padding for tablet fit */}
      <header className="bg-transparent sticky top-0 z-10 px-4 py-4 flex justify-center items-center shrink-0">
        <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-display font-bold text-slate-700 tracking-tight drop-shadow-sm text-center">
          2025 2학년 6반
        </h1>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col px-2 sm:px-4 pb-4 overflow-hidden items-center w-full max-h-full">
        
        {view === AppView.STUDENT_SELECT && (
          <div className="flex-1 w-full animate-fade-in h-full flex justify-center items-center">
            <StudentGrid students={config.students} onSelect={handleStudentSelect} />
          </div>
        )}

        {view === AppView.TASK_SELECT && selectedStudent && (
          <div className="flex-1 w-full overflow-y-auto flex items-center justify-center">
            <TaskSelector 
              student={selectedStudent} 
              tasks={config.tasks} 
              onSelectTask={handleTaskSelect} 
              onBack={() => setView(AppView.STUDENT_SELECT)}
              isSubmitting={isSubmitting}
            />
          </div>
        )}

        {view === AppView.SUCCESS && (
          <div className="fixed inset-0 z-50 bg-indigo-900/40 backdrop-blur-sm flex flex-col items-center justify-center p-6 animate-fade-in">
            <div className="bg-white rounded-[2.5rem] p-12 text-center max-w-xl w-full shadow-[0_20px_50px_rgba(0,0,0,0.2)] transform scale-105 transition-transform border-8 border-indigo-100 relative overflow-hidden">
              <div className="text-8xl mb-6 animate-bounce">👍</div>
              <h2 className="text-6xl font-display text-indigo-600 font-bold mb-8 tracking-tight">제출 완료</h2>
              
              {/* Progress Bar - Fills up from left to right */}
              <div className="absolute bottom-0 left-0 w-full h-4 bg-gray-100">
                <div className="h-full bg-gradient-to-r from-indigo-400 to-indigo-600 animate-grow-width origin-left shadow-[0_0_10px_rgba(99,102,241,0.5)]" />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Admin Button */}
      <button 
        onClick={handleAdminClick}
        className="fixed bottom-3 right-3 text-gray-300 hover:text-gray-500 transition-colors p-2 z-40 opacity-30 hover:opacity-100"
        aria-label="Admin Settings"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      </button>

      {/* Password Modal */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-xs shadow-xl">
            <h3 className="text-lg font-bold mb-4 text-center">관리자 비밀번호</h3>
            <form onSubmit={handlePasswordSubmit}>
              <input 
                type="password" 
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full p-3 border rounded-lg mb-4 text-center text-xl tracking-widest"
                placeholder="****"
                autoFocus
              />
              <div className="flex gap-2">
                <button 
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="flex-1 py-2 bg-gray-200 rounded-lg font-bold"
                >
                  취소
                </button>
                <button 
                  type="submit"
                  className="flex-1 py-2 bg-indigo-600 text-white rounded-lg font-bold"
                >
                  확인
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {adminOpen && (
        <AdminPanel 
          onClose={() => setAdminOpen(false)} 
          config={config} 
          onUpdateConfig={handleAdminUpdate} 
        />
      )}

      <style>{`
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in {
          animation: fade-in 0.3s ease-out forwards;
        }
        @keyframes grow-width {
          from { width: 0%; }
          to { width: 100%; }
        }
        .animate-grow-width {
          animation: grow-width 1s linear forwards;
        }
      `}</style>
    </div>
  );
};

export default App;
