
import React, { useState, useEffect, useMemo } from 'react';
import { getSubmissions, clearSubmissions, overwriteSubmissions, syncRosterToSheet, resetSheet, deleteLogFromSheet, fetchSubmissionsFromSheet, saveConfigToSheet } from './submissionService';
import { Submission, AppConfig, Task, Student } from './types';
import { GOOGLE_SCRIPT_TEMPLATE } from './constants';

interface AdminPanelProps {
  onClose: () => void;
  config: AppConfig;
  onUpdateConfig: (newConfig: AppConfig) => void;
}

type ConfirmModalState = {
  isOpen: boolean;
  type: 'all' | 'single' | null;
  title: string;
  message: React.ReactNode;
  onConfirm: () => void;
};

const AdminPanel: React.FC<AdminPanelProps> = ({ onClose, config, onUpdateConfig }) => {
  const [logs, setLogs] = useState<Submission[]>([]);
  const [sheetUrl, setSheetUrl] = useState(config.sheetUrl);
  const [activeTab, setActiveTab] = useState<'checklist' | 'students' | 'tasks' | 'settings'>('checklist');

  // Checklist View Mode
  const [checklistMode, setChecklistMode] = useState<'daily' | 'all'>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [isFetching, setIsFetching] = useState(false);

  // Task Management State
  const [tasks, setTasks] = useState<Task[]>(config.tasks);
  const [newTaskLabel, setNewTaskLabel] = useState('');
  const [newTaskIcon, setNewTaskIcon] = useState('');

  // Student Management State
  const [studentList, setStudentList] = useState<string[]>(Array(30).fill(''));
  const [pasteText, setPasteText] = useState('');
  const [showPasteModal, setShowPasteModal] = useState(false);

  // Password Management
  const [newPassword, setNewPassword] = useState(config.adminPassword || '0000');

  // Custom Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState>({
    isOpen: false,
    type: null,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // Success Modal State
  const [showSuccessModal, setShowSuccessModal] = useState(false);

  useEffect(() => {
    setLogs(getSubmissions());
    
    // Initialize student list inputs from config
    const currentList = Array(30).fill('');
    config.students.forEach(s => {
      if (s.id >= 1 && s.id <= 30) {
        currentList[s.id - 1] = s.name;
      }
    });
    setStudentList(currentList);
  }, [config.students]);

  // Auto-fetch data when entering checklist tab
  useEffect(() => {
    if (activeTab === 'checklist' && sheetUrl && sheetUrl.endsWith('/exec')) {
      const loadData = async () => {
        setIsFetching(true);
        try {
          const sheetData = await fetchSubmissionsFromSheet(sheetUrl);
          if (sheetData.length > 0) {
            overwriteSubmissions(sheetData); // Update local storage
            setLogs(sheetData); // Update state
          }
        } catch (e) {
          console.error("Auto-sync failed", e);
        }
        setIsFetching(false);
      };
      loadData();
    }
  }, [activeTab, sheetUrl]);

  // --- Actions ---

  const openConfirmModal = (type: 'all' | 'single', title: string, message: React.ReactNode, onConfirm: () => void) => {
    setConfirmModal({
      isOpen: true,
      type,
      title,
      message,
      onConfirm: () => {
        onConfirm();
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleClearAllLogs = () => {
    openConfirmModal(
      'all',
      '전체 기록 초기화',
      <div className="text-center">
        <p className="text-red-500 font-bold mb-2">🚨 경고: 모든 데이터가 삭제됩니다!</p>
        <p className="text-gray-600">
          정말로 모든 학생의 제출 기록을 삭제하시겠습니까?<br/>
          이 작업은 앱의 데이터와 구글 시트의 기록을 모두 초기화합니다.
        </p>
      </div>,
      () => {
        clearSubmissions();
        setLogs([]);
        
        if (sheetUrl) {
           const currentStudents = config.students;
           resetSheet(sheetUrl, currentStudents).then(() => {
             console.log("Sheet reset and roster synced.");
           });
        }
      }
    );
  };

  const handleDeleteSingleLog = (studentName: string, taskLabel: string, dateStr: string) => {
    openConfirmModal(
      'single',
      '개별 기록 삭제',
      <div className="text-center">
        <p className="mb-2">
          <span className="font-bold text-indigo-600">{studentName}</span> 학생의<br/>
          <span className="font-bold text-indigo-600">[{dateStr} {taskLabel}]</span><br/>
          제출 기록을 삭제하시겠습니까?
        </p>
      </div>,
      () => {
        const newLogs = logs.filter(log => {
          const logDateStr = new Date(new Date(log.timestamp).getTime() - (new Date(log.timestamp).getTimezoneOffset() * 60000)).toISOString().split('T')[0];
          const isTarget = (log.studentName === studentName && log.taskLabel === taskLabel && logDateStr === dateStr);
          return !isTarget;
        });
        
        overwriteSubmissions(newLogs);
        setLogs(newLogs);

        if (sheetUrl) {
           deleteLogFromSheet(sheetUrl, studentName, taskLabel, dateStr).then(success => {
             console.log("Deleted from sheet:", success);
           });
        }
      }
    );
  };

  const handleSaveConfig = () => {
    const cleanSheetUrl = sheetUrl.trim();
    const updatedStudents: Student[] = studentList
      .map((name, index) => ({ id: index + 1, name: name.trim() }))
      .filter(s => s.name !== '');

    const newConfig = { 
      ...config, 
      sheetUrl: cleanSheetUrl, 
      tasks, 
      students: updatedStudents,
      adminPassword: newPassword
    };

    onUpdateConfig(newConfig);
    setSheetUrl(cleanSheetUrl); 
    
    // Auto-sync roster to Google Sheet whenever config is saved
    if (cleanSheetUrl && cleanSheetUrl.endsWith('/exec')) {
      syncRosterToSheet(updatedStudents, cleanSheetUrl)
        .then(() => console.log("Auto-synced roster to sheet"))
        .catch(err => console.error("Auto-sync failed", err));
        
      saveConfigToSheet(newConfig, cleanSheetUrl)
        .then(() => console.log("Auto-synced config to sheet"))
        .catch(err => console.error("Config sync failed", err));
    }
    
    setShowSuccessModal(true);
  };

  const handleCopyScript = () => {
    navigator.clipboard.writeText(GOOGLE_SCRIPT_TEMPLATE);
    alert('코드가 복사되었습니다. 구글 Apps Script에 붙여넣고 꼭 [새 배포]를 해주세요!');
  };

  const handleAddTask = () => {
    if (!newTaskLabel.trim()) return;
    const newTask: Task = {
      id: `task-${Date.now()}`,
      label: newTaskLabel,
      icon: newTaskIcon || '📝'
    };
    setTasks([...tasks, newTask]);
    setNewTaskLabel('');
    setNewTaskIcon('');
  };

  const handleDeleteTask = (id: string) => {
    if (confirm('이 항목을 삭제하시겠습니까?')) {
      setTasks(tasks.filter(t => t.id !== id));
    }
  };

  const handlePasteStudents = () => {
    if (!pasteText.trim()) return;
    
    const names = pasteText.split(/\n/).map(s => s.trim()).filter(s => s !== '');
    const newList = [...studentList];
    
    names.forEach((name, i) => {
      if (i < 30) {
        newList[i] = name;
      }
    });
    
    setStudentList(newList);
    setPasteText('');
    setShowPasteModal(false);
  };

  // ... (Data Processing memo logic remains same) ...
  const dailyChecklistData = useMemo(() => {
    const data = new Map<string, Set<string>>(); 
    const targetDateStr = selectedDate; 
    
    logs.forEach(log => {
      const logDate = new Date(log.timestamp);
      const localDate = new Date(logDate.getTime() - (logDate.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
      
      if (localDate === targetDateStr) {
        if (!data.has(log.studentName)) {
          data.set(log.studentName, new Set());
        }
        data.get(log.studentName)?.add(log.taskLabel);
      }
    });
    return data;
  }, [logs, selectedDate]);

  const allDates = useMemo(() => {
    const dates = new Set<string>();
    logs.forEach(log => {
      const d = new Date(log.timestamp);
      const dateStr = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
      dates.add(dateStr);
    });
    return Array.from(dates).sort().reverse(); 
  }, [logs]);

  const allChecklistData = useMemo(() => {
    const data = new Map<string, Map<string, Set<string>>>();

    logs.forEach(log => {
      const d = new Date(log.timestamp);
      const dateStr = new Date(d.getTime() - (d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
      
      if (!data.has(log.studentName)) {
        data.set(log.studentName, new Map());
      }
      const dateMap = data.get(log.studentName)!;
      
      if (!dateMap.has(dateStr)) {
        dateMap.set(dateStr, new Set());
      }
      dateMap.get(dateStr)?.add(log.taskLabel);
    });
    return data;
  }, [logs]);

  const ID_COL_WIDTH = "w-24 min-w-[6rem]";
  const NAME_COL_WIDTH = "w-48 min-w-[12rem]"; 
  const ID_COL_LEFT = "left-0";
  const NAME_COL_LEFT = "left-24"; 

  const SaveButton = () => (
    <button
      onClick={handleSaveConfig}
      className="w-full bg-indigo-600 text-white py-3 rounded-xl font-sans font-medium text-lg hover:bg-indigo-700 shadow-lg hover:shadow-xl transition-all active:scale-95 flex items-center justify-center gap-2"
    >
      <span>💾</span> 설정 저장하기
    </button>
  );

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white rounded-2xl w-full max-w-6xl h-[90vh] flex flex-col shadow-2xl overflow-hidden border-4 border-indigo-50">
        <div className="bg-indigo-600 text-white p-5 flex justify-between items-center shrink-0 shadow-md">
          <h2 className="text-3xl font-sans font-medium flex items-center gap-2">
            <span>⚙️</span> 선생님 설정 페이지
          </h2>
          <div className="flex items-center gap-4">
             {isFetching && (
               <span className="text-white/90 text-sm font-bold animate-pulse flex items-center gap-1 bg-white/20 px-3 py-1 rounded-full">
                 <span className="animate-spin">🔄</span> 동기화 중...
               </span>
             )}
            <button onClick={onClose} className="bg-white/20 hover:bg-white/30 rounded-full p-2 text-white transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex border-b overflow-x-auto shrink-0 bg-white">
          {['checklist', 'students', 'tasks', 'settings'].map(tab => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab as any)}
              className={`flex-1 py-4 px-6 font-medium text-lg whitespace-nowrap transition-all ${activeTab === tab ? 'text-indigo-600 border-b-4 border-indigo-600 bg-indigo-50' : 'text-gray-400 hover:text-gray-600 hover:bg-gray-50'}`}
            >
              {{
                'checklist': '📋 제출 확인',
                'students': '👦 학생 명단',
                'tasks': '📝 제출 항목',
                'settings': '⚙️ 설정'
              }[tab]}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-hidden flex flex-col bg-gray-50">
          {/* ... Checklist Tab ... */}
          {activeTab === 'checklist' && (
            <div className="flex flex-col h-full">
              <div className="p-4 flex items-center justify-between bg-white shrink-0 border-b shadow-sm gap-4 flex-wrap">
                <div className="flex items-center gap-2 bg-gray-100 rounded-xl p-1">
                  <button onClick={() => setChecklistMode('daily')} className={`px-5 py-2.5 rounded-lg text-sm font-medium transition-all ${checklistMode === 'daily' ? 'bg-white text-indigo-600 shadow-md ring-1 ring-black/5' : 'text-gray-500 hover:text-gray-700'}`}>날짜별 보기</button>
                  <button onClick={() => setChecklistMode('all')} className={`px-5 py-2.5 rounded-lg text-sm font-medium transition-all ${checklistMode === 'all' ? 'bg-white text-indigo-600 shadow-md ring-1 ring-black/5' : 'text-gray-500 hover:text-gray-700'}`}>전체 보기</button>
                </div>

                {checklistMode === 'daily' && (
                   <div className="relative group">
                     <div className="flex items-center gap-3 bg-white pl-4 pr-2 py-2 rounded-xl border-2 border-indigo-100 hover:border-indigo-300 transition-colors shadow-sm cursor-pointer">
                        <span className="text-2xl">📆</span>
                        <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="text-lg font-bold text-gray-700 outline-none bg-transparent cursor-pointer font-display" />
                     </div>
                  </div>
                )}
                
                <div className="flex items-center gap-2 ml-auto">
                  <button onClick={handleClearAllLogs} className="flex items-center gap-2 bg-white text-red-500 border-2 border-red-100 hover:bg-red-50 hover:border-red-300 hover:text-red-600 px-4 py-2.5 rounded-xl transition-all shadow-sm active:scale-95 group">
                    <span className="group-hover:rotate-12 transition-transform">🗑️</span>
                    <span className="text-sm font-bold">전체 기록 초기화</span>
                  </button>
                </div>
              </div>
              
              {/* Daily View */}
              {checklistMode === 'daily' && (
                <div className="flex-1 overflow-auto p-4 md:p-6">
                  <div className="bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden">
                    <table className="min-w-full w-auto border-collapse">
                      <thead className="bg-indigo-50 text-indigo-900 sticky top-0 z-20">
                        <tr>
                          <th className={`p-4 border-b border-indigo-200 text-center font-bold sticky z-30 bg-indigo-50 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.1)] ${ID_COL_WIDTH} ${ID_COL_LEFT}`}>번호</th>
                          <th className={`p-4 border-b border-indigo-200 text-center font-bold sticky z-30 bg-indigo-50 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.1)] ${NAME_COL_WIDTH} ${NAME_COL_LEFT}`}>이름</th>
                          {tasks.map(task => (<th key={task.id} className="p-4 border-b border-indigo-200 w-32 min-w-[8rem] text-center bg-indigo-50/50"><span className="font-bold text-lg text-gray-800 truncate w-full">{task.label}</span></th>))}
                          <th className="border-b border-indigo-200 w-full bg-transparent"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {config.students.map((student) => (
                          <tr key={student.id} className="hover:bg-indigo-50/30 transition-colors group">
                            <td className={`p-3 text-center text-gray-400 font-display text-xl sticky z-10 bg-white group-hover:bg-indigo-50 border-r border-gray-100 ${ID_COL_WIDTH} ${ID_COL_LEFT}`}>{student.id}</td>
                            <td className={`p-3 text-center font-bold text-gray-800 text-xl sticky z-10 bg-white group-hover:bg-indigo-50 border-r border-gray-100 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.05)] ${NAME_COL_WIDTH} ${NAME_COL_LEFT}`}>{student.name}</td>
                            {tasks.map(task => {
                              const isSubmitted = dailyChecklistData.get(student.name)?.has(task.label);
                              return (
                                <td key={task.id} className="p-3 text-center border-r border-gray-50">
                                  {isSubmitted ? (
                                    <button onClick={() => handleDeleteSingleLog(student.name, task.label, selectedDate)} className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-red-50 text-red-500 animate-fade-in hover:bg-red-100 hover:scale-110 transition-all cursor-pointer" title="클릭하여 삭제"><span className="text-2xl font-bold">⭕</span></button>
                                  ) : (<span className="text-gray-200 text-2xl font-light">·</span>)}
                                </td>
                              );
                            })}
                            <td></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {/* All View */}
              {checklistMode === 'all' && (
                <div className="flex-1 overflow-auto bg-gray-50 relative p-4">
                   {allDates.length === 0 ? (
                     <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-4"><span className="text-6xl grayscale opacity-30">📭</span><span className="text-lg font-bold">아직 제출된 기록이 없습니다.</span></div>
                   ) : (
                    <div className="bg-white rounded-xl shadow-lg border border-gray-100 inline-block min-w-full">
                      <table className="border-collapse w-max">
                        <thead className="sticky top-0 z-20 shadow-md">
                          <tr className="bg-indigo-100 text-indigo-900">
                            <th className={`p-3 sticky z-30 bg-indigo-100 border-b border-indigo-200 text-center font-bold ${ID_COL_WIDTH} ${ID_COL_LEFT}`} rowSpan={2}>번호</th>
                            <th className={`p-3 sticky z-30 bg-indigo-100 border-b border-indigo-200 border-r shadow-[4px_0_8px_-4px_rgba(0,0,0,0.1)] text-center font-bold ${NAME_COL_WIDTH} ${NAME_COL_LEFT}`} rowSpan={2}>이름</th>
                            {allDates.map(date => (<th key={date} colSpan={tasks.length} className="p-2 text-center border-r border-indigo-200 font-bold bg-indigo-50 border-b whitespace-nowrap px-6">{date}</th>))}
                          </tr>
                          <tr className="bg-indigo-50 text-indigo-800">
                            {allDates.map(date => (tasks.map(task => (<th key={`${date}-${task.id}`} className="p-2 w-24 min-w-[6rem] text-center border-r border-indigo-200 border-b hover:bg-indigo-100 transition-colors"><span className="truncate font-bold text-sm sm:text-base">{task.label}</span></th>))))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {config.students.map(student => (
                            <tr key={student.id} className="hover:bg-yellow-50 transition-colors">
                              <td className={`p-2 text-center text-gray-400 font-display text-lg sticky z-10 bg-white hover:bg-yellow-50 border-r border-gray-100 ${ID_COL_WIDTH} ${ID_COL_LEFT}`}>{student.id}</td>
                              <td className={`p-2 text-center font-bold text-gray-800 text-lg sticky z-10 bg-white hover:bg-yellow-50 border-r border-gray-100 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.1)] ${NAME_COL_WIDTH} ${NAME_COL_LEFT}`}>{student.name}</td>
                              {allDates.map(date => (tasks.map(task => {
                                  const submitted = allChecklistData.get(student.name)?.get(date)?.has(task.label);
                                  return (
                                    <td key={`${date}-${task.id}`} className="p-2 text-center border-r border-gray-100">
                                      {submitted ? (<button onClick={() => handleDeleteSingleLog(student.name, task.label, date)} className="inline-block hover:scale-125 transition-transform cursor-pointer" title="클릭하여 삭제"><span className="text-red-500 font-bold text-lg">⭕</span></button>) : (<span className="text-gray-100 text-lg">·</span>)}
                                    </td>
                                  );
                                })))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                   )}
                </div>
              )}
            </div>
          )}

          {/* ... Students Tab ... */}
          {activeTab === 'students' && (
            <div className="space-y-4 h-full flex flex-col p-6">
              <div className="bg-blue-50 p-5 rounded-2xl text-blue-900 flex flex-wrap gap-4 justify-between items-center shadow-sm border border-blue-100">
                 <div className="flex items-center gap-3"><span className="text-2xl">👨‍🎓</span><p className="font-semibold">1번부터 30번까지 이름을 입력해주세요. <span className="font-normal text-blue-700">(빈 칸은 화면에 나오지 않습니다)</span></p></div>
                 <button onClick={() => setShowPasteModal(true)} className="bg-white text-blue-600 border-2 border-blue-200 px-5 py-2.5 rounded-xl font-semibold hover:bg-blue-600 hover:text-white shadow-sm transition-all active:scale-95 flex items-center gap-2"><span>📋</span> 엑셀 명단 붙여넣기</button>
              </div>
              <div className="flex-1 overflow-y-auto pr-2">
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 p-1">
                  {studentList.map((name, index) => (
                    <div key={index} className="flex items-center gap-3 bg-white p-3 rounded-xl border-2 border-gray-100 shadow-sm focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-100 transition-all">
                      <span className="w-8 h-8 flex items-center justify-center bg-gray-100 text-gray-500 rounded-full font-bold text-sm shrink-0">{index + 1}</span>
                      <input type="text" value={name} onChange={(e) => { const newList = [...studentList]; newList[index] = e.target.value; setStudentList(newList); }} className="flex-1 min-w-0 border-none outline-none text-base font-bold text-gray-800 placeholder-gray-300 bg-transparent" placeholder="이름 입력" />
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-4 mt-auto border-t bg-gray-50 sticky bottom-0 z-10"><SaveButton /></div>
            </div>
          )}

          {/* ... Tasks Tab ... */}
          {activeTab === 'tasks' && (
            <div className="space-y-6 p-6 h-full flex flex-col">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                <h3 className="font-bold text-xl text-gray-800 mb-6 flex items-center gap-2"><span>✨</span> 새로운 제출 항목 만들기</h3>
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row gap-4 items-stretch">
                    <div className="shrink-0 flex flex-col gap-1 w-full sm:w-28"><label className="text-xs font-bold text-gray-400 pl-1">아이콘</label><input type="text" value={newTaskIcon} onChange={(e) => setNewTaskIcon(e.target.value)} className="w-full h-16 text-4xl border-2 border-gray-200 rounded-xl text-center focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-all cursor-text bg-gray-50/50" placeholder="📝" /></div>
                    <div className="flex-1 flex flex-col gap-1"><label className="text-xs font-bold text-gray-400 pl-1">항목 이름</label><input type="text" value={newTaskLabel} onChange={(e) => setNewTaskLabel(e.target.value)} placeholder="예: 받아쓰기, 가정통신문" className="w-full h-16 px-6 border-2 border-gray-200 rounded-xl text-xl font-bold focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-all bg-gray-50/50" /></div>
                    <div className="flex flex-col gap-1 justify-end"><button onClick={handleAddTask} className="h-16 bg-indigo-600 hover:bg-indigo-700 text-white px-8 rounded-xl font-bold shadow-md hover:shadow-lg transition-all active:scale-95 text-lg whitespace-nowrap">추가</button></div>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-500 bg-gray-50 p-3 rounded-lg border border-gray-100 whitespace-nowrap overflow-hidden"><span className="text-lg">💡</span><span><strong>Windows키 + 마침표(.)</strong>를 눌러 이모지를 선택하세요.</span></div>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {tasks.map((task) => (
                    <div key={task.id} className="bg-white p-4 rounded-xl shadow-sm border-2 border-transparent hover:border-indigo-100 flex items-center justify-between group transition-all">
                      <div className="flex items-center gap-4"><div className="w-16 h-16 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center text-3xl shadow-inner">{task.icon}</div><span className="font-bold text-xl text-gray-700">{task.label}</span></div>
                      <button onClick={() => handleDeleteTask(task.id)} className="text-gray-300 hover:text-red-500 p-3 rounded-xl hover:bg-red-50 transition-all opacity-0 group-hover:opacity-100" title="삭제"><svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" /></svg></button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="pt-4 border-t mt-auto"><SaveButton /></div>
            </div>
          )}

          {/* ... Settings Tab ... */}
          {activeTab === 'settings' && (
            <div className="space-y-8 p-6 overflow-y-auto">
              <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
                <h3 className="font-bold text-xl text-gray-800 mb-6 border-b pb-4 flex items-center gap-2"><span>🔐</span> 관리자 비밀번호 변경</h3>
                <div className="flex flex-col md:flex-row gap-6">
                  <div className="flex-1"><label className="block text-gray-500 mb-2 font-semibold">새 비밀번호</label><input type="text" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full h-16 border-2 border-gray-200 rounded-xl font-mono text-center text-2xl tracking-[0.5em] focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none transition-all text-gray-700" placeholder="0000" /></div>
                  <div className="flex-1"><label className="block text-gray-500 mb-2 font-semibold">현재 비밀번호</label><div className="w-full h-16 bg-gray-50 border-2 border-gray-100 rounded-xl flex items-center justify-center"><span className="font-mono font-bold text-indigo-600 text-2xl tracking-[0.2em]">{config.adminPassword || '0000'}</span></div></div>
                </div>
              </div>

              <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
                 <h3 className="font-bold text-xl text-gray-800 mb-6 border-b pb-4 flex items-center gap-2"><span className="text-green-600">📊</span> 구글 시트 연동 설정</h3>
                 <div className="bg-green-50 border border-green-100 rounded-xl p-6 mb-6">
                    <h4 className="font-bold text-green-800 mb-3 text-lg">💡 연동 방법 (순서대로 따라하세요)</h4>
                    <ol className="list-decimal list-inside space-y-2 text-green-900 text-sm md:text-base">
                      <li>오른쪽 <strong>[스크립트 복사]</strong> 버튼을 누르세요.</li>
                      <li>선생님의 구글 시트에서 <strong>[확장 프로그램] &gt; [Apps Script]</strong>를 엽니다.</li>
                      <li>기존 코드를 지우고 복사한 코드를 <strong>붙여넣기</strong> 합니다. (저장 💾)</li>
                      <li className="text-red-600 font-bold bg-white/60 p-1 rounded inline-block">우측 상단 [배포] &gt; [새 배포]를 클릭하세요. (업데이트 필수!)</li>
                      <li>유형을 <strong>[웹 앱]</strong>으로 선택하고 아래 내용을 꼭 확인하세요.
                        <ul className="list-disc list-inside ml-6 mt-1 text-red-600 font-bold bg-white/50 p-2 rounded-lg">
                          <li>다음 사용자 권한으로 실행: '나'</li>
                          <li>액세스 권한이 있는 사용자: '모든 사용자' (중요!)</li>
                        </ul>
                      </li>
                      <li>생성된 <strong>웹 앱 URL</strong>을 복사해서 아래 칸에 붙여넣고 저장하세요.</li>
                    </ol>
                    <div className="mt-4 flex justify-end gap-3">
                      <button onClick={handleCopyScript} className="bg-white text-green-700 border-2 border-green-200 px-6 py-3 rounded-xl shadow-sm hover:bg-green-600 hover:text-white hover:border-green-600 font-bold whitespace-nowrap transition-all flex items-center gap-2"><span>📜</span> 스크립트 복사</button>
                    </div>
                 </div>

                <div className="space-y-3">
                  <label className="block text-base font-bold text-gray-700">웹 앱 URL 붙여넣기</label>
                  <input type="text" value={sheetUrl} onChange={(e) => setSheetUrl(e.target.value)} placeholder="https://script.google.com/macros/s/..." className={`w-full p-4 border-2 rounded-xl focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 outline-none font-mono text-sm transition-all text-gray-600 ${sheetUrl && !sheetUrl.trim().endsWith('/exec') ? 'border-red-500 bg-red-50' : 'border-gray-200'}`} />
                  {sheetUrl && !sheetUrl.trim().endsWith('/exec') && (
                    <p className="text-xs text-red-500 font-bold mt-1">
                      ⚠️ 주의: 주소가 '/exec'로 끝나야 합니다. '라이브러리' 주소인지 확인해주세요.
                    </p>
                  )}
                  <p className="text-xs text-gray-400">
                    * 주소가 'https://script.google.com/macros/s/...'로 시작하고 '/exec'로 끝나야 합니다.
                  </p>
                </div>
              </div>
              <div className="pt-4 pb-8"><SaveButton /></div>
            </div>
          )}
        </div>
        {/* ... (Modals remain same) ... */}
        {showPasteModal && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4 z-[60] backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-3xl p-8 w-full max-w-lg shadow-2xl transform transition-all scale-100 border-4 border-indigo-50">
              <h3 className="text-2xl font-bold mb-2 flex items-center gap-2 text-gray-800"><span>📋</span> 엑셀 명단 붙여넣기</h3>
              <p className="text-gray-500 mb-6 leading-relaxed">엑셀이나 한글에서 <strong className="text-indigo-600">학생 이름만 쭉 드래그해서 복사</strong>한 후,<br/> 아래 칸에 붙여넣기(Ctrl+V) 하세요.</p>
              <textarea value={pasteText} onChange={(e) => setPasteText(e.target.value)} className="w-full h-64 border-2 border-gray-200 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100 rounded-2xl p-5 mb-6 text-base resize-none outline-none transition-all" placeholder="예시:&#10;김철수&#10;이영희&#10;박민수..." />
              <div className="flex justify-end gap-3"><button onClick={() => setShowPasteModal(false)} className="px-6 py-3 text-gray-500 hover:bg-gray-100 rounded-xl font-bold transition-colors">취소</button><button onClick={handlePasteStudents} className="px-8 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 shadow-lg hover:shadow-xl active:scale-95 transition-all">명단 적용하기</button></div>
            </div>
          </div>
        )}

        {confirmModal.isOpen && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4 z-[70] backdrop-blur-sm animate-fade-in">
            <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl transform transition-all scale-105 border-4 border-red-50 text-center">
              <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center text-3xl mx-auto mb-4">⚠️</div>
              <h3 className="text-xl font-bold mb-2 text-gray-800">{confirmModal.title}</h3>
              <div className="text-gray-600 mb-8 leading-relaxed whitespace-pre-wrap">{confirmModal.message}</div>
              <div className="flex gap-3"><button onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))} className="flex-1 py-3 bg-gray-100 text-gray-700 rounded-xl font-bold hover:bg-gray-200 transition-colors">취소</button><button onClick={confirmModal.onConfirm} className="flex-1 py-3 bg-red-500 text-white rounded-xl font-bold hover:bg-red-600 shadow-md active:scale-95 transition-all">삭제하기</button></div>
            </div>
          </div>
        )}

        {showSuccessModal && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4 z-[70] backdrop-blur-sm animate-fade-in">
             <div className="bg-white rounded-3xl p-8 w-full max-w-sm shadow-2xl transform transition-all scale-105 border-4 border-rose-50 text-center">
              <div className="w-16 h-16 bg-rose-100 text-rose-500 rounded-full flex items-center justify-center text-3xl mx-auto mb-4">💾</div>
              <h3 className="text-xl font-bold mb-6 text-gray-800">설정이 저장되었습니다.</h3>
              <button onClick={() => setShowSuccessModal(false)} className="w-full py-3 bg-rose-500 text-white rounded-xl font-bold hover:bg-rose-600 shadow-md active:scale-95 transition-all">확인</button>
             </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminPanel;
