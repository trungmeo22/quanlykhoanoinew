import React, { useMemo, useState } from 'react';
import { format, isAfter, parseISO } from 'date-fns';
import {
  X,
  Search,
  Plus,
  ArrowRight,
  AlertTriangle,
  HeartPulse,
  Droplets,
  Gauge,
  Activity,
  Stethoscope,
  LogOut,
  FileClock,
  ClipboardList,
} from 'lucide-react';
import { useWardData } from '../context/WardDataContext';
import { NewVitalSignRecord, ViewKey } from '../types';
import { evaluateVitalIssues } from '../utils/clinicalAlerts';
import {
  getClinicalDayStartForDaysBack,
  getClinicalDayWindow,
  isInClinicalDay,
} from '../utils/shiftWindow';
import { recordToPrefill } from './QuickPatientPicker';

type DateRangeFilter = 'today' | '3d' | '7d' | 'all';

const HANDOFF_TARGETS: {
  view: ViewKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { view: 'critical_patients', label: 'Bệnh nhân nặng', icon: AlertTriangle },
  { view: 'daily_vitals', label: 'Sinh hiệu ngày', icon: HeartPulse },
  { view: 'blood_glucose', label: 'Đường huyết', icon: Droplets },
  { view: 'holter_ha', label: 'Holter HA', icon: Gauge },
  { view: 'holter_ecg', label: 'Holter ECG', icon: Activity },
  { view: 'consultation', label: 'Hội chẩn', icon: Stethoscope },
  { view: 'discharge', label: 'Ra viện', icon: LogOut },
  { view: 'delayed_test', label: 'XN trả chậm', icon: FileClock },
  { view: 'duty_report', label: 'Báo cáo trực', icon: ClipboardList },
];

export default function NewPatientsDrawer() {
  const {
    isNewPatientsOpen,
    setIsNewPatientsOpen,
    newVitals,
    handoffToModule,
    navigateTo,
  } = useWardData();

  const [range, setRange] = useState<DateRangeFilter>('today');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const dayWindow = getClinicalDayWindow();

  const filteredPatients = useMemo(() => {
    const now = new Date();
    const q = search.trim().toLowerCase();

    return newVitals.filter((r) => {
      if (q) {
        const hit =
          r.patientName?.toLowerCase().includes(q) ||
          r.room?.toLowerCase().includes(q) ||
          r.birthYear?.includes(q) ||
          r.note?.toLowerCase().includes(q);
        if (!hit) return false;
      }

      if (range === 'all') return true;
      if (!r.datetime) return false;
      if (range === 'today') return isInClinicalDay(r.datetime, now);
      const dt = parseISO(r.datetime);
      if (isNaN(dt.getTime())) return false;
      const cutoff =
        range === '3d'
          ? getClinicalDayStartForDaysBack(3, now)
          : getClinicalDayStartForDaysBack(7, now);
      return isAfter(dt, cutoff) || dt.getTime() === cutoff.getTime();
    });
  }, [newVitals, range, search]);

  if (!isNewPatientsOpen) return null;

  const formatDT = (dt?: string) => {
    if (!dt) return '—';
    const d = parseISO(dt);
    return isNaN(d.getTime()) ? dt : format(d, 'HH:mm · dd/MM/yyyy');
  };

  const handleOpenAddNew = () => {
    setIsNewPatientsOpen(false);
    navigateTo('new_vitals');
  };

  const handleSendTo = (view: ViewKey, r: NewVitalSignRecord) => {
    handoffToModule(view, recordToPrefill(r));
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end items-end lg:items-stretch">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] transition-opacity"
        onClick={() => setIsNewPatientsOpen(false)}
      />

      <div className="relative z-10 w-full lg:max-w-xl h-[88vh] lg:h-full bg-white dark:bg-slate-900 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 rounded-t-3xl lg:rounded-none flex flex-col overflow-hidden">
        {/* Mobile drag affordance */}
        <div className="lg:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
            Danh sách bệnh nhân mới
          </h2>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenAddNew}
              className="h-9 px-3 rounded-lg bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nhập DHST mới</span>
            </button>
            <button
              type="button"
              onClick={() => setIsNewPatientsOpen(false)}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Đóng"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search & Date Filter */}
        <div className="px-5 py-3 border-b border-slate-100 dark:border-slate-800/80 space-y-3 shrink-0 bg-[#FAF8FF] dark:bg-slate-950/40">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên, năm sinh, phòng..."
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#EFEAFA] dark:bg-slate-800">
              {(
                [
                  { id: 'today', label: 'Trong ngày' },
                  { id: '3d', label: '3 ngày' },
                  { id: '7d', label: '7 ngày' },
                  { id: 'all', label: 'Tất cả' },
                ] as { id: DateRangeFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRange(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    range === tab.id
                      ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
              {range === 'today' ? `${dayWindow.label} · ` : ''}
              {filteredPatients.length} BN
            </span>
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pb-safe">
          {filteredPatients.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Chưa có bệnh nhân mới
              </p>
              <button
                type="button"
                onClick={handleOpenAddNew}
                className="mt-3 h-9 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Nhập DHST mới</span>
              </button>
            </div>
          ) : (
            filteredPatients.map((r) => {
              const issue = evaluateVitalIssues({
                bloodPressure: r.bloodPressure,
                pulse: r.pulse,
                temperature: r.temperature,
                spo2: r.spO2,
              });
              const isExpanded = expandedId === r.id;

              return (
                <div key={r.id} className="px-5 py-4 hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {r.patientName}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {r.birthYear ? `${r.birthYear} · ` : r.age ? `${r.age}t · ` : ''}Phòng {r.room || '—'}
                        </span>
                      </div>

                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                        Tiếp nhận {formatDT(r.datetime)}
                        {r.diagnosis ? ` · ${r.diagnosis}` : ''}
                      </div>

                      {/* Vitals row */}
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {r.bloodPressure && <span>HA {r.bloodPressure}</span>}
                        {r.pulse !== '' && r.pulse !== undefined && <span>M {r.pulse}</span>}
                        {r.temperature !== '' && r.temperature !== undefined && (
                          <span>T° {r.temperature}°C</span>
                        )}
                        {r.spO2 !== '' && r.spO2 !== undefined && <span>SpO2 {r.spO2}%</span>}
                      </div>

                      {issue && (
                        <div
                          className={`mt-1.5 text-xs font-medium ${
                            issue.severity === 'critical'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          Lưu ý lúc vào: {issue.reasons.join(' · ')}
                        </div>
                      )}

                      {r.note && (
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {r.note}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : r.id)}
                      className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                        isExpanded
                          ? 'bg-violet-600 border-violet-600 text-white dark:bg-violet-500 dark:border-violet-500'
                          : 'border-[#E5E0F5] dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-400'
                      }`}
                    >
                      <span>Điền sang mục</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                        {HANDOFF_TARGETS.map((target) => {
                          const Icon = target.icon;
                          return (
                            <button
                              key={target.view}
                              type="button"
                              onClick={() => handleSendTo(target.view, r)}
                              className="min-h-[40px] px-2.5 py-2 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-violet-500 dark:hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-300 text-slate-700 dark:text-slate-200 text-xs font-medium flex items-center gap-2 transition-colors text-left"
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0 opacity-75" />
                              <span className="truncate">{target.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
