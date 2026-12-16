import React, { useState } from 'react';
import {
  LayoutDashboard,
  UserPlus,
  AlertTriangle,
  ClipboardList,
  HeartPulse,
  Droplets,
  Gauge,
  Activity,
  Stethoscope,
  Settings as SettingsIcon,
  Sun,
  Moon,
  LayoutGrid,
  X,
  Power,
  PanelLeftOpen,
  PanelLeftClose,
  Users,
  RefreshCw,
  BarChart2,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useWardData } from '../context/WardDataContext';
import { useAppUpdate } from '../context/AppUpdateContext';
import { PWAInstallButton } from './PWAInstallButton';
import { ViewKey } from '../types';

interface NavGroup {
  title: string;
  items: {
    key: ViewKey;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Điều hành',
    items: [
      { key: 'dashboard', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
      { key: 'present_patients', label: 'Bệnh hiện diện', shortLabel: 'Hiện diện', icon: Users },
      { key: 'critical_patients', label: 'Bệnh nhân nặng', shortLabel: 'BN nặng', icon: AlertTriangle },
      { key: 'duty_report', label: 'Báo cáo trực', shortLabel: 'Báo cáo trực', icon: ClipboardList },
      { key: 'productivity', label: 'Năng suất khoa', shortLabel: 'Năng suất', icon: BarChart2 },
    ],
  },
  {
    title: 'Tiếp nhận & Theo dõi',
    items: [
      { key: 'new_vitals', label: 'DHST mới & BN mới', shortLabel: 'DHST mới', icon: UserPlus },
      { key: 'daily_vitals', label: 'Sinh hiệu hằng ngày', shortLabel: 'Sinh hiệu', icon: HeartPulse },
      { key: 'blood_glucose', label: 'Đường huyết & Insulin', shortLabel: 'Đường huyết', icon: Droplets },
    ],
  },
  {
    title: 'Cận lâm sàng & Hồ sơ',
    items: [
      { key: 'holter_ha', label: 'Holter Huyết áp', shortLabel: 'Holter HA', icon: Gauge },
      { key: 'holter_ecg', label: 'Holter ECG', shortLabel: 'Holter ECG', icon: Activity },
      { key: 'consultation', label: 'Hội chẩn', shortLabel: 'Hội chẩn', icon: Stethoscope },
    ],
  },
  {
    title: 'Quản trị',
    items: [
      { key: 'settings', label: 'Cài đặt', shortLabel: 'Cài đặt', icon: SettingsIcon },
    ],
  },
];

interface AppShellProps {
  onLogout: () => void;
  children: React.ReactNode;
}

export default function AppShell({ onLogout, children }: AppShellProps) {
  const { theme, toggleTheme } = useTheme();
  const {
    currentView,
    navigateTo,
    currentPresentCount,
    criticalPatients,
    newPatients24h,
  } = useWardData();
  const { updateAvailable, applyUpdate } = useAppUpdate();
  const [sidebarExpanded, setSidebarExpanded] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectNav = (key: ViewKey) => {
    navigateTo(key);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#FAF9FE] dark:bg-[#0A0B18] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar — Pastel Lavender-Rose Gradient Rail */}
      <aside
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 bg-gradient-to-b from-white via-[#F6F2FF] to-[#FCF2F8] dark:from-[#0F1123] dark:via-[#14132B] dark:to-[#1B1227] border-r border-[#EAE6F6] dark:border-[#242640] z-30 transition-all duration-200 ${
          sidebarExpanded ? 'lg:w-56' : 'lg:w-16'
        }`}
      >
        <div
          className={`h-12 flex items-center border-b border-[#EAE6F6]/90 dark:border-[#242640] shrink-0 ${
            sidebarExpanded ? 'px-3.5 justify-between' : 'justify-center'
          }`}
        >
          {sidebarExpanded ? (
            <>
              <button
                type="button"
                onClick={() => navigateTo('dashboard')}
                className="flex items-center gap-2 min-w-0 text-left"
              >
                <img
                  src="/app-logo-192.png"
                  alt="Logo Khoa Nội Tổng Hợp"
                  className="w-8 h-8 rounded-lg object-contain bg-white border border-emerald-200/80 dark:border-emerald-900/60 shadow-xs shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate leading-tight">
                    Khoa Nội
                  </div>
                  <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 truncate leading-tight">
                    Tổng Hợp
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setSidebarExpanded(false)}
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800/70 inline-flex items-center justify-center shrink-0"
                title="Thu gọn menu"
                aria-label="Thu gọn menu"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarExpanded(true)}
              className="relative group w-9 h-9 rounded-lg bg-white border border-emerald-200/80 dark:border-emerald-900/60 flex items-center justify-center overflow-hidden shadow-xs hover:border-emerald-500 transition-colors"
              title="Mở rộng menu"
              aria-label="Mở rộng menu"
            >
              <img
                src="/app-logo-192.png"
                alt="Logo Khoa Nội Tổng Hợp"
                className="w-full h-full object-contain group-hover:opacity-20 transition-opacity"
              />
              <PanelLeftOpen className="w-4 h-4 text-emerald-700 absolute opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto overflow-x-visible px-2 py-2.5 space-y-2.5">
          {NAV_GROUPS.map((group, gIdx) => (
            <div
              key={group.title}
              className={
                gIdx > 0 && !sidebarExpanded
                  ? 'pt-2 border-t border-[#EAE6F6] dark:border-[#242640]'
                  : ''
              }
            >
              {sidebarExpanded && (
                <div className="px-2.5 mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = currentView === item.key;
                  const count =
                    item.key === 'critical_patients'
                      ? criticalPatients.length
                      : item.key === 'new_vitals'
                        ? newPatients24h.length
                        : item.key === 'present_patients'
                          ? currentPresentCount
                          : null;

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleSelectNav(item.key)}
                      title={!sidebarExpanded ? item.label : undefined}
                      className={`relative group w-full flex items-center rounded-xl text-sm font-medium transition-all ${
                        sidebarExpanded
                          ? 'justify-between gap-2.5 px-2.5 py-2'
                          : 'justify-center h-9'
                      } ${
                        active
                          ? 'bg-white dark:bg-[#1D203B] text-violet-700 dark:text-violet-300 font-semibold shadow-xs border border-[#E5DFFA] dark:border-violet-800/50'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-white/65 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-slate-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-[18px] h-[18px] shrink-0 ${
                            active
                              ? 'text-violet-600 dark:text-violet-400'
                              : item.key === 'critical_patients' && criticalPatients.length > 0
                                ? 'text-rose-500 dark:text-rose-400'
                                : 'text-slate-400 dark:text-slate-500'
                          }`}
                        />
                        {sidebarExpanded && <span className="truncate text-xs">{item.label}</span>}
                      </span>

                      {sidebarExpanded && count !== null && count > 0 && (
                        <span
                          className={`font-mono text-xs tabular-nums ${
                            item.key === 'critical_patients'
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : active
                                ? 'text-violet-600 dark:text-violet-300 font-semibold'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      )}

                      {!sidebarExpanded && count !== null && count > 0 && (
                        <span
                          className={`absolute top-1 right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-mono font-bold text-white flex items-center justify-center leading-none ${
                            item.key === 'critical_patients' ? 'bg-rose-500' : 'bg-violet-600'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {sidebarExpanded && (
          <div className="px-2 pb-1.5 flex justify-center shrink-0">
            <PWAInstallButton compact />
          </div>
        )}

        <div
          className={`p-2 border-t border-[#EAE6F6]/90 dark:border-[#242640] flex shrink-0 ${
            sidebarExpanded ? 'items-center justify-between gap-1.5' : 'flex-col items-center gap-1.5'
          }`}
        >
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Giao diện Sáng' : 'Trực đêm (Tối)'}
            className={`h-8 rounded-lg border border-[#E5E0F5] dark:border-[#272A46] bg-white/80 dark:bg-[#171A31] text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors ${
              sidebarExpanded ? 'flex-1 px-2.5' : 'w-9'
            }`}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {sidebarExpanded && <span>{theme === 'dark' ? 'Sáng' : 'Tối'}</span>}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="h-8 w-9 rounded-lg border border-[#E5E0F5] dark:border-[#272A46] bg-white/70 dark:bg-[#171A31] text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900 inline-flex items-center justify-center transition-colors shrink-0"
            title="Đăng xuất"
            aria-label="Đăng xuất"
          >
            <Power className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-200 ${
          sidebarExpanded ? 'lg:pl-56' : 'lg:pl-16'
        }`}
      >
        {/* Mobile Slim Top Bar */}
        <header className="lg:hidden sticky top-0 z-20 h-12 bg-gradient-to-r from-white/95 via-[#F7F4FF]/95 to-[#FDF3FA]/95 dark:from-[#0F1123]/95 dark:via-[#14132B]/95 dark:to-[#191227]/95 backdrop-blur-md border-b border-[#EAE6F6] dark:border-[#242640] px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigateTo('dashboard')}
              className="flex items-center gap-2 min-w-0 text-left"
              aria-label="Tổng quan"
            >
              <img
                src="/app-logo-192.png"
                alt="Logo Khoa Nội Tổng Hợp"
                className="w-8 h-8 rounded-lg object-contain bg-white border border-emerald-200/80 dark:border-emerald-900/60 shadow-xs shrink-0"
              />
              <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                Khoa Nội Tổng Hợp
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={toggleTheme}
              className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-[#E5E0F5] dark:border-[#2B2E4C] bg-white/80 dark:bg-[#181B33] text-slate-600 dark:text-slate-300"
              aria-label="Chuyển sáng tối"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {updateAvailable && (
          <div className="bg-emerald-600 dark:bg-emerald-700 text-white px-4 py-2 flex items-center justify-between gap-3 text-xs sm:text-sm">
            <span className="font-medium truncate">
              Đã có phiên bản mới của ứng dụng Khoa Nội.
            </span>
            <button
              type="button"
              onClick={applyUpdate}
              className="px-3 py-1 rounded-lg bg-white text-emerald-700 hover:bg-emerald-50 font-semibold text-xs inline-flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Cập nhật ngay</span>
            </button>
          </div>
        )}

        {/* Scrollable Workspace */}
        <main className="flex-1 w-full max-w-[1600px] mx-auto px-3.5 sm:px-5 lg:px-6 py-3.5 pb-20 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-gradient-to-r from-white/95 via-[#F8F5FF]/95 to-[#FDF4FA]/95 dark:from-[#0F1123]/95 dark:via-[#14132B]/95 dark:to-[#191227]/95 backdrop-blur-md border-t border-[#EAE6F6] dark:border-[#242640] pb-safe">
        <div className="grid grid-cols-4 h-14">
          {[
            { key: 'dashboard' as const, label: 'Tổng quan', icon: LayoutDashboard },
            { key: 'new_vitals' as const, label: 'DHST mới', icon: UserPlus },
            { key: 'duty_report' as const, label: 'Báo cáo trực', icon: ClipboardList },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = currentView === tab.key && !mobileMenuOpen;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSelectNav(tab.key)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'text-violet-600 dark:text-violet-400 font-semibold'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] leading-tight whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              mobileMenuOpen
                ? 'text-violet-600 dark:text-violet-400 font-semibold'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <LayoutGrid className="w-5 h-5" />
            <span className="text-[10px] leading-tight whitespace-nowrap">Tính năng</span>
          </button>
        </div>
      </nav>

      {/* Mobile Features Sheet (compact 1-screen layout) */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-full max-h-[90dvh] bg-gradient-to-b from-white via-[#FAF8FF] to-[#FDF5FA] dark:from-[#121428] dark:via-[#15152E] dark:to-[#1C1429] rounded-t-3xl border-t border-[#EAE6F6] dark:border-[#262845] flex flex-col overflow-hidden pb-safe">
            <div className="pt-2 pb-0.5 flex justify-center shrink-0">
              <div className="w-10 h-1 rounded-full bg-violet-200 dark:bg-violet-800/60" />
            </div>
            <div className="px-4 py-2 border-b border-[#EAE6F6] dark:border-[#262845] flex items-center justify-between shrink-0">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Tính năng
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-slate-500 rounded-lg hover:bg-violet-50 dark:hover:bg-slate-800"
                aria-label="Đóng menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-2.5 space-y-2.5">
              {NAV_GROUPS.map((group) => (
                <div key={group.title}>
                  <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1">
                    {group.title}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = currentView === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleSelectNav(item.key)}
                          className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                            active
                              ? 'border-violet-400 bg-[#F2EEFF] dark:bg-violet-950/50 text-violet-700 dark:text-violet-300 font-semibold'
                              : 'border-[#EAE6F6] dark:border-[#262845] bg-white/80 dark:bg-[#171A31]/70 text-slate-700 dark:text-slate-200 hover:border-violet-300 dark:hover:border-violet-700'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-violet-600 dark:text-violet-400' : 'text-slate-400 dark:text-slate-500'
                            }`}
                          />
                          <span className="text-xs font-medium leading-tight truncate">
                            {item.shortLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="pt-1.5 border-t border-[#EAE6F6] dark:border-[#262845]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogout();
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-rose-200 dark:border-rose-900/70 bg-[#FFF4F6] dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center gap-2 hover:bg-rose-100/70 dark:hover:bg-rose-950/50 transition-colors"
                >
                  <Power className="w-4 h-4" />
                  <span>Đăng xuất</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
