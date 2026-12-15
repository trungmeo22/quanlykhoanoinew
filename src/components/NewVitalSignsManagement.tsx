import React, { useMemo, useRef, useState } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import LoadMoreDaysFooter from './LoadMoreDaysFooter';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { NewVitalSignRecord } from '../types';
import { evaluateVitalIssues, parseBP } from '../utils/clinicalAlerts';
import { AutoExpandField } from './AutoExpandField';
import { DateTime24Input } from './Time24Input';
import {
  getClinicalDayKey,
  getClinicalDayWindow,
  isInClinicalDay,
} from '../utils/shiftWindow';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

type VitalSeverity = 'normal' | 'warning' | 'critical';

function getVitalSeverities(r: NewVitalSignRecord): {
  bp: VitalSeverity;
  pulse: VitalSeverity;
  temp: VitalSeverity;
  spo2: VitalSeverity;
} {
  let bp: VitalSeverity = 'normal';
  const parsedBp = parseBP(r.bloodPressure);
  if (parsedBp) {
    if (parsedBp.sys >= 180 || parsedBp.dia >= 110 || parsedBp.sys < 90 || parsedBp.dia < 55) {
      bp = 'critical';
    } else if (parsedBp.sys >= 160 || parsedBp.dia >= 100) {
      bp = 'warning';
    }
  }

  let pulse: VitalSeverity = 'normal';
  const pNum = Number(r.pulse);
  if (!isNaN(pNum) && pNum > 0) {
    if (pNum >= 130 || pNum < 45) pulse = 'critical';
    else if (pNum > 110 || pNum < 50) pulse = 'warning';
  }

  let temp: VitalSeverity = 'normal';
  const tNum = Number(r.temperature);
  if (!isNaN(tNum) && tNum > 0) {
    if (tNum >= 39.5 || tNum < 35.5) temp = 'critical';
    else if (tNum >= 38.5) temp = 'warning';
  }

  let spo2: VitalSeverity = 'normal';
  const sNum = Number(r.spO2);
  if (!isNaN(sNum) && sNum > 0) {
    if (sNum < 90) spo2 = 'critical';
    else if (sNum < 94) spo2 = 'warning';
  }

  return { bp, pulse, temp, spo2 };
}

export default function NewVitalSignsManagement() {
  const {
    newVitals,
    saveNewVitalRecord,
    deleteNewVitalRecord,
    setIsNewPatientsOpen,
  } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [search, setSearch] = useState('');
  const [extraDaysShown, setExtraDaysShown] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<NewVitalSignRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');

  // Form states: Thời điểm, Tên, Năm sinh, Phòng, Dấu hiệu sinh tồn, Ghi chú
  const [datetime, setDatetime] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [patientName, setPatientName] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [room, setRoom] = useState('');
  const [bloodPressure, setBloodPressure] = useState('');
  const [pulse, setPulse] = useState<number | ''>('');
  const [temperature, setTemperature] = useState<number | ''>('');
  const [spO2, setSpO2] = useState<number | ''>('');
  const [note, setNote] = useState('');

  const openAdd = () => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('new_vs_records');
    setDatetime(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    setPatientName('');
    setBirthYear('');
    setRoom('');
    setBloodPressure('');
    setPulse('');
    setTemperature('');
    setSpO2('');
    setNote('');
    setShowModal(true);
  };

  const openEdit = (r: NewVitalSignRecord) => {
    setEditing(r);
    draftIdRef.current = r.id;
    setDatetime(r.datetime ? r.datetime.slice(0, 16) : format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    setPatientName(r.patientName || '');
    setBirthYear(r.birthYear || '');
    setRoom(r.room || '');
    setBloodPressure(r.bloodPressure || '');
    setPulse(r.pulse ?? '');
    setTemperature(r.temperature ?? '');
    setSpO2(r.spO2 ?? '');
    setNote(r.note || '');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patientName.trim()) return;
    await runWithLock(async () => {
      setSaving(true);
      try {
        const y = parseInt(birthYear.trim(), 10);
        const curY = new Date().getFullYear();
        const computedAge =
          !isNaN(y) && y >= 1900 && y <= curY ? String(curY - y) : editing?.age;

        const targetId = editing ? editing.id : draftIdRef.current || createDraftDocId('new_vs_records');
        draftIdRef.current = targetId;

        const record: NewVitalSignRecord = {
          id: targetId,
          patientName: patientName.trim(),
          room: room.trim(),
          datetime,
          bloodPressure: bloodPressure.trim(),
          pulse,
          temperature,
          spO2,
          note: note.trim(),
          birthYear: birthYear.trim() || undefined,
          age: computedAge,
        };
        await saveNewVitalRecord(record);
        showToast(editing ? 'Đã cập nhật.' : `Đã lưu bệnh nhân mới ${record.patientName}.`);
        setShowModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu dữ liệu.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleDelete = (r: NewVitalSignRecord) => {
    confirmDelete({
      title: 'Xóa bản ghi DHST mới?',
      description: `Bản ghi sinh hiệu của “${r.patientName}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        try {
          await deleteNewVitalRecord(r.id);
          showToast('Đã xóa bản ghi DHST mới.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa bản ghi.', 'error');
        }
      },
    });
  };

  const {
    groupedByDate,
    totalVisibleCount,
    remainingOlderPatients,
    remainingOlderDays,
  } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const todayKey = getClinicalDayWindow(now).key;

    if (q) {
      const matched = newVitals.filter(
        (r) =>
          r.patientName?.toLowerCase().includes(q) ||
          r.room?.toLowerCase().includes(q) ||
          r.birthYear?.includes(q) ||
          r.note?.toLowerCase().includes(q)
      );
      const groups: Record<string, NewVitalSignRecord[]> = {};
      matched.forEach((r) => {
        const dateKey = getClinicalDayKey(r.datetime);
        if (!groups[dateKey]) groups[dateKey] = [];
        groups[dateKey].push(r);
      });
      return {
        groupedByDate: Object.entries(groups).sort(([a], [b]) => b.localeCompare(a)),
        totalVisibleCount: matched.length,
        remainingOlderPatients: 0,
        remainingOlderDays: 0,
      };
    }

    const todayRecords = newVitals.filter((r) => isInClinicalDay(r.datetime, now));
    const olderGroupsMap: Record<string, NewVitalSignRecord[]> = {};
    newVitals.forEach((r) => {
      if (isInClinicalDay(r.datetime, now)) return;
      const dateKey = getClinicalDayKey(r.datetime);
      if (!olderGroupsMap[dateKey]) olderGroupsMap[dateKey] = [];
      olderGroupsMap[dateKey].push(r);
    });

    const olderEntries = Object.entries(olderGroupsMap).sort(([a], [b]) => b.localeCompare(a));
    const visibleOlder = olderEntries.slice(0, extraDaysShown);
    const hiddenOlder = olderEntries.slice(extraDaysShown);

    const visibleEntries: [string, NewVitalSignRecord[]][] = [];
    if (todayRecords.length > 0) {
      visibleEntries.push([todayKey, todayRecords]);
    }
    visibleEntries.push(...visibleOlder);

    return {
      groupedByDate: visibleEntries,
      totalVisibleCount: visibleEntries.reduce((sum, [, items]) => sum + items.length, 0),
      remainingOlderPatients: hiddenOlder.reduce((sum, [, items]) => sum + items.length, 0),
      remainingOlderDays: hiddenOlder.length,
    };
  }, [newVitals, search, extraDaysShown]);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          DHST mới & BN mới
        </h2>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsNewPatientsOpen(true)}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#DFD8FA] dark:border-violet-800/70 bg-[#F4F1FF] dark:bg-violet-950/40 hover:bg-[#EAE3FF] dark:hover:bg-violet-900/50 text-violet-800 dark:text-violet-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Users className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            <span>DS bệnh nhân mới</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Nhập mới</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-3 bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên, năm sinh, phòng, ghi chú..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap pr-1">
          {totalVisibleCount} BN
        </span>
      </div>

      {/* Grouped Patient List */}
      {groupedByDate.length === 0 ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {search.trim() ? 'Không tìm thấy dữ liệu phù hợp' : 'Chưa có bệnh nhân mới trong ngày'}
          </p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-3 h-9 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Nhập mới</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([dateKey, items]) => {
            const parsedDate = parseISO(dateKey);
            const dateLabel = !isNaN(parsedDate.getTime())
              ? `07:00 ${format(parsedDate, 'dd/MM')} – 07:00 ${format(addDays(parsedDate, 1), 'dd/MM/yyyy')}`
              : dateKey;

            return (
              <section
                key={dateKey}
                className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl overflow-hidden"
              >
                <div className="px-5 py-3 border-b border-[#EAE6F6] dark:border-[#242640] bg-[#F7F4FF] dark:bg-slate-950/40 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                    {dateLabel}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {items.length} bệnh nhân
                  </span>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {items.map((r) => {
                    const dt = r.datetime ? parseISO(r.datetime) : null;
                    const timeStr = dt && !isNaN(dt.getTime()) ? format(dt, 'HH:mm') : '—';
                    const issue = evaluateVitalIssues({
                      bloodPressure: r.bloodPressure,
                      pulse: r.pulse,
                      temperature: r.temperature,
                      spo2: r.spO2,
                    });
                    const sev = getVitalSeverities(r);

                    const tileClass = (
                      severity: VitalSeverity,
                      normalClass: string
                    ) => {
                      if (severity === 'critical') {
                        return 'bg-red-50/90 dark:bg-red-950/45 border-red-200 dark:border-red-800/70 text-red-700 dark:text-red-300';
                      }
                      if (severity === 'warning') {
                        return 'bg-amber-50/90 dark:bg-amber-950/45 border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-300';
                      }
                      return normalClass;
                    };

                    const hasPulse = r.pulse !== '' && r.pulse !== undefined;
                    const hasTemp = r.temperature !== '' && r.temperature !== undefined;
                    const hasSpo2 = r.spO2 !== '' && r.spO2 !== undefined;

                    return (
                      <div key={r.id} className="px-3.5 sm:px-5 py-3.5 sm:py-4 hover:bg-slate-50/50 dark:hover:bg-slate-800/20 transition-colors">
                        <div className="flex flex-col gap-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="font-mono text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 tabular-nums">
                                {timeStr}
                              </span>
                              <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                                {r.patientName}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {r.birthYear ? `${r.birthYear} · ` : r.age ? `${r.age}t · ` : ''}Phòng {r.room || '—'}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEdit(r)}
                                className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center transition-colors"
                                aria-label="Sửa"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(r)}
                                className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600 dark:hover:text-red-400 inline-flex items-center justify-center transition-colors"
                                aria-label="Xóa"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-4 gap-1.5 sm:gap-2.5 max-w-2xl">
                            <div
                              className={`min-w-0 rounded-xl border px-1.5 py-1.5 sm:px-3 sm:py-2 ${tileClass(
                                sev.bp,
                                'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200/60 dark:border-indigo-900/50 text-indigo-950 dark:text-indigo-100'
                              )}`}
                            >
                              <div className="text-[10px] sm:text-[11px] font-semibold opacity-75 whitespace-nowrap">
                                Huyết áp
                              </div>
                              <div className="mt-0.5 font-mono text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap">
                                {r.bloodPressure || <span className="opacity-40 font-normal">—</span>}
                              </div>
                            </div>

                            <div
                              className={`min-w-0 rounded-xl border px-1.5 py-1.5 sm:px-3 sm:py-2 ${tileClass(
                                sev.pulse,
                                'bg-rose-50/70 dark:bg-rose-950/25 border-rose-200/60 dark:border-rose-900/50 text-rose-950 dark:text-rose-100'
                              )}`}
                            >
                              <div className="text-[10px] sm:text-[11px] font-semibold opacity-75 whitespace-nowrap">
                                Mạch
                              </div>
                              <div className="mt-0.5 font-mono text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap">
                                {hasPulse ? (
                                  <>
                                    {r.pulse}
                                    <span className="text-[10px] font-normal opacity-75 ml-0.5">l/p</span>
                                  </>
                                ) : (
                                  <span className="opacity-40 font-normal">—</span>
                                )}
                              </div>
                            </div>

                            <div
                              className={`min-w-0 rounded-xl border px-1.5 py-1.5 sm:px-3 sm:py-2 ${tileClass(
                                sev.temp,
                                'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200/60 dark:border-amber-900/50 text-amber-950 dark:text-amber-100'
                              )}`}
                            >
                              <div className="text-[10px] sm:text-[11px] font-semibold opacity-75 whitespace-nowrap">
                                Nhiệt độ
                              </div>
                              <div className="mt-0.5 font-mono text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap">
                                {hasTemp ? (
                                  <>
                                    {r.temperature}
                                    <span className="text-[10px] font-normal opacity-75">°C</span>
                                  </>
                                ) : (
                                  <span className="opacity-40 font-normal">—</span>
                                )}
                              </div>
                            </div>

                            <div
                              className={`min-w-0 rounded-xl border px-1.5 py-1.5 sm:px-3 sm:py-2 ${tileClass(
                                sev.spo2,
                                'bg-emerald-50/75 dark:bg-emerald-950/30 border-emerald-200/70 dark:border-emerald-900/50 text-emerald-950 dark:text-emerald-100'
                              )}`}
                            >
                              <div className="text-[10px] sm:text-[11px] font-semibold opacity-75 whitespace-nowrap">
                                SpO2
                              </div>
                              <div className="mt-0.5 font-mono text-xs sm:text-sm font-bold tabular-nums whitespace-nowrap">
                                {hasSpo2 ? (
                                  <>
                                    {r.spO2}
                                    <span className="text-[10px] font-normal opacity-75">%</span>
                                  </>
                                ) : (
                                  <span className="opacity-40 font-normal">—</span>
                                )}
                              </div>
                            </div>
                          </div>

                          {issue && (
                            <div
                              className={`text-xs font-semibold ${
                                issue.severity === 'critical'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              Cảnh báo: {issue.reasons.join(' · ')}
                            </div>
                          )}

                          {r.note && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                              Ghi chú: {r.note}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Bottom Load More / Collapse for older days */}
      {!search.trim() && (
        <LoadMoreDaysFooter
          remainingItems={remainingOlderPatients}
          remainingDays={remainingOlderDays}
          isExpanded={extraDaysShown > 0}
          collapseLabel="Thu gọn về trong ngày"
          itemUnit="BN"
          onLoadMore={() => setExtraDaysShown((prev) => prev + 5)}
          onCollapse={() => setExtraDaysShown(0)}
        />
      )}

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-xl max-h-[90dvh] bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3 sm:py-3.5 border-b border-[#EAE6F6] dark:border-[#242640] flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? 'Sửa DHST & BN mới' : 'Nhập DHST & BN mới'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-4 sm:p-5 overflow-y-auto overflow-x-hidden space-y-3.5 sm:space-y-4 flex-1 min-h-0 min-w-0">
                <div className="min-w-0">
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Thời điểm *
                  </label>
                  <DateTime24Input
                    required
                    value={datetime}
                    onChange={setDatetime}
                  />
                </div>

                <div className="grid grid-cols-12 gap-2.5 sm:gap-3 min-w-0">
                  <div className="col-span-12 sm:col-span-6 min-w-0">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Tên bệnh nhân *
                    </label>
                    <AutoExpandField
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Nguyễn Văn A"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-3 min-w-0">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Năm sinh
                    </label>
                    <input
                      type="number"
                      min={1900}
                      max={2030}
                      value={birthYear}
                      onChange={(e) => setBirthYear(e.target.value)}
                      placeholder="1958"
                      className="w-full min-w-0 h-9 sm:h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-3 min-w-0">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Phòng *
                    </label>
                    <AutoExpandField
                      required
                      value={room}
                      onChange={(e) => setRoom(e.target.value)}
                      placeholder="204"
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#EAE6F6] dark:border-[#242640] space-y-2.5 min-w-0">
                  <div className="text-[11px] sm:text-xs font-semibold text-violet-600 dark:text-violet-400">
                    Dấu hiệu sinh tồn
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 min-w-0">
                    <div className="min-w-0">
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Huyết áp (mmHg)
                      </label>
                      <AutoExpandField
                        value={bloodPressure}
                        onChange={(e) => setBloodPressure(e.target.value)}
                        placeholder="120/80"
                        className="w-full h-9 sm:h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Mạch (l/p)
                      </label>
                      <input
                        type="number"
                        value={pulse}
                        onChange={(e) => setPulse(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="80"
                        className="w-full min-w-0 h-9 sm:h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        Nhiệt độ (°C)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={temperature}
                        onChange={(e) =>
                          setTemperature(e.target.value === '' ? '' : Number(e.target.value))
                        }
                        placeholder="36.8"
                        className="w-full min-w-0 h-9 sm:h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                        SpO2 (%)
                      </label>
                      <input
                        type="number"
                        value={spO2}
                        onChange={(e) => setSpO2(e.target.value === '' ? '' : Number(e.target.value))}
                        placeholder="98"
                        className="w-full min-w-0 h-9 sm:h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                      />
                    </div>
                  </div>
                </div>

                <div className="min-w-0">
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ghi chú
                  </label>
                  <AutoExpandField
                    allowNewlines
                    collapsedRows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ghi chú thêm (nếu có)..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-[#EAE6F6] dark:border-[#242640] bg-white dark:bg-[#111325] flex justify-end gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-[#FAF8FF] dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
