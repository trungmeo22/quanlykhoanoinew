import React from 'react';
import { 
  Users, UserMinus, Activity, ClipboardList, 
  HeartPulse, Droplet, FileText, CalendarClock, CalendarDays 
} from 'lucide-react';

const MENU_ITEMS = [
  { id: 'hoichan', label: 'Quản lý hội chẩn', icon: Users, color: 'bg-blue-500' },
  { id: 'ravien', label: 'Báo ra viện', icon: UserMinus, color: 'bg-emerald-500' },
  { id: 'dhst-moi', label: 'Báo DHST mới', icon: Activity, color: 'bg-amber-500' },
  { id: 'dhst-ngay', label: 'Báo DHST hàng ngày', icon: ClipboardList, color: 'bg-orange-500' },
  { id: 'holter-ha', label: 'Holter HA', icon: Activity, color: 'bg-indigo-500' },
  { id: 'holter-ecg', label: 'Holter ECG', icon: HeartPulse, color: 'bg-rose-500' },
  { id: 'duonghuyet', label: 'Báo đường huyết', icon: Droplet, color: 'bg-cyan-500' },
  { id: 'cls', label: 'Báo CLS trả sau', icon: FileText, color: 'bg-violet-500' },
  { id: 'baocaotruc', label: 'Báo cáo trực', icon: CalendarClock, color: 'bg-fuchsia-500' },
  { id: 'congviectuan', label: 'Báo công việc tuần', icon: CalendarDays, color: 'bg-teal-500' },
];

interface FunctionMenuProps {
  onNavigate?: (view: string) => void;
}

export default function FunctionMenu({ onNavigate }: FunctionMenuProps) {
  return (
    <div className="mt-8">
      <h2 className="text-lg font-bold text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2 mb-6">
        Chức Năng Chính
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
        {MENU_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => onNavigate && onNavigate(item.id)}
              className="flex flex-col items-center justify-center p-4 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 hover:shadow-md hover:-translate-y-1 transition-all active:scale-95"
            >
              <div className={`${item.color} text-white p-3 rounded-xl mb-3 shadow-sm`}>
                <Icon className="w-6 h-6" />
              </div>
              <span className="text-sm font-medium text-gray-700 dark:text-gray-200 text-center leading-tight">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
