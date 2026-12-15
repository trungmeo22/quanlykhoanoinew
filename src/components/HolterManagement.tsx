import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { addHours, differenceInMinutes, format, parseISO } from 'date-fns';
import { Plus, Search, Edit2, X, AlertTriangle, CheckCircle2, Play, Clock, Activity } from 'lucide-react';
import { db } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { HolterRecord, HolterStatus, PatientPrefill } from '../types';
import {
  checkCollision,
  findNearestAvailableHolterSlot,
  getNowOverdueBlockingRecords,
} from '../utils/holterUtils';
import QuickPatientPicker from './QuickPatientPicker';
import PatientNameAutocomplete from './PatientNameAutocomplete';
import { AutoExpandField } from './AutoExpandField';
import { DateTime24Input } from './Time24Input';
import { sliceByRecentDays } from '../utils/recentDaysPagination';
import LoadMoreDaysFooter from './LoadMoreDaysFooter';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

const STATUS_OPTIONS: HolterStatus[] = ['Chưa lắp', 'Đang lắp', 'Đã tháo', 'Khác'];

interface HolterManagementProps {
  type: 'HA' | 'ECG';
}

export default function HolterManagement({ type }: HolterManagementProps) {
  const { haRecords, ecgRecords, prefillPatient, clearPrefill } = useWardData();
  const { haMachines, ecgMachines } = useSettings();
  const { showToast } = useToast();

  const records = type === 'HA' ? haRecords : ecgRecords;
  const maxMachines = type === 'HA' ? haMachines : ecgMachines;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DONE'>('ALL');
  const [visibleDays, setVisibleDays] = useState(5);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<HolterRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');

  const [patientName, setPatientName] = useState('');
  const [roomOrDept, setRoomOrDept] = useState('');
  const [scheduledDate, setScheduledDate] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [status, setStatus] = useState<HolterStatus>('Chưa lắp');

  const applyPrefill = (p: PatientPrefill) => {
    setPatientName(p.patientName || '');
    setRoomOrDept(p.room ? `P.${p.room}` : '');
  };

  useEffect(() => {
    if (prefillPatient) {
      setEditing(null);
      draftIdRef.current = createDraftDocId('holter_records');
      setPatientName(prefillPatient.patientName || '');
      setRoomOrDept(prefillPatient.room ? `P.${prefillPatient.room}` : '');
      setScheduledDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
      setStatus('Chưa lắp');
      setShowModal(true);
      clearPrefill();
    }
  }, [prefillPatient, clearPrefill]);

  useEffect(() => {
    setVisibleDays(5);
  }, [type]);

  const collisions = useMemo(() => {
    if (!showModal || status === 'Đã tháo' || status === 'Khác') return [];
    return checkCollision(
      { scheduledDate, status },
      records,
      maxMachines,
      editing?.id || null
    );
  }, [showModal, scheduledDate, status, records, maxMachines, editing]);

  const overdueBlocking = useMemo(() => {
    if (!showModal || status === 'Đã tháo' || status === 'Khác') return [];
    return getNowOverdueBlockingRecords(
      scheduledDate,
      records,
      maxMachines,
      editing?.id || null
    );
  }, [showModal, scheduledDate, status, records, maxMachines, editing]);

  const isMachineUnavailable =
    showModal &&
    status !== 'Đã tháo' &&
    status !== 'Khác' &&
    (maxMachines <= 0 || collisions.length > 0 || overdueBlocking.length > 0);

  const nearestAvailableSlot = useMemo(() => {
    if (!showModal || status === 'Đã tháo' || status === 'Khác') return null;
    if (maxMachines <= 0 || collisions.length === 0) return null;
    return findNearestAvailableHolterSlot(scheduledDate, records, maxMachines, editing?.id || null);
  }, [showModal, status, maxMachines, collisions.length, scheduledDate, records, editing]);

  const { scheduledItems, runningItems, doneItems } = useMemo(() => {
    const q = search.trim().toLowerCase();

    const matched = records.filter((r) => {
      if (q) {
        const hit =
          r.patientName?.toLowerCase().includes(q) ||
          r.roomOrDept?.toLowerCase().includes(q) ||
          r.status?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (statusFilter === 'ACTIVE') {
        return r.status === 'Chưa lắp' || r.status === 'Đang lắp';
      }
      if (statusFilter === 'DONE') {
        return r.status === 'Đã tháo' || r.status === 'Khác';
      }
      return true;
    });

    const sortAsc = (a: HolterRecord, b: HolterRecord) => {
      if (!a.scheduledDate && !b.scheduledDate) return 0;
      if (!a.scheduledDate) return 1;
      if (!b.scheduledDate) return -1;
      return a.scheduledDate.localeCompare(b.scheduledDate);
    };

    const sortDesc = (a: HolterRecord, b: HolterRecord) =>
      (b.scheduledDate || '').localeCompare(a.scheduledDate || '');

    return {
      scheduledItems: matched.filter((r) => r.status === 'Chưa lắp').sort(sortAsc),
      runningItems: matched.filter((r) => r.status === 'Đang lắp').sort(sortAsc),
      doneItems: matched
        .filter((r) => r.status === 'Đã tháo' || r.status === 'Khác')
        .sort(sortDesc),
    };
  }, [records, search, statusFilter]);

  const shouldPaginateDoneByDays = statusFilter !== 'ACTIVE' && !search.trim();
  const doneRecentSlice = useMemo(
    () =>
      sliceByRecentDays(
        doneItems,
        (r) => r.scheduledDate?.slice(0, 10) || '',
        visibleDays
      ),
    [doneItems, visibleDays]
  );
  const visibleDoneItems = shouldPaginateDoneByDays ? doneRecentSlice.visibleItems : doneItems;

  const runningCount = records.filter((r) => r.status === 'Đang lắp').length;
  const scheduledCount = records.filter((r) => r.status === 'Chưa lắp').length;

  const openAdd = () => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('holter_records');
    setPatientName('');
    setRoomOrDept('');
    setScheduledDate(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    setStatus('Chưa lắp');
    setShowModal(true);
  };

  const openEdit = (r: HolterRecord) => {
    setEditing(r);
    draftIdRef.current = r.id;
    setPatientName(r.patientName || '');
    setRoomOrDept(r.roomOrDept || '');
    setScheduledDate(
      r.scheduledDate ? r.scheduledDate.slice(0, 16) : format(new Date(), "yyyy-MM-dd'T'HH:mm")
    );
    setStatus(r.status || 'Chưa lắp');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) return;
    if (isMachineUnavailable) {
      showToast(
        nearestAvailableSlot
          ? `Thời điểm này không có máy trống. Giờ trống gần nhất: ${format(nearestAvailableSlot, 'HH:mm dd/MM/yyyy')}.`
          : `Hiện không có máy Holter ${type} trống tại thời điểm đăng ký.`,
        'error'
      );
      return;
    }
    await runWithLock(async () => {
      setSaving(true);
      try {
        const payload = {
          patientName: patientName.trim(),
          roomOrDept: roomOrDept.trim(),
          scheduledDate,
          status,
          type,
        };
        if (editing) {
          await updateDoc(doc(db, 'holter_records', editing.id), payload);
          showToast(`Đã cập nhật lịch Holter ${type}.`);
        } else {
          const targetId = draftIdRef.current || createDraftDocId('holter_records');
          draftIdRef.current = targetId;
          await setDoc(doc(db, 'holter_records', targetId), payload, { merge: true });
          showToast(`Đã thêm lịch Holter ${type} mới.`);
        }
        setShowModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu dữ liệu Holter.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const quickStatus = async (r: HolterRecord, next: HolterStatus) => {
    try {
      await updateDoc(doc(db, 'holter_records', r.id), { status: next });
      showToast(`${r.patientName}: ${next}`);
    } catch (err) {
      console.error(err);
      showToast('Không thể đổi trạng thái.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Holter {type === 'HA' ? 'Huyết áp (HA)' : 'ECG'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            Đang lắp {runningCount}/{maxMachines} · Chờ {scheduledCount}
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Đặt lịch Holter {type}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên bệnh nhân, phòng / khoa..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
        <div className="inline-flex p-1 rounded-xl bg-[#EFEAFA] dark:bg-slate-800 self-start sm:self-auto">
          {(
            [
              { id: 'ALL', label: 'Tất cả' },
              { id: 'ACTIVE', label: 'Chưa / Đang lắp' },
              { id: 'DONE', label: 'Đã tháo / Khác' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setStatusFilter(t.id);
                setVisibleDays(5);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                statusFilter === t.id
                  ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Status Sections: Chưa lắp -> Đang lắp -> Đã tháo / Khác */}
      {(() => {
        const isSearching = Boolean(search.trim());
        const showScheduledSection =
          statusFilter !== 'DONE' && (!isSearching || scheduledItems.length > 0);
        const showRunningSection =
          statusFilter !== 'DONE' && (!isSearching || runningItems.length > 0);
        const showDoneSection =
          statusFilter !== 'ACTIVE' && (!isSearching || doneItems.length > 0);

        const totalMatched = scheduledItems.length + runningItems.length + doneItems.length;

        if (isSearching && totalMatched === 0) {
          return (
            <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Không tìm thấy kết quả phù hợp
              </p>
            </div>
          );
        }

        const renderRecordRow = (r: HolterRecord) => {
          const start = r.scheduledDate ? parseISO(r.scheduledDate) : null;
          const valid = start && !isNaN(start.getTime());
          const end = valid ? addHours(start, 24) : null;
          const minsLeft =
            r.status === 'Đang lắp' && end ? differenceInMinutes(end, new Date()) : null;
          const overdue = minsLeft !== null && minsLeft <= 0;

          return (
            <div
              key={r.id}
              className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    {r.patientName}
                  </span>
                  {r.status === 'Khác' && (
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      · Khác
                    </span>
                  )}
                  {overdue && (
                    <span className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                      · Quá hạn
                    </span>
                  )}
                </div>

                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs sm:text-[13px] text-slate-500 dark:text-slate-400">
                  <span className="font-medium text-slate-600 dark:text-slate-300">
                    {r.roomOrDept || '—'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span>{valid ? format(start, 'HH:mm dd/MM') : r.scheduledDate || '—'}</span>
                  </span>
                  {r.status === 'Đang lắp' && end && (
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        overdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''
                      }`}
                    >
                      · Tháo: {format(end, 'HH:mm dd/MM')}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {r.status === 'Chưa lắp' && (
                  <button
                    type="button"
                    onClick={() => quickStatus(r, 'Đang lắp')}
                    className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg border border-sky-200 dark:border-sky-800 bg-[#F0F7FF] dark:bg-sky-950/40 text-blue-700 dark:text-sky-300 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap hover:bg-sky-100/70 dark:hover:bg-sky-950/60 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Bắt đầu lắp</span>
                    <span className="sm:hidden">Lắp</span>
                  </button>
                )}
                {r.status === 'Đang lắp' && (
                  <button
                    type="button"
                    onClick={() => quickStatus(r, 'Đã tháo')}
                    className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-[#EFFCF5] dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-400 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap hover:bg-emerald-100/70 dark:hover:bg-emerald-950/55 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Tháo máy</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openEdit(r)}
                  className="h-9 w-9 rounded-lg text-blue-600 dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-sky-950/40 inline-flex items-center justify-center transition-colors"
                  aria-label="Chỉnh sửa"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        };

        return (
          <div className="space-y-4">
            {/* 1. Chưa lắp (hiển thị tất cả) */}
            {showScheduledSection && (
              <section className="bg-white dark:bg-[#111325] border border-slate-200/90 dark:border-slate-700/70 rounded-2xl overflow-hidden shadow-2xs">
                <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-800/45 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                      Chưa lắp
                    </h3>
                  </div>
                  <span className="font-mono text-xs sm:text-sm font-bold tabular-nums text-slate-600 dark:text-slate-300">
                    {scheduledItems.length}
                  </span>
                </div>
                {scheduledItems.length === 0 ? (
                  <div className="px-5 py-5 text-xs text-slate-400 dark:text-slate-500">
                    Không có lịch chờ lắp
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {scheduledItems.map(renderRecordRow)}
                  </div>
                )}
              </section>
            )}

            {/* 2. Đang lắp (hiển thị tất cả) */}
            {showRunningSection && (
              <section className="bg-white dark:bg-[#111325] border border-sky-200/90 dark:border-sky-900/60 rounded-2xl overflow-hidden shadow-2xs">
                <div className="px-4 sm:px-5 py-3 border-b border-sky-100 dark:border-sky-900/50 bg-[#EEF5FF] dark:bg-sky-950/35 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Activity className="w-4 h-4 text-blue-600 dark:text-sky-400 shrink-0" />
                    <h3 className="text-sm sm:text-base font-bold text-blue-700 dark:text-sky-300">
                      Đang lắp
                    </h3>
                  </div>
                  <span className="font-mono text-xs sm:text-sm font-bold tabular-nums text-blue-700 dark:text-sky-300">
                    {runningItems.length}
                  </span>
                </div>
                {runningItems.length === 0 ? (
                  <div className="px-5 py-5 text-xs text-slate-400 dark:text-slate-500">
                    Không có máy đang lắp
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {runningItems.map(renderRecordRow)}
                  </div>
                )}
              </section>
            )}

            {/* 3. Đã tháo / Khác (mặc định 5 ngày gần nhất + Xem thêm) */}
            {showDoneSection && (
              <section className="bg-white dark:bg-[#111325] border border-emerald-200/90 dark:border-emerald-900/60 rounded-2xl overflow-hidden shadow-2xs">
                <div className="px-4 sm:px-5 py-3 border-b border-emerald-100 dark:border-emerald-900/50 bg-[#EEFCF4] dark:bg-emerald-950/30 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <h3 className="text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-300">
                      Đã tháo / Khác
                    </h3>
                  </div>
                  <span className="font-mono text-xs sm:text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                    {doneItems.length}
                  </span>
                </div>
                {visibleDoneItems.length === 0 ? (
                  <div className="px-5 py-5 text-xs text-slate-400 dark:text-slate-500">
                    Chưa có lịch đã tháo
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleDoneItems.map(renderRecordRow)}
                  </div>
                )}

                {shouldPaginateDoneByDays &&
                  (doneRecentSlice.remainingItemsCount > 0 || visibleDays > 5) && (
                    <div className="px-4 pb-3.5 pt-1 border-t border-emerald-100/80 dark:border-emerald-950/60 bg-[#FAFEFC] dark:bg-emerald-950/10">
                      <LoadMoreDaysFooter
                        remainingItems={doneRecentSlice.remainingItemsCount}
                        remainingDays={doneRecentSlice.remainingDatesCount}
                        isExpanded={visibleDays > 5}
                        itemUnit="lịch"
                        onLoadMore={() => setVisibleDays((d) => d + 5)}
                        onCollapse={() => setVisibleDays(5)}
                      />
                    </div>
                  )}
              </section>
            )}
          </div>
        );
      })()}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? `Cập nhật Holter ${type}` : `Đặt lịch Holter ${type} mới`}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                {!editing && <QuickPatientPicker source="present" onSelect={applyPrefill} />}

                <div className="grid grid-cols-12 gap-2 sm:gap-3">
                  <div className="col-span-7 sm:col-span-6">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Họ tên bệnh nhân *
                    </label>
                    <PatientNameAutocomplete
                      required
                      value={patientName}
                      onChange={setPatientName}
                      onSelectPatient={applyPrefill}
                      openOnFocus={!editing}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-6">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Phòng / Khoa
                    </label>
                    <AutoExpandField
                      value={roomOrDept}
                      onChange={(e) => setRoomOrDept(e.target.value)}
                      placeholder="P.204 / Nội"
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-2 sm:gap-3">
                  <div className="col-span-12 sm:col-span-7">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Giờ lắp máy *
                    </label>
                    <DateTime24Input
                      required
                      value={scheduledDate}
                      onChange={setScheduledDate}
                    />
                  </div>
                  <div className="col-span-12 sm:col-span-5">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Trạng thái
                    </label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as HolterStatus)}
                      className="w-full h-9 sm:h-10 px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {isMachineUnavailable && (
                  <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/35 text-xs text-rose-800 dark:text-rose-200 space-y-2">
                    <div className="font-semibold flex items-start gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                      <span>
                        {maxMachines <= 0
                          ? `Chưa cấu hình số máy Holter ${type}.`
                          : collisions.length > 0
                            ? `Không có máy trống tại thời điểm này (đã kín ${maxMachines}/${maxMachines} máy Holter ${type} trong khung 24h):`
                            : `Hiện không có máy Holter ${type} trống do có ca Đang lắp quá hạn chưa đánh dấu Đã tháo:`}
                      </span>
                    </div>

                    {(collisions.length > 0 ? collisions : overdueBlocking).length > 0 && (
                      <div className="pl-5 space-y-0.5 text-[11px] text-rose-700/90 dark:text-rose-300/90">
                        {(collisions.length > 0 ? collisions : overdueBlocking).map((c) => {
                          const s = c.scheduledDate ? parseISO(c.scheduledDate) : null;
                          const e = s && !isNaN(s.getTime()) ? addHours(s, 24) : null;
                          return (
                            <div key={c.id}>
                              • {c.patientName} ({c.roomOrDept || '—'}) — {c.status}
                              {s && e
                                ? ` (${format(s, 'HH:mm dd/MM')} – ${format(e, 'HH:mm dd/MM')})`
                                : ''}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {nearestAvailableSlot && (
                      <div className="pt-1.5 border-t border-rose-200/80 dark:border-rose-800/50 flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-medium text-rose-900 dark:text-rose-100">
                          <Clock className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                          <span>
                            Giờ trống gần nhất:{' '}
                            <strong className="font-mono tabular-nums">
                              {format(nearestAvailableSlot, 'HH:mm dd/MM/yyyy')}
                            </strong>
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setScheduledDate(format(nearestAvailableSlot, "yyyy-MM-dd'T'HH:mm"))
                          }
                          className="h-7 px-2.5 rounded-lg bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-[11px] font-semibold whitespace-nowrap transition-colors"
                        >
                          Chọn giờ này
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving || isMachineUnavailable}
                  className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {saving ? 'Đang lưu...' : 'Lưu lịch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
