import React, { useState, useEffect } from 'react';
import { ThemeProvider } from './context/ThemeContext';
import { SettingsProvider } from './context/SettingsContext';
import { HolterProvider } from './context/HolterContext';
import { ProductivityProvider } from './context/ProductivityContext';
import { ErrorProvider } from './context/ErrorContext';
import { NavigationProvider, useNavigation } from './context/NavigationContext';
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
import DailyVitalSignsManagement from './components/DailyVitalSignsManagement';
import NewVitalSignsManagement from './components/NewVitalSignsManagement';
import DischargeManagement from './components/DischargeManagement';
import DelayedTestResultManagement from './components/DelayedTestResultManagement';
import DutyReportManagement from './components/DutyReportManagement';
import CriticalPatientsManagement from './components/CriticalPatientsManagement';
import { auth } from './firebase';
import { onAuthStateChanged, signOut } from 'firebase/auth';

function AppContent() {
  const { currentView, setCurrentView, goBack } = useNavigation();
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const dashboardScrollPos = React.useRef(0);
  const mainRef = React.useRef<HTMLElement>(null);

  // Track scroll position continuously
  useEffect(() => {
    const mainElement = mainRef.current;
    if (!mainElement) return;

    const handleScroll = () => {
      if (currentView === 'dashboard') {
        dashboardScrollPos.current = mainElement.scrollTop;
      }
    };

    mainElement.addEventListener('scroll', handleScroll, { passive: true });
    return () => mainElement.removeEventListener('scroll', handleScroll);
  }, [currentView]);

  // Apply scroll position when view changes
  React.useLayoutEffect(() => {
    const mainElement = mainRef.current;
    if (!mainElement) return;

    if (currentView === 'dashboard') {
      // Restore dashboard scroll
      mainElement.scrollTop = dashboardScrollPos.current;

      // Use a MutationObserver to re-apply scroll position if content loads asynchronously
      // and expands the scrollHeight after the initial render.
      const observer = new MutationObserver(() => {
        // If the scrollHeight is now large enough to accommodate the saved position,
        // re-apply it and disconnect the observer to avoid fighting user scrolls.
        if (mainElement.scrollHeight >= dashboardScrollPos.current + mainElement.clientHeight) {
          mainElement.scrollTop = dashboardScrollPos.current;
          observer.disconnect();
        } else {
          // If it's not large enough yet, just set it to the max possible for now
          mainElement.scrollTop = dashboardScrollPos.current;
        }
      });

      observer.observe(mainElement, {
        childList: true,
        subtree: true,
        characterData: true
      });

      // Disconnect the observer after a reasonable time (e.g., 500ms)
      // assuming all initial data fetching completes within this window.
      const timeoutId = setTimeout(() => {
        observer.disconnect();
      }, 500);

      return () => {
        observer.disconnect();
        clearTimeout(timeoutId);
      };
    } else {
      // Scroll to top for functional pages
      mainElement.scrollTop = 0;
    }
  }, [currentView]);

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
        return <ConsultationManagement onBack={goBack} />;
      case 'holter-ha':
        return <HolterHAManagement onBack={goBack} />;
      case 'holter-ecg':
        return <HolterECGManagement onBack={goBack} />;
      case 'duonghuyet':
        return <BloodGlucoseManagement onBack={goBack} />;
      case 'dhst-ngay':
        return <DailyVitalSignsManagement onBack={goBack} />;
      case 'dhst-moi':
        return <NewVitalSignsManagement onBack={goBack} />;
      case 'ravien':
        return <DischargeManagement onBack={goBack} />;
      case 'cls':
        return <DelayedTestResultManagement onBack={goBack} />;
      case 'baocaotruc':
        return <DutyReportManagement onBack={goBack} />;
      case 'benhnang':
        return <CriticalPatientsManagement onBack={goBack} />;
      default:
        return <Dashboard setCurrentView={setCurrentView} />;
    }
  };

  return (
    <Layout 
      mainRef={mainRef}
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
              <NavigationProvider initialView="dashboard">
                <AppContent />
              </NavigationProvider>
            </ErrorProvider>
          </ProductivityProvider>
        </HolterProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
}
