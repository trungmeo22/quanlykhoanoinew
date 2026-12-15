import React, { useMemo, useRef, useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import {
  AlertTriangle,
  Plus,
  ArrowRight,
  Edit2,
  X,
  CheckCircle2,
  LogOut,
} from 'lucide-react';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { CriticalPatient, NewVitalSignRecord, PatientPrefill } from '../types';
import QuickPatientPicker from './QuickPatientPicker';
import PatientNameAutocomplete from './PatientNameAutocomplete';
import HolterQuickPanel from './HolterQuickPanel';
import DashboardFeatureGrid from './DashboardFeatureGrid';
import WeeklyTaskList from './WeeklyTaskList';
import ProductivitySection from './ProductivitySection';
import { AutoExpandField } from './AutoExpandField';
import { DateTime24Input } from './Time24Input';
import { isInDutyShift } from '../utils/shiftWindow';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

export default function Dashboard() {
  const {
    loadingCore,
    dutyReports,
    presentPatients,
    currentPresentCount,
    discharges,
    criticalPatients,
    newPatients24h,
    saveCriticalPatient,
    deleteCriticalPatient,
    saveNewVitalRecord,
    navigateTo,
    setIsNewPatientsOpen,
  } = useWardData();
  const { showToast } = useToast();

  // Quick Add New Vital Signs / New Patient modal (6 fields)
  const [showNewVsModal, setShowNewVsModal] = useState(false);
  const [newVsSaving, setNewVsSaving] = useState(false);
  const newVsSubmitLock = useSubmitLock();
  const newVsDraftIdRef = useRef<string>('');
  const [newVsForm, setNewVsForm] = useState({
    datetime: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
    patientName: '',
    birthYear: '',
    room: '',
    bloodPressure: '',
    pulse: '' as number | '',
    temperature: '' as number | '',
    spO2: '' as number | '',
    note: '',
  });

  // Critical Patients Panel quick modal state
  const [showCritModal, setShowCritModal] = useState(false);
  const [editingCrit, setEditingCrit] = useState<CriticalPatient | null>(null);
  const [critSaving, setCritSaving] = useState(false);
  const critSubmitLock = useSubmitLock();
  const critDraftIdRef = useRef<string>('');
  const [critForm, setCritForm] = useState({
    patientName: '',
    age: '',
    room: '',
    doctor: '',
    diagnosis: '',
    note: '',
  });

  const latestReport = dutyReports[0];

  const { upcomingDischargeCount, todayDischargeCount, tomorrowDischargeCount } = useMemo(() => {
    const now = new Date();
    const todayKey = format(now, 'yyyy-MM-dd');
    const tomorrowKey = format(addDays(now, 1), 'yyyy-MM-dd');
    let upcoming = 0;
    let today = 0;
    let tomorrow = 0;
    discharges.forEach((d) => {
      const key = d.date || '';
      if (key >= todayKey) upcoming += 1;
      if (key === todayKey) today += 1;
      else if (key === tomorrowKey) tomorrow += 1;
    });
    return {
      upcomingDischargeCount: upcoming,
      todayDischargeCount: today,
      tomorrowDischargeCount: tomorrow,
    };
  }, [discharges]);

  const dutyNewPatientsCount = useMemo(
    () => newPatients24h.filter((r) => isInDutyShift(r.datetime)).length,
    [newPatients24h]
  );

  const openAddCritical = () => {
    setEditingCrit(null);
    critDraftIdRef.current = createDraftDocId('critical_patients');
    setCritForm({ patientName: '', age: '', room: '', doctor: '', diagnosis: '', note: '' });
    setShowCritModal(true);
  };

  const openEditCritical = (cp: CriticalPatient) => {
    setEditingCrit(cp);
    critDraftIdRef.current = cp.id;
    setCritForm({
      patientName: cp.patientName || '',
      age: cp.age || '',
      room: cp.room || '',
      doctor: cp.doctor || '',
      diagnosis: cp.diagnosis || '',
      note: cp.note || '',
    });
    setShowCritModal(true);
  };

  const applyPrefillToCrit = (p: PatientPrefill) => {
    const derivedNote = [
      p.bloodPressure ? `HA ${p.bloodPressure}` : '',
      p.pulse ? `M ${p.pulse}` : '',
      p.spo2 ? `SpO2 ${p.spo2}%` : '',
      p.note || '',
    ]
      .filter(Boolean)
      .join(' · ');

    setCritForm({
      patientName: p.patientName || '',
      room: p.room || '',
      age: p.age || '',
      doctor: p.doctor || '',
      diagnosis: p.diagnosis || '',
      note: derivedNote,
    });
  };

  const handleSaveCritical = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!critForm.patientName.trim()) return;
    await critSubmitLock.runWithLock(async () => {
      setCritSaving(true);
      try {
        const targetId =
          editingCrit?.id || critDraftIdRef.current || createDraftDocId('critical_patients');
        critDraftIdRef.current = targetId;
        await saveCriticalPatient(critForm, editingCrit, targetId);
        showToast(editingCrit ? 'Đã cập nhật bệnh nhân nặng.' : 'Đã thêm bệnh nhân nặng.');
        setShowCritModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu dữ liệu.', 'error');
      } finally {
        setCritSaving(false);
      }
    });
  };

  const handleRemoveCritical = async (cp: CriticalPatient) => {
    await critSubmitLock.runWithLock(async () => {
      try {
        await deleteCriticalPatient(cp.id);
        showToast(`Đã đưa ${cp.patientName} khỏi DS nặng.`);
        setShowCritModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể cập nhật.', 'error');
      }
    });
  };

  const openQuickNewVs = () => {
    newVsDraftIdRef.current = createDraftDocId('new_vs_records');
    setNewVsForm({
      datetime: format(new Date(), "yyyy-MM-dd'T'HH:mm"),
      patientName: '',
      birthYear: '',
      room: '',
      bloodPressure: '',
      pulse: '',
      temperature: '',
      spO2: '',
      note: '',
    });
    setShowNewVsModal(true);
  };

  const handleSaveNewVs = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVsForm.patientName.trim()) return;
    await newVsSubmitLock.runWithLock(async () => {
      setNewVsSaving(true);
      try {
        const y = parseInt(newVsForm.birthYear.trim(), 10);
        const curY = new Date().getFullYear();
        const computedAge =
          !isNaN(y) && y >= 1900 && y <= curY ? String(curY - y) : undefined;
        const targetId = newVsDraftIdRef.current || createDraftDocId('new_vs_records');
        newVsDraftIdRef.current = targetId;

        const record: NewVitalSignRecord = {
          id: targetId,
          patientName: newVsForm.patientName.trim(),
          room: newVsForm.room.trim(),
          datetime: newVsForm.datetime,
          bloodPressure: newVsForm.bloodPressure.trim(),
          pulse: newVsForm.pulse,
          temperature: newVsForm.temperature,
          spO2: newVsForm.spO2,
          note: newVsForm.note.trim(),
          birthYear: newVsForm.birthYear.trim() || undefined,
          age: computedAge,
        };
        await saveNewVitalRecord(record);
        showToast(`Đã lưu bệnh nhân mới ${record.patientName}.`);
        setShowNewVsModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu dữ liệu.', 'error');
      } finally {
        setNewVsSaving(false);
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* ABOVE THE FOLD: Single-Screen Operational Overview */}
      <div className="flex flex-col gap-3.5 lg:min-h-[calc(100vh-80px)]">
        {/* Top Row: Tình hình khoa (4 pastel cards + discharge strip) */}
        <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl overflow-hidden shrink-0">
          {/* Single-Row 4-Column Pastel Status Strip (Mobile & Desktop) */}
          <div className="grid grid-cols-4 gap-1.5 sm:gap-2 p-1.5 sm:p-2">
            <button
              type="button"
              onClick={() => navigateTo('present_patients')}
              className="px-2 sm:px-3.5 py-2 sm:py-2.5 rounded-xl bg-[#EBF4FF] hover:bg-[#E0EDFF] dark:bg-sky-950/30 dark:hover:bg-sky-950/45 border border-[#D8E7FD] dark:border-sky-900/45 text-center sm:text-left transition-colors flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2 min-w-0"
            >
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-semibold text-sky-900/80 dark:text-sky-200 truncate">
                  Hiện diện
                </div>
                {latestReport && (
                  <div className="hidden sm:block text-[11px] font-mono text-sky-700/70 dark:text-sky-300/70 tabular-nums mt-0.5">
                    +{latestReport.stats.in || 0} / -{latestReport.stats.out || 0}
                  </div>
                )}
              </div>
              <div className="font-mono text-lg sm:text-2xl font-bold tabular-nums text-sky-950 dark:text-sky-100">
                {presentPatients.length > 0
                  ? currentPresentCount
                  : latestReport?.stats?.remaining || '0'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('critical_patients')}
              className="px-2 sm:px-3.5 py-2 sm:py-2.5 rounded-xl bg-[#FFF0F3] hover:bg-[#FFE4EA] dark:bg-rose-950/30 dark:hover:bg-rose-950/45 border border-[#FADBE3] dark:border-rose-900/45 text-center sm:text-left transition-colors flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2 min-w-0"
            >
              <div className="text-[11px] sm:text-xs font-semibold text-rose-700 dark:text-rose-300 truncate">
                Bệnh nặng
              </div>
              <div className="font-mono text-lg sm:text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
                {criticalPatients.length}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsNewPatientsOpen(true)}
              className="px-2 sm:px-3.5 py-2 sm:py-2.5 rounded-xl bg-[#F2EEFF] hover:bg-[#EAE3FF] dark:bg-violet-950/30 dark:hover:bg-violet-950/45 border border-[#E2DAFD] dark:border-violet-900/45 text-center sm:text-left transition-colors flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2 min-w-0"
            >
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-semibold text-violet-800 dark:text-violet-300 truncate">
                  Bệnh mới
                </div>
                <div className="hidden sm:block text-[11px] font-mono text-violet-600/75 dark:text-violet-300/70 tabular-nums mt-0.5">
                  Trực: {dutyNewPatientsCount}
                </div>
              </div>
              <div className="font-mono text-lg sm:text-2xl font-bold tabular-nums text-violet-700 dark:text-violet-300">
                {newPatients24h.length}
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('discharge')}
              className="px-2 sm:px-3.5 py-2 sm:py-2.5 rounded-xl bg-[#FFF5E8] hover:bg-[#FFECD4] dark:bg-amber-950/25 dark:hover:bg-amber-950/40 border border-[#FBE3C7] dark:border-amber-900/45 text-center sm:text-left transition-colors flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-0.5 sm:gap-2 min-w-0"
            >
              <div className="min-w-0">
                <div className="text-[11px] sm:text-xs font-semibold text-amber-900/80 dark:text-amber-300 truncate">
                  Ra viện
                </div>
                <div className="hidden sm:block text-[11px] font-mono text-amber-800/70 dark:text-amber-300/70 tabular-nums mt-0.5">
                  Nay {todayDischargeCount} · Mai {tomorrowDischargeCount}
                </div>
              </div>
              <div className="font-mono text-lg sm:text-2xl font-bold tabular-nums text-amber-900 dark:text-amber-200">
                {upcomingDischargeCount}
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={() => navigateTo('discharge')}
            className="w-full px-3.5 sm:px-4 py-2 border-t border-[#EAE6F6] dark:border-[#242640] bg-[#FFF9F2] dark:bg-amber-950/15 hover:bg-[#FFF2E2] dark:hover:bg-amber-950/30 transition-colors flex items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              <LogOut className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">
                Danh sách đăng kí ra viện
              </span>
              {upcomingDischargeCount > 0 && (
                <span className="text-xs font-mono font-bold text-amber-700 dark:text-amber-400 tabular-nums shrink-0">
                  ({upcomingDischargeCount})
                </span>
              )}
            </div>
            <span className="text-[11px] font-semibold text-violet-600 dark:text-violet-400 inline-flex items-center gap-1 whitespace-nowrap shrink-0">
              <span>Xem đầy đủ</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </button>
        </section>

        {/* Main Bento: Desktop Left = Bệnh nặng + Công việc tuần | Right = Tracking Holter + Tính năng */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:grid-rows-[minmax(250px,1.05fr)_minmax(220px,0.95fr)] gap-3.5 items-stretch">
          {/* LEFT TOP (6 cols): Real-Time Critical Patients */}
          <section className="lg:col-start-1 lg:col-span-6 lg:row-start-1 bg-white dark:bg-[#111325] border border-[#FADBE3] dark:border-rose-900/50 rounded-2xl flex flex-col overflow-hidden min-h-[240px] lg:h-full lg:max-h-[400px]">
            <div className="px-4 py-2.5 border-b border-[#FADEE5] dark:border-rose-950/80 bg-[#FFF1F4] dark:bg-rose-950/30 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                  Bệnh nặng
                </h2>
                <span className="font-mono text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                  ({criticalPatients.length})
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={openAddCritical}
                  className="h-7 px-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('critical_patients')}
                  className="h-7 px-2.5 rounded-lg border border-[#F5CBD6] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-rose-300 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>Tất cả</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Live List */}
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {loadingCore ? (
                <div className="p-4 space-y-2.5">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-14 rounded-xl bg-slate-100 dark:bg-slate-800/70 animate-pulse"
                    />
                  ))}
                </div>
              ) : criticalPatients.length === 0 ? (
                <div className="p-8 text-center">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 mx-auto mb-1.5" />
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Không có bệnh nhân nặng
                  </p>
                </div>
              ) : (
                criticalPatients.map((cp) => {
                  const createdDate = cp.createdAt ? parseISO(cp.createdAt) : null;

                  return (
                    <div
                      key={cp.id}
                      className="px-4 py-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors flex items-start justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-baseline gap-x-1.5">
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {cp.patientName}
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {cp.age ? `${cp.age}t` : ''}
                            {cp.age && cp.room ? ' · ' : ''}
                            {cp.room ? `P.${cp.room}` : ''}
                            {cp.doctor ? ` · BS ${cp.doctor}` : ''}
                            {createdDate && !isNaN(createdDate.getTime())
                              ? ` · ${format(createdDate, 'dd/MM HH:mm')}`
                              : ''}
                          </span>
                        </div>

                        <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                          {cp.diagnosis || '—'}
                        </div>

                        {cp.note && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug line-clamp-2">
                            {cp.note}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openEditCritical(cp)}
                        className="h-7 px-2 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-violet-500 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-violet-600 dark:hover:text-violet-400 inline-flex items-center gap-1 shrink-0"
                        title="Cập nhật diễn biến"
                      >
                        <Edit2 className="w-3 h-3" />
                        <span className="hidden sm:inline">Sửa</span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* RIGHT COLUMN (6 cols): Tracking Holter + Feature Grid */}
          <div className="lg:col-start-7 lg:col-span-6 lg:row-start-1 lg:row-span-2 flex flex-col gap-3.5">
            <HolterQuickPanel />
            <DashboardFeatureGrid />
          </div>

          {/* LEFT BOTTOM on Desktop (6 cols): Weekly Tasks directly under Bệnh nặng */}
          <WeeklyTaskList className="lg:col-start-1 lg:col-span-6 lg:row-start-2 min-h-[220px] lg:h-full lg:max-h-[360px]" />
        </div>
      </div>

      {/* BELOW THE FOLD: Năng suất khoa (Scroll Down) */}
      <ProductivitySection />

      {/* Inline Add/Edit Critical Patient Modal */}
      {showCritModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowCritModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editingCrit ? 'Cập nhật bệnh nhân nặng' : 'Thêm bệnh nhân nặng'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCritModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCritical} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                {!editingCrit && (
                  <QuickPatientPicker
                    source="present"
                    label="Chọn từ bệnh nhân hiện có"
                    onSelect={applyPrefillToCrit}
                  />
                )}

                <div className="grid grid-cols-12 gap-2 sm:gap-3">
                  <div className="col-span-9 sm:col-span-8">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Họ tên bệnh nhân *
                    </label>
                    <PatientNameAutocomplete
                      required
                      value={critForm.patientName}
                      onChange={(val) => setCritForm((prev) => ({ ...prev, patientName: val }))}
                      onSelectPatient={applyPrefillToCrit}
                      openOnFocus={!editingCrit}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-4">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Tuổi
                    </label>
                    <AutoExpandField
                      value={critForm.age}
                      onChange={(e) => setCritForm({ ...critForm, age: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Số phòng
                    </label>
                    <AutoExpandField
                      value={critForm.room}
                      onChange={(e) => setCritForm({ ...critForm, room: e.target.value })}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Bác sĩ phụ trách
                    </label>
                    <AutoExpandField
                      value={critForm.doctor}
                      onChange={(e) => setCritForm({ ...critForm, doctor: e.target.value })}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Chẩn đoán
                  </label>
                  <AutoExpandField
                    allowNewlines
                    value={critForm.diagnosis}
                    onChange={(e) => setCritForm({ ...critForm, diagnosis: e.target.value })}
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Diễn biến / Ghi chú
                  </label>
                  <AutoExpandField
                    collapsedRows={2}
                    allowNewlines
                    value={critForm.note}
                    onChange={(e) => setCritForm({ ...critForm, note: e.target.value })}
                    className="w-full p-2.5 sm:p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0 pb-safe">
                {editingCrit ? (
                  <button
                    type="button"
                    onClick={() => handleRemoveCritical(editingCrit)}
                    className="h-9 sm:h-10 px-3 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    Đưa khỏi DS nặng
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCritModal(false)}
                    className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={critSaving}
                    className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold disabled:opacity-50"
                  >
                    {critSaving ? 'Đang lưu...' : 'Lưu'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Circular Floating + Button for Quick Add DHST mới */}
      <button
        type="button"
        onClick={openQuickNewVs}
        aria-label="Thêm DHST mới"
        className="lg:hidden fixed right-4 bottom-[74px] z-30 w-14 h-14 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 active:scale-95 dark:from-violet-500 dark:to-indigo-500 text-white shadow-lg shadow-violet-600/30 flex items-center justify-center transition-transform"
      >
        <Plus className="w-6 h-6" />
      </button>

      {/* Quick Add DHST mới Modal (6 fields — fits in 1 screen) */}
      {showNewVsModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowNewVsModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                Nhập bệnh mới
              </h3>
              <button
                type="button"
                onClick={() => setShowNewVsModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewVs} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Thời điểm
                  </label>
                  <DateTime24Input
                    required
                    value={newVsForm.datetime}
                    onChange={(nextDt) => setNewVsForm({ ...newVsForm, datetime: nextDt })}
                  />
                </div>

                <div className="grid grid-cols-12 gap-2 sm:gap-3">
                  <div className="col-span-6">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Tên *
                    </label>
                    <AutoExpandField
                      required
                      value={newVsForm.patientName}
                      onChange={(e) => setNewVsForm({ ...newVsForm, patientName: e.target.value })}
                      placeholder="Nguyễn Văn A"
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Năm sinh
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={newVsForm.birthYear}
                      onChange={(e) => setNewVsForm({ ...newVsForm, birthYear: e.target.value })}
                      placeholder="1965"
                      className="w-full h-9 sm:h-10 px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="col-span-3">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Phòng
                    </label>
                    <AutoExpandField
                      value={newVsForm.room}
                      onChange={(e) => setNewVsForm({ ...newVsForm, room: e.target.value })}
                      placeholder="402"
                      className="w-full h-9 sm:h-10 px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>

                <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5 sm:space-y-2">
                  <div className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Dấu hiệu sinh tồn
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5">
                    <div>
                      <label className="block text-[10px] sm:text-[11px] text-slate-500 mb-1">Huyết áp</label>
                      <AutoExpandField
                        value={newVsForm.bloodPressure}
                        onChange={(e) => setNewVsForm({ ...newVsForm, bloodPressure: e.target.value })}
                        placeholder="120/80"
                        className="w-full h-9 sm:h-10 px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] sm:text-[11px] text-slate-500 mb-1">Mạch</label>
                      <input
                        type="number"
                        value={newVsForm.pulse}
                        onChange={(e) =>
                          setNewVsForm({
                            ...newVsForm,
                            pulse: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        placeholder="80"
                        className="w-full h-9 sm:h-10 px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] sm:text-[11px] text-slate-500 mb-1">Nhiệt độ</label>
                      <input
                        type="number"
                        step="0.1"
                        value={newVsForm.temperature}
                        onChange={(e) =>
                          setNewVsForm({
                            ...newVsForm,
                            temperature: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        placeholder="37.0"
                        className="w-full h-9 sm:h-10 px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] sm:text-[11px] text-slate-500 mb-1">SpO2 (%)</label>
                      <input
                        type="number"
                        value={newVsForm.spO2}
                        onChange={(e) =>
                          setNewVsForm({
                            ...newVsForm,
                            spO2: e.target.value === '' ? '' : Number(e.target.value),
                          })
                        }
                        placeholder="98"
                        className="w-full h-9 sm:h-10 px-2 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ghi chú
                  </label>
                  <AutoExpandField
                    allowNewlines
                    value={newVsForm.note}
                    onChange={(e) => setNewVsForm({ ...newVsForm, note: e.target.value })}
                    placeholder="Ghi chú thêm (nếu có)..."
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowNewVsModal(false)}
                  className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={newVsSaving}
                  className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {newVsSaving ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
