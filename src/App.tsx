import React, { useState, useEffect } from 'react';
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
import { auth } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';

function AppContent() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentView, setCurrentView] = useState('dashboard');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      console.log("Auth State Changed - User:", user ? user.uid : "null");
      setIsAuthenticated(!!user);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
    </div>;
  }

  if (!isAuthenticated) {
    return <Login onLogin={() => {}} />;
  }

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Error signing out:", error);
    }
  };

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
      onLogout={handleLogout} 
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
