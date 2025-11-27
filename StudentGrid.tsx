
import React from 'react';
import { Student } from './types';

interface StudentGridProps {
  students: Student[];
  onSelect: (student: Student) => void;
}

const StudentGrid: React.FC<StudentGridProps> = ({ students, onSelect }) => {
  return (
    <div className="flex justify-center w-full h-full overflow-hidden">
      <div className="grid grid-cols-5 gap-3 sm:gap-4 lg:gap-5 w-full max-w-7xl content-start sm:content-center h-full sm:h-auto">
        {students.map((student) => (
          <button
            key={student.id}
            onClick={() => onSelect(student)}
            className="relative bg-white h-20 sm:h-24 lg:h-28 rounded-2xl border-[3px] border-indigo-100 shadow-[0_4px_0_0_rgba(224,231,255,1)] hover:shadow-[0_2px_0_0_rgba(224,231,255,1)] hover:translate-y-[2px] hover:border-indigo-300 active:translate-y-[4px] active:shadow-none active:border-indigo-400 transition-all duration-150 flex flex-col items-center justify-center group overflow-hidden px-1"
          >
            {/* Number Badge */}
            <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 w-6 h-6 sm:w-8 sm:h-8 flex items-center justify-center bg-indigo-50 rounded-full text-indigo-400 font-display font-bold text-sm sm:text-lg group-hover:bg-indigo-100 group-hover:text-indigo-600 transition-colors">
              {student.id}
            </div>
            
            {/* Name */}
            <div className="w-full text-center mt-3 z-10 px-0.5">
              <span className="text-2xl sm:text-3xl lg:text-4xl font-display text-gray-700 group-hover:text-indigo-600 transition-colors tracking-tight whitespace-nowrap">
                {student.name}
              </span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export default StudentGrid;
