import React, { useState } from 'react';
import { Menu, X, LayoutDashboard, BarChart2, AlertCircle, Settings, LogOut, Users } from 'lucide-react';
import NavDrawer from './NavDrawer';

interface LayoutProps {
  children: React.ReactNode;
  onLogout: () => void;
  currentView: string;
  setCurrentView: (view: string) => void;
  mainRef?: React.RefObject<HTMLElement>;
}

export default function Layout({ children, onLogout, currentView, setCurrentView, mainRef }: LayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'productivity', label: 'Dashboard Năng Suất', icon: BarChart2 },
    { id: 'errors', label: 'Báo cáo lỗi hồ sơ', icon: AlertCircle },
    { id: 'settings', label: 'Cài Đặt', icon: Settings },
  ];

  const handleNavClick = (id: string) => {
    setCurrentView(id);
    setIsMobileMenuOpen(false);
  };

  return (
    <div className="h-screen bg-gray-100 dark:bg-gray-900 flex overflow-hidden">
      {/* Sidebar */}
      <div
        className={`${
          isSidebarOpen ? 'w-64' : 'w-[70px]'
        } bg-white dark:bg-gray-800 shadow-lg transition-all duration-300 ease-in-out flex flex-col hidden md:flex`}
      >
        <div className={`h-16 flex items-center justify-center border-b border-gray-100 dark:border-gray-700 ${isSidebarOpen ? 'bg-primary-600' : ''} transition-colors`}>
          {isSidebarOpen ? (
            <div className="flex items-center justify-between w-full px-4">
              <button 
                onClick={() => handleNavClick('dashboard')}
                className="text-white font-bold text-lg truncate hover:opacity-80 transition-opacity"
              >
                Khoa Nội
              </button>
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <Menu className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 rounded-lg text-gray-400 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/30 transition-all"
            >
              <Menu className="h-6 w-6" />
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto pt-5 pb-4">
          <nav className="px-2 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`${
                    isActive
                      ? 'bg-primary-50 dark:bg-primary-900/50 text-primary-600 dark:text-primary-400'
                      : 'text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
                  } group flex items-center px-4 py-3 text-base font-medium rounded-md w-full transition-colors`}
                  title={!isSidebarOpen ? item.label : undefined}
                >
                  <Icon className="flex-shrink-0 h-6 w-6 text-primary-600 dark:text-primary-400" aria-hidden="true" />
                  {isSidebarOpen && <span className="ml-4">{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>
        <div className="border-t border-gray-200 dark:border-gray-700 p-4">
          <button onClick={onLogout} className="flex items-center w-full text-gray-600 dark:text-gray-300 hover:text-red-500 transition-colors">
            <LogOut className="h-6 w-6 flex-shrink-0" />
            {isSidebarOpen && <span className="ml-4">Đăng xuất</span>}
          </button>
        </div>
      </div>

      {/* Mobile Sidebar / NavDrawer */}
      <div className="md:hidden">
        <NavDrawer
          isOpen={isMobileMenuOpen}
          onClose={() => setIsMobileMenuOpen(false)}
          onLogout={onLogout}
          onNavigate={(key) => {
            const target = key === 'bug' ? 'errors' : key;
            handleNavClick(target);
          }}
        />
      </div>

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="bg-primary-600 border-b border-[#141f34] shadow-sm z-10 h-16 flex items-center px-4 md:px-8" style={{ borderStyle: 'none' }}>
          <button onClick={() => setIsMobileMenuOpen(true)} className="md:hidden p-2 text-white hover:text-white/80 transition-colors">
            <Menu className="h-6 w-6 text-[#ffffff]" />
          </button>
          <button 
            onClick={() => handleNavClick('dashboard')}
            className="ml-4 text-xl font-bold text-[#ffffff] md:hidden hover:text-white/80 transition-colors"
          >
            Khoa Nội
          </button>
        </header>
        <main ref={mainRef} className="flex-1 overflow-y-auto p-4 md:p-8 bg-primary-50 dark:bg-gray-900">
          {children}
        </main>
      </div>
    </div>
  );
}
