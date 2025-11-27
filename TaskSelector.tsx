
import React, { useMemo } from 'react';
import { Task, Student } from './types';

interface TaskSelectorProps {
  student: Student;
  tasks: Task[];
  onSelectTask: (task: Task) => void;
  onBack: () => void;
  isSubmitting: boolean;
}

const TaskSelector: React.FC<TaskSelectorProps> = ({ student, tasks, onSelectTask, onBack, isSubmitting }) => {
  const formattedDate = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const date = now.getDate();
    const day = ['일', '월', '화', '수', '목', '금', '토'][now.getDay()];
    return `${year}.${month}.${date}(${day})`;
  }, []);

  return (
    <div className="flex flex-col items-center min-h-[60vh] w-full max-w-5xl mx-auto p-4 sm:p-6 animate-fade-in relative">
      
      {/* Header Section: Back - Name - Date */}
      <div className="w-full flex items-center justify-between mb-8 pb-4 border-b border-gray-100">
        {/* Back Button */}
        <button
          onClick={onBack}
          disabled={isSubmitting}
          className="p-3 rounded-full bg-white border-2 border-gray-200 text-gray-600 hover:bg-gray-100 hover:border-gray-300 transition-all shadow-sm group shrink-0"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-8 w-8 transform group-hover:-translate-x-1 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
        </button>

        {/* Student Name (Center, Big) */}
        <div className="flex-1 text-center px-4">
           <span className="text-4xl sm:text-5xl md:text-6xl font-display font-bold text-indigo-600 drop-shadow-sm">
             {student.name}
           </span>
        </div>

        {/* Date (Right side) */}
        <div className="text-xl sm:text-2xl font-bold text-gray-400 shrink-0">
          {formattedDate}
        </div>
      </div>

      {/* Tasks Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-6 w-full max-w-4xl">
        {tasks.map((task) => (
          <button
            key={task.id}
            disabled={isSubmitting}
            onClick={() => onSelectTask(task)}
            className="flex flex-col items-center justify-center p-8 bg-white border-4 border-yellow-100 rounded-3xl shadow-sm hover:shadow-xl hover:border-yellow-300 hover:bg-yellow-50 transition-all duration-200 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed min-h-[200px]"
          >
            <span className="text-8xl mb-4 filter drop-shadow-sm">{task.icon}</span>
            <span className="text-3xl font-bold text-gray-700 font-display">{task.label}</span>
          </button>
        ))}
        
        {/* If no tasks are configured */}
        {tasks.length === 0 && (
          <div className="col-span-full text-center text-gray-400 py-10 bg-white rounded-2xl border-2 border-dashed">
            제출할 과제 항목이 없습니다. <br/>관리자 메뉴에서 추가해주세요.
          </div>
        )}
      </div>
    </div>
  );
};

export default TaskSelector;
