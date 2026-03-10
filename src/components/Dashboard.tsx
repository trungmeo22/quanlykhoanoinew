import React from 'react';
import HolterTracking from './HolterTracking';
import FunctionMenu from './FunctionMenu';
import WeeklyTaskList from './WeeklyTaskList';

interface DashboardProps {
  setCurrentView: (view: string) => void;
}

export default function Dashboard({ setCurrentView }: DashboardProps) {
  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <HolterTracking />
      <FunctionMenu onNavigate={setCurrentView} />
      <WeeklyTaskList />
    </div>
  );
}
