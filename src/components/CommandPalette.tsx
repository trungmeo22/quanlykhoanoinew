import React, { useMemo, useState } from 'react';
import { Search, X, ArrowRight, User, LayoutGrid } from 'lucide-react';
import { useWardData } from '../context/WardDataContext';
import { ViewKey } from '../types';
import { recordToPrefill } from './QuickPatientPicker';

const VIEW_DIRECTORY: { view: ViewKey; label: string; group: string; keywords: string }[] = [
  { view: 'dashboard', label: 'Tổng quan', group: 'Điều hành', keywords: 'dashboard trang chu tong quan' },
  { view: 'present_patients', label: 'Bệnh hiện diện trong khoa', group: 'Điều hành', keywords: 'benh hien dien noi tru danh sach benh nhan phong' },
  { view: 'new_vitals', label: 'DHST mới & Tiếp nhận BN mới', group: 'Tiếp nhận', keywords: 'dhst sinh hieu moi benh nhan moi vao vien' },
  { view: 'critical_patients', label: 'Bệnh nhân nặng', group: 'Điều hành', keywords: 'benh nang nang cap cuu' },
  { view: 'duty_report', label: 'Báo cáo trực', group: 'Điều hành', keywords: 'bao cao truc giao ban ca truc' },
  { view: 'productivity', label: 'Năng suất khoa', group: 'Điều hành', keywords: 'nang suat thong ke cong suat giuong ngay giuong thu thuat' },
  { view: 'daily_vitals', label: 'Sinh hiệu hằng ngày', group: 'Theo dõi lâm sàng', keywords: 'dhst ngay mach nhiet do huyet ap spo2' },
  { view: 'blood_glucose', label: 'Đường huyết & Insulin', group: 'Theo dõi lâm sàng', keywords: 'duong huyet glucose insulin dai thao duong' },
  { view: 'holter_ha', label: 'Holter Huyết áp (HA)', group: 'Cận lâm sàng', keywords: 'holter ha huyet ap' },
  { view: 'holter_ecg', label: 'Holter Điện tâm đồ (ECG)', group: 'Cận lâm sàng', keywords: 'holter ecg dien tim' },
  { view: 'consultation', label: 'Hội chẩn', group: 'Cận lâm sàng', keywords: 'hoi chan chuyen khoa' },
  { view: 'discharge', label: 'Danh sách đăng kí ra viện', group: 'Hồ sơ', keywords: 'ra vien xuat vien dang ki ra vien' },
  { view: 'delayed_test', label: 'Xét nghiệm trả chậm', group: 'Cận lâm sàng', keywords: 'xet nghiem tra cham cho ket qua' },
  { view: 'error_report', label: 'Báo cáo sự cố', group: 'Quản trị', keywords: 'su co bao cao loi chat luong' },
  { view: 'settings', label: 'Cài đặt', group: 'Quản trị', keywords: 'cai dat khoa phong may holter' },
];

export default function CommandPalette() {
  const {
    isSearchOpen,
    setIsSearchOpen,
    navigateTo,
    handoffToModule,
    newVitals,
    presentPatients,
    criticalPatients,
    bgPatients,
    holterRecords,
    consultations,
  } = useWardData();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matchedViews = VIEW_DIRECTORY.filter(
      (v) => !q || v.label.toLowerCase().includes(q) || v.keywords.includes(q)
    ).slice(0, q ? 6 : 8);

    if (!q) {
      return { views: matchedViews, patients: [] as any[] };
    }

    const patientHits: {
      id: string;
      name: string;
      meta: string;
      source: string;
      action: () => void;
    }[] = [];

    presentPatients.forEach((p) => {
      if (
        p.patientName?.toLowerCase().includes(q) ||
        p.room?.toLowerCase().includes(q) ||
        p.diagnosis?.toLowerCase().includes(q)
      ) {
        patientHits.push({
          id: `pres-${p.id}`,
          name: p.patientName,
          meta: `Phòng ${p.room || '—'} · ${p.diagnosis || (p.status === 'discharged' ? 'Đã báo ra viện' : 'Đang điều trị')}`,
          source: 'Hiện diện',
          action: () => {
            navigateTo('present_patients');
            setIsSearchOpen(false);
          },
        });
      }
    });

    criticalPatients.forEach((p) => {
      if (
        p.patientName?.toLowerCase().includes(q) ||
        p.room?.toLowerCase().includes(q) ||
        p.diagnosis?.toLowerCase().includes(q)
      ) {
        patientHits.push({
          id: `crit-${p.id}`,
          name: p.patientName,
          meta: `Phòng ${p.room || '—'} · ${p.diagnosis || 'Bệnh nhân nặng'}`,
          source: 'Bệnh nhân nặng',
          action: () => {
            navigateTo('critical_patients');
            setIsSearchOpen(false);
          },
        });
      }
    });

    newVitals.forEach((p) => {
      if (
        p.patientName?.toLowerCase().includes(q) ||
        p.room?.toLowerCase().includes(q) ||
        p.diagnosis?.toLowerCase().includes(q)
      ) {
        patientHits.push({
          id: `new-${p.id}`,
          name: p.patientName,
          meta: `Phòng ${p.room || '—'}${p.bloodPressure ? ` · HA ${p.bloodPressure}` : ''}`,
          source: 'BN mới (DHST)',
          action: () => {
            handoffToModule('new_vitals', recordToPrefill(p));
            setIsSearchOpen(false);
          },
        });
      }
    });

    bgPatients.forEach((p) => {
      if (p.name?.toLowerCase().includes(q) || p.room?.toLowerCase().includes(q)) {
        patientHits.push({
          id: `bg-${p.id}`,
          name: p.name,
          meta: `Phòng ${p.room || '—'} · BS ${p.doctor || '—'}`,
          source: 'Đường huyết',
          action: () => {
            navigateTo('blood_glucose');
            setIsSearchOpen(false);
          },
        });
      }
    });

    holterRecords.forEach((h) => {
      if (h.patientName?.toLowerCase().includes(q) || h.roomOrDept?.toLowerCase().includes(q)) {
        patientHits.push({
          id: `holter-${h.id}`,
          name: h.patientName,
          meta: `${h.roomOrDept || '—'} · ${h.status}`,
          source: `Holter ${h.type}`,
          action: () => {
            navigateTo(h.type === 'HA' ? 'holter_ha' : 'holter_ecg');
            setIsSearchOpen(false);
          },
        });
      }
    });

    consultations.forEach((c) => {
      if (
        c.patientName?.toLowerCase().includes(q) ||
        c.diagnosis?.toLowerCase().includes(q) ||
        c.department?.toLowerCase().includes(q)
      ) {
        patientHits.push({
          id: `cons-${c.id}`,
          name: c.patientName,
          meta: `${c.department || '—'} · ${c.diagnosis || ''}`,
          source: 'Hội chẩn',
          action: () => {
            navigateTo('consultation');
            setIsSearchOpen(false);
          },
        });
      }
    });

    return { views: matchedViews, patients: patientHits.slice(0, 12) };
  }, [query, presentPatients, criticalPatients, newVitals, bgPatients, holterRecords, consultations, navigateTo, handoffToModule, setIsSearchOpen]);

  if (!isSearchOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4">
      <div
        className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
        onClick={() => setIsSearchOpen(false)}
      />

      <div className="relative z-10 w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 h-13 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm bệnh nhân, số phòng hoặc tính năng (VD: Holter, Đường huyết, P.204)..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setIsSearchOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Đóng tìm kiếm"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {results.patients.length > 0 && (
            <div>
              <div className="px-3 py-1.5 text-xs font-semibold text-slate-400">
                Bệnh nhân tìm thấy
              </div>
              <div className="space-y-0.5">
                {results.patients.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={p.action}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <User className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {p.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {p.meta}
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                      {p.source}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="px-3 py-1.5 text-xs font-semibold text-slate-400">
              Tính năng
            </div>
            <div className="space-y-0.5">
              {results.views.map((v) => (
                <button
                  key={v.view}
                  type="button"
                  onClick={() => {
                    navigateTo(v.view);
                    setIsSearchOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <LayoutGrid className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">
                      {v.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-slate-400">{v.group}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  </div>
                </button>
              ))}
            </div>
          </div>

          {results.views.length === 0 && results.patients.length === 0 && (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Không tìm thấy kết quả phù hợp với "{query}".
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
