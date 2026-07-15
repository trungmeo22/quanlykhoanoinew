import React from 'react';
import { 
  Users, UserMinus, Activity, ClipboardList, 
  HeartPulse, Droplet, FileText, CalendarClock, AlertCircle 
} from 'lucide-react';
import MenuGrid from './MenuGrid';
import { MenuItem } from '../types';

interface FunctionMenuProps {
  onNavigate?: (view: string) => void;
}

export default function FunctionMenu({ onNavigate }: FunctionMenuProps) {
  const items: MenuItem[] = [
    { id: 'hoichan', label: 'Quản lý hội chẩn', icon: <Users className="w-6 h-6" />, color: 'bg-blue-100', action: () => onNavigate?.('hoichan'), textColor: '#104897' },
    { id: 'ravien', label: 'Báo ra viện', icon: <UserMinus className="w-6 h-6" />, color: 'bg-emerald-100', action: () => onNavigate?.('ravien'), textColor: '#19840f' },
    { id: 'dhst-moi', label: 'Báo DHST mới', icon: <Activity className="w-6 h-6" />, color: 'bg-amber-100', action: () => onNavigate?.('dhst-moi'), textColor: '#ba6f0b' },
    { id: 'dhst-ngay', label: 'Báo DHST hàng ngày', icon: <ClipboardList className="w-6 h-6" />, color: 'bg-orange-100', action: () => onNavigate?.('dhst-ngay'), textColor: '#d3330f' },
    { id: 'holter-ha', label: 'Holter HA', icon: <Activity className="w-6 h-6" />, color: 'bg-indigo-100', action: () => onNavigate?.('holter-ha'), textColor: '#225eaa', iconColor: '#3771ec' },
    { id: 'holter-ecg', label: 'Holter ECG', icon: <HeartPulse className="w-6 h-6" />, color: 'bg-rose-100', action: () => onNavigate?.('holter-ecg'), textColor: '#e32d2d', iconColor: '#d33e65' },
    { id: 'duonghuyet', label: 'Báo đường huyết', icon: <Droplet className="w-6 h-6" />, color: 'bg-cyan-100', action: () => onNavigate?.('duonghuyet'), textColor: '#2b66bb', iconColor: '#4c71c8' },
    { id: 'cls', label: 'Báo CLS trả sau', icon: <FileText className="w-6 h-6" />, color: 'bg-violet-100', action: () => onNavigate?.('cls'), textColor: '#820f99', iconColor: '#7d33b2' },
    { id: 'baocaotruc', label: 'Báo cáo trực', icon: <CalendarClock className="w-6 h-6" />, color: 'bg-fuchsia-100', action: () => onNavigate?.('baocaotruc'), textColor: '#c216a1', iconColor: '#c81e82' },
    { id: 'benhnang', label: 'List bệnh nặng', icon: <AlertCircle className="w-6 h-6" />, color: 'bg-red-100', action: () => onNavigate?.('benhnang'), textColor: '#8b0b2f' },
  ];

  return (
    <div className="mt-8">
      <h2 className="text-lg font-bold text-primary-600 dark:text-primary-400 border-b border-gray-200 dark:border-gray-700 pb-2 mb-6">
        Chức Năng Chính
      </h2>
      <MenuGrid items={items} />
    </div>
  );
}
