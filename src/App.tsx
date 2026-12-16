import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from './firebase';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { ConfirmDeleteProvider } from './context/ConfirmDeleteContext';
import { SettingsProvider } from './context/SettingsContext';
import { WardDataProvider, useWardData } from './context/WardDataContext';
import { AppUpdateProvider } from './context/AppUpdateContext';
import Login from './components/Login';
import AppShell from './components/AppShell';
import NewPatientsDrawer from './components/NewPatientsDrawer';
import CommandPalette from './components/CommandPalette';
import Dashboard from './components/Dashboard';
import PresentPatientsManagement from './components/PresentPatientsManagement';
import NewVitalSignsManagement from './components/NewVitalSignsManagement';
import CriticalPatientsManagement from './components/CriticalPatientsManagement';
import DutyReportManagement from './components/DutyReportManagement';
import DailyVitalSignsManagement from './components/DailyVitalSignsManagement';
import BloodGlucoseManagement from './components/BloodGlucoseManagement';
import HolterManagement from './components/HolterManagement';
import ConsultationManagement from './components/ConsultationManagement';
import DischargeManagement from './components/DischargeManagement';
import DelayedTestResultManagement from './components/DelayedTestResultManagement';
import ProductivitySection from './components/ProductivitySection';
import ProductivityDashboard from './components/ProductivityDashboard';
import ErrorReportDashboard from './components/ErrorReportDashboard';
import Settings from './components/Settings';

function WorkspaceRouter({ onLogout }: { onLogout: () => void }) {
  const { currentView } = useWardData();

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard />;
      case 'present_patients':
        return <PresentPatientsManagement />;
      case 'new_vitals':
        return <NewVitalSignsManagement />;
      case 'critical_patients':
        return <CriticalPatientsManagement />;
      case 'duty_report':
        return <DutyReportManagement />;
      case 'daily_vitals':
        return <DailyVitalSignsManagement />;
      case 'blood_glucose':
        return <BloodGlucoseManagement />;
      case 'holter_ha':
        return <HolterManagement type="HA" />;
      case 'holter_ecg':
        return <HolterManagement type="ECG" />;
      case 'consultation':
        return <ConsultationManagement />;
      case 'discharge':
        return <DischargeManagement />;
      case 'delayed_test':
        return <DelayedTestResultManagement />;
      case 'productivity':
        return (
          <div className="space-y-6">
            <ProductivitySection standalone />
            <ProductivityDashboard embedded />
          </div>
        );
      case 'error_report':
        return <ErrorReportDashboard />;
      case 'settings':
        return <Settings />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <>
      <AppShell onLogout={onLogout}>{renderView()}</AppShell>
      <NewPatientsDrawer />
      <CommandPalette />
    </>
  );
}

function AuthenticatedApp() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setIsAuthenticated(!!user);
      setCheckingAuth(false);
    });
    return () => unsub();
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setIsAuthenticated(false);
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3.5 bg-[#FAF9FE] dark:bg-[#0A0B18] text-slate-500 dark:text-slate-400">
        <img
          src="/app-logo-512.png"
          alt="Logo Khoa Nội Tổng Hợp"
          className="w-24 h-24 rounded-2xl object-contain bg-white border border-emerald-100 dark:border-emerald-900/40 shadow-sm"
        />
        <span className="text-sm font-medium">Đang kết nối dữ liệu Khoa Nội...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  return <WorkspaceRouter onLogout={handleLogout} />;
}

export default function App() {
  return (
    <AppUpdateProvider>
      <ThemeProvider>
        <ToastProvider>
          <ConfirmDeleteProvider>
            <SettingsProvider>
              <WardDataProvider>
                <AuthenticatedApp />
              </WardDataProvider>
            </SettingsProvider>
          </ConfirmDeleteProvider>
        </ToastProvider>
      </ThemeProvider>
    </AppUpdateProvider>
  );
}
