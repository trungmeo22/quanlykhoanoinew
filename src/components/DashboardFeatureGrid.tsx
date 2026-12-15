import React, { useMemo } from 'react';
import {
  Users,
  AlertTriangle,
  ClipboardList,
  UserPlus,
  HeartPulse,
  Droplets,
  Gauge,
  Stethoscope,
  LogOut,
  Clock,
  Settings,
} from 'lucide-react';
import { useWardData } from '../context/WardDataContext';
import { ViewKey } from '../types';

const SCOPED_ICON_ANIMATIONS = `
@keyframes dfg-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-2.5px); }
}
@keyframes dfg-heartbeat {
  0%, 60%, 100% { transform: scale(1); }
  15% { transform: scale(1.13); }
  30% { transform: scale(0.98); }
  45% { transform: scale(1.07); }
}
@keyframes dfg-sway {
  0%, 70%, 100% { transform: rotate(0deg); }
  20% { transform: rotate(-6deg); }
  45% { transform: rotate(6deg); }
}
@keyframes dfg-pulse-soft {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.08); }
}
@keyframes dfg-drop {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(2.5px) scale(1.05); }
}
@keyframes dfg-gauge {
  0%, 100% { transform: rotate(-10deg); }
  35% { transform: rotate(12deg); }
  70% { transform: rotate(-5deg); }
}
@keyframes dfg-ecg-sweep {
  0% { stroke-dashoffset: 48; opacity: 0.55; }
  45%, 70% { stroke-dashoffset: 0; opacity: 1; }
  100% { stroke-dashoffset: -48; opacity: 0.55; }
}
@keyframes dfg-exit {
  0%, 100% { transform: translateX(0); }
  50% { transform: translateX(3px); }
}
@keyframes dfg-spin-slow {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.dfg-anim-float { animation: dfg-float 2.8s ease-in-out infinite; }
.dfg-anim-heartbeat { animation: dfg-heartbeat 2.2s ease-in-out infinite; }
.dfg-anim-sway { animation: dfg-sway 3.6s ease-in-out infinite; }
.dfg-anim-pulse { animation: dfg-pulse-soft 2.4s ease-in-out infinite; }
.dfg-anim-drop { animation: dfg-drop 2.5s ease-in-out infinite; }
.dfg-anim-gauge { animation: dfg-gauge 3.4s ease-in-out infinite; }
.dfg-anim-ecg { stroke-dasharray: 48; animation: dfg-ecg-sweep 2.3s ease-in-out infinite; }
.dfg-anim-exit { animation: dfg-exit 2.2s ease-in-out infinite; }
.dfg-anim-spin-clock { animation: dfg-spin-slow 10s linear infinite; }
.dfg-anim-spin-gear { animation: dfg-spin-slow 14s linear infinite; }
@media (prefers-reduced-motion: reduce) {
  .dfg-anim-float,
  .dfg-anim-heartbeat,
  .dfg-anim-sway,
  .dfg-anim-pulse,
  .dfg-anim-drop,
  .dfg-anim-gauge,
  .dfg-anim-ecg,
  .dfg-anim-exit,
  .dfg-anim-spin-clock,
  .dfg-anim-spin-gear {
    animation: none !important;
  }
}
`;

interface FeatureTileConfig {
  key: ViewKey;
  label: string;
  wellClass: string;
  iconColorClass: string;
  hoverBorderClass: string;
  count?: number;
  icon: React.ReactNode;
}

export default function DashboardFeatureGrid() {
  const {
    navigateTo,
    currentPresentCount,
    criticalPatients,
    newPatients24h,
    discharges,
    haRecords,
    ecgRecords,
    consultations,
    delayedTests,
  } = useWardData();

  const upcomingDischargeCount = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayKey = `${y}-${m}-${d}`;
    return discharges.filter((item) => (item.date || '') >= todayKey).length;
  }, [discharges]);

  const activeHaCount = useMemo(
    () => haRecords.filter((r) => r.status === 'Đang lắp' || r.status === 'Chưa lắp').length,
    [haRecords]
  );

  const activeEcgCount = useMemo(
    () => ecgRecords.filter((r) => r.status === 'Đang lắp' || r.status === 'Chưa lắp').length,
    [ecgRecords]
  );

  const pendingConsultCount = consultations.length;

  const pendingDelayedCount = useMemo(
    () => delayedTests.filter((t) => t.status === 'Chưa trả').length,
    [delayedTests]
  );

  const features: FeatureTileConfig[] = [
    {
      key: 'present_patients',
      label: 'Bệnh hiện diện',
      wellClass: 'bg-[#EBF4FF] dark:bg-sky-950/45',
      iconColorClass: 'text-sky-600 dark:text-sky-400',
      hoverBorderClass: 'hover:border-sky-300 dark:hover:border-sky-700',
      count: currentPresentCount,
      icon: (
        <div className="dfg-anim-float">
          <Users className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'critical_patients',
      label: 'Bệnh nhân nặng',
      wellClass: 'bg-[#FFF0F3] dark:bg-rose-950/45',
      iconColorClass: 'text-rose-600 dark:text-rose-400',
      hoverBorderClass: 'hover:border-rose-300 dark:hover:border-rose-700',
      count: criticalPatients.length,
      icon: (
        <div className="dfg-anim-heartbeat">
          <AlertTriangle className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'duty_report',
      label: 'Báo cáo trực',
      wellClass: 'bg-[#F2EEFF] dark:bg-violet-950/45',
      iconColorClass: 'text-violet-600 dark:text-violet-400',
      hoverBorderClass: 'hover:border-violet-300 dark:hover:border-violet-700',
      icon: (
        <div className="dfg-anim-sway">
          <ClipboardList className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'new_vitals',
      label: 'DHST mới',
      wellClass: 'bg-[#EEF2FF] dark:bg-indigo-950/45',
      iconColorClass: 'text-indigo-600 dark:text-indigo-400',
      hoverBorderClass: 'hover:border-indigo-300 dark:hover:border-indigo-700',
      count: newPatients24h.length,
      icon: (
        <div className="dfg-anim-pulse">
          <UserPlus className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'daily_vitals',
      label: 'Sinh hiệu ngày',
      wellClass: 'bg-[#ECFBF3] dark:bg-emerald-950/45',
      iconColorClass: 'text-emerald-600 dark:text-emerald-400',
      hoverBorderClass: 'hover:border-emerald-300 dark:hover:border-emerald-700',
      icon: (
        <div className="dfg-anim-heartbeat">
          <HeartPulse className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'blood_glucose',
      label: 'Đường huyết',
      wellClass: 'bg-[#FFF5E8] dark:bg-amber-950/40',
      iconColorClass: 'text-amber-600 dark:text-amber-400',
      hoverBorderClass: 'hover:border-amber-300 dark:hover:border-amber-700',
      icon: (
        <div className="dfg-anim-drop">
          <Droplets className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'holter_ha',
      label: 'Holter HA',
      wellClass: 'bg-[#F0F9FF] dark:bg-cyan-950/40',
      iconColorClass: 'text-cyan-600 dark:text-cyan-400',
      hoverBorderClass: 'hover:border-cyan-300 dark:hover:border-cyan-700',
      count: activeHaCount,
      icon: (
        <div className="dfg-anim-gauge">
          <Gauge className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'holter_ecg',
      label: 'Holter ECG',
      wellClass: 'bg-[#F5F3FF] dark:bg-purple-950/45',
      iconColorClass: 'text-purple-600 dark:text-purple-400',
      hoverBorderClass: 'hover:border-purple-300 dark:hover:border-purple-700',
      count: activeEcgCount,
      icon: (
        <svg
          viewBox="0 0 32 32"
          className="w-7 h-7 sm:w-8 sm:h-8 fill-none stroke-current"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="5" width="26" height="22" rx="5" className="opacity-25" />
          <path d="M5 16h5l2.5-6 3.5 12 3-8 2 2h6" className="dfg-anim-ecg" />
        </svg>
      ),
    },
    {
      key: 'consultation',
      label: 'Hội chẩn',
      wellClass: 'bg-[#F0FDFA] dark:bg-teal-950/45',
      iconColorClass: 'text-teal-600 dark:text-teal-400',
      hoverBorderClass: 'hover:border-teal-300 dark:hover:border-teal-700',
      count: pendingConsultCount,
      icon: (
        <div className="dfg-anim-sway">
          <Stethoscope className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'discharge',
      label: 'Ra viện',
      wellClass: 'bg-[#FFF7ED] dark:bg-orange-950/40',
      iconColorClass: 'text-orange-600 dark:text-orange-400',
      hoverBorderClass: 'hover:border-orange-300 dark:hover:border-orange-700',
      count: upcomingDischargeCount,
      icon: (
        <div className="dfg-anim-exit">
          <LogOut className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'delayed_test',
      label: 'XN trả chậm',
      wellClass: 'bg-[#FEF2F2] dark:bg-red-950/40',
      iconColorClass: 'text-red-600 dark:text-red-400',
      hoverBorderClass: 'hover:border-red-300 dark:hover:border-red-700',
      count: pendingDelayedCount,
      icon: (
        <div className="dfg-anim-spin-clock">
          <Clock className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
    {
      key: 'settings',
      label: 'Cài đặt',
      wellClass: 'bg-slate-100 dark:bg-slate-800/70',
      iconColorClass: 'text-slate-600 dark:text-slate-300',
      hoverBorderClass: 'hover:border-slate-300 dark:hover:border-slate-600',
      icon: (
        <div className="dfg-anim-spin-gear">
          <Settings className="w-7 h-7 sm:w-8 sm:h-8" strokeWidth={1.9} />
        </div>
      ),
    },
  ];

  return (
    <section className="space-y-2.5 shrink-0" aria-label="Tính năng nhanh">
      <style>{SCOPED_ICON_ANIMATIONS}</style>
      <div className="flex items-center justify-between px-0.5">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Tính năng
        </h2>
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
        {features.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => navigateTo(item.key)}
            className={`group relative aspect-square rounded-2xl bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] ${item.hoverBorderClass} p-2.5 sm:p-3 flex flex-col items-center justify-center gap-2 text-center shadow-2xs hover:shadow-sm hover:-translate-y-0.5 active:scale-95 transition-all duration-150 focus-visible:outline-2 focus-visible:outline-violet-600 focus-visible:outline-offset-2`}
          >
            {typeof item.count === 'number' && item.count > 0 && (
              <span className="absolute top-2 right-2.5 font-mono text-[11px] font-bold tabular-nums text-slate-500 dark:text-slate-400">
                {item.count}
              </span>
            )}

            <div
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl ${item.wellClass} ${item.iconColorClass} flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105`}
            >
              {item.icon}
            </div>

            <span className="text-xs sm:text-[13px] font-semibold leading-tight text-slate-800 dark:text-slate-100 line-clamp-2">
              {item.label}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
