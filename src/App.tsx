import React, { useState } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { SettingsProvider } from './context/SettingsContext';
import { HolterProvider } from './context/HolterContext';
import { ProductivityProvider } from './context/ProductivityContext';
import { ErrorProvider } from './context/ErrorContext';
import Login from './components/Login';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import ProductivityDashboard from './components/ProductivityDashboard';
import ErrorReportDashboard from './components/ErrorReportDashboard';
import Settings from './components/Settings';
import ConsultationManagement from './components/ConsultationManagement';
import HolterHAManagement from './components/HolterHAManagement';
import HolterECGManagement from './components/HolterECGManagement';
import BloodGlucoseManagement from './components/BloodGlucoseManagement';
import VitalSignsManagement from './components/VitalSignsManagement';
import NewVitalSignsManagement from './components/NewVitalSignsManagement';
import DischargeManagement from './components/DischargeManagement';
import DelayedTestResultManagement from './components/DelayedTestResultManagement';
import DutyReportManagement from './components/DutyReportManagement';

function AppContent() {
  const [isAuthenticated, setIsAuthenticated] = useState(() => localStorage.getItem('isAuthenticated') === 'true');
  const [currentView, setCurrentView] = useState('dashboard');

  if (!isAuthenticated) {
    return <Login onLogin={() => {
      setIsAuthenticated(true);
      localStorage.setItem('isAuthenticated', 'true');
    }} />;
  }

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard setCurrentView={setCurrentView} />;
      case 'productivity':
        return <ProductivityDashboard />;
      case 'errors':
        return <ErrorReportDashboard />;
      case 'settings':
        return <Settings />;
      case 'hoichan':
        return <ConsultationManagement onBack={() => setCurrentView('dashboard')} />;
      case 'holter-ha':
        return <HolterHAManagement onBack={() => setCurrentView('dashboard')} />;
      case 'holter-ecg':
        return <HolterECGManagement onBack={() => setCurrentView('dashboard')} />;
      case 'duonghuyet':
        return <BloodGlucoseManagement onBack={() => setCurrentView('dashboard')} />;
      case 'dhst-ngay':
        return <VitalSignsManagement onBack={() => setCurrentView('dashboard')} />;
      case 'dhst-moi':
        return <NewVitalSignsManagement onBack={() => setCurrentView('dashboard')} />;
      case 'ravien':
        return <DischargeManagement onBack={() => setCurrentView('dashboard')} />;
      case 'cls':
        return <DelayedTestResultManagement onBack={() => setCurrentView('dashboard')} />;
      case 'baocaotruc':
        return <DutyReportManagement onBack={() => setCurrentView('dashboard')} />;
      default:
        return <Dashboard setCurrentView={setCurrentView} />;
    }
  };

  return (
    <Layout 
      onLogout={() => {
        setIsAuthenticated(false);
        localStorage.removeItem('isAuthenticated');
      }} 
      currentView={currentView}
      setCurrentView={setCurrentView}
    >
      {renderView()}
    </Layout>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <SettingsProvider>
        <HolterProvider>
          <ProductivityProvider>
            <ErrorProvider>
              <AppContent />
            </ErrorProvider>
          </ProductivityProvider>
        </HolterProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
}
