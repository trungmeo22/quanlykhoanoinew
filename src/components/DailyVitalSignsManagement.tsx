import React, { useEffect, useMemo, useState } from 'react';
import { deleteDoc, doc, writeBatch } from 'firebase/firestore';
import { format, parseISO } from 'date-fns';
import { Plus, Search, Trash2, Edit2, X, Save, ImageDown, BedDouble } from 'lucide-react';
import { db } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { DailyVitalSign, PatientPrefill, PresentPatient } from '../types';
import { evaluateVitalIssues } from '../utils/clinicalAlerts';
import QuickPatientPicker from './QuickPatientPicker';
import { AutoExpandField } from './AutoExpandField';
import { Time24Input } from './Time24Input';
import { sliceByRecentDays } from '../utils/recentDaysPagination';
import LoadMoreDaysFooter from './LoadMoreDaysFooter';
import ImageExportModal from './ImageExportModal';
import { GeneratedExportImage, generateDailyVitalsPng } from '../utils/dailyExportImage';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

interface VitalRowForm {
  id?: string;
  presentPatientId?: string;
  patientName: string;
  room: string;
  pulse: string;
  bloodPressure: string;
  temperature: string;
  spo2: string;
  note: string;
}

const emptyRow = (): VitalRowForm => ({
  id: createDraftDocId('daily_vital_signs'),
  patientName: '',
  room: '',
  pulse: '',
  bloodPressure: '',
  temperature: '',
  spo2: '',
  note: '',
});

export default function DailyVitalSignsManagement() {
  const { dailyVitals, presentPatients, prefillPatient, clearPrefill } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [visibleDays, setVisibleDays] = useState(5);

  const [showModal, setShowModal] = useState(false);
  const [sessionDate, setSessionDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [sessionTime, setSessionTime] = useState(format(new Date(), 'HH:mm'));
  const [rows, setRows] = useState<VitalRowForm[]>(() => [emptyRow()]);
  const [selectedBatchRoom, setSelectedBatchRoom] = useState('');
  const [isRoomBatchMode, setIsRoomBatchMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportDate, setExportDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [exportSessionTime, setExportSessionTime] = useState<string>('ALL');
  const [exportImage, setExportImage] = useState<GeneratedExportImage | null>(null);
  const [exportLoading, setExportLoading] = useState(false);

  const roomGroups = useMemo(() => {
    const map = new Map<string, PresentPatient[]>();
    presentPatients
      .filter((p) => p.status === 'active')
      .forEach((p) => {
        const room = (p.room || '').trim();
        if (!room) return;
        const list = map.get(room) || [];
        list.push(p);
        map.set(room, list);
      });
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b, 'vi', { numeric: true }))
      .map(([room, patients]) => ({
        room,
        patients: [...patients].sort((a, b) =>
          (a.patientName || '').localeCompare(b.patientName || '', 'vi')
        ),
      }));
  }, [presentPatients]);

  const rowHasMeasurement = (r: VitalRowForm) =>
    Boolean(
      r.bloodPressure.trim() ||
        r.pulse.trim() ||
        r.temperature.trim() ||
        r.spo2.trim() ||
        r.note.trim()
    );

  const readyToSaveCount = useMemo(
    () =>
      rows.filter((r) => {
        if (!r.patientName.trim()) return false;
        return isRoomBatchMode ? rowHasMeasurement(r) : true;
      }).length,
    [rows, isRoomBatchMode]
  );

  useEffect(() => {
    if (prefillPatient) {
      setSessionDate(format(new Date(), 'yyyy-MM-dd'));
      setSessionTime(format(new Date(), 'HH:mm'));
      setSelectedBatchRoom('');
      setIsRoomBatchMode(false);
      setRows([
        {
          id: createDraftDocId('daily_vital_signs'),
          presentPatientId: prefillPatient.sourceId,
          patientName: prefillPatient.patientName || '',
          room: prefillPatient.room || '',
          pulse: prefillPatient.pulse || '',
          bloodPressure: prefillPatient.bloodPressure || '',
          temperature: prefillPatient.temperature || '',
          spo2: prefillPatient.spo2 || '',
          note: '',
        },
      ]);
      setShowModal(true);
      clearPrefill();
    }
  }, [prefillPatient, clearPrefill]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dailyVitals.filter((v) => {
      if (dateFilter && v.date !== dateFilter) return false;
      if (!q) return true;
      return (
        v.patientName?.toLowerCase().includes(q) ||
        v.room?.toLowerCase().includes(q) ||
        v.note?.toLowerCase().includes(q)
      );
    });
  }, [dailyVitals, search, dateFilter]);

  const groupedSessions = useMemo(() => {
    const map: Record<string, DailyVitalSign[]> = {};
    filtered.forEach((r) => {
      const key = `${r.date}|${r.time}`;
      if (!map[key]) map[key] = [];
      map[key].push(r);
    });
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
  }, [filtered]);

  const isRecentMode = !search.trim() && !dateFilter;
  const recentSlice = useMemo(
    () =>
      sliceByRecentDays(
        groupedSessions,
        ([key]) => key.split('|')[0] || '',
        visibleDays
      ),
    [groupedSessions, visibleDays]
  );
  const displayedSessions = isRecentMode ? recentSlice.visibleItems : groupedSessions;

  const exportDaySessions = useMemo(() => {
    const map: Record<string, DailyVitalSign[]> = {};
    dailyVitals.forEach((v) => {
      if (v.date !== exportDate) return;
      const t = v.time || '—';
      if (!map[t]) map[t] = [];
      map[t].push(v);
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([time, items]) => ({ time, items }));
  }, [dailyVitals, exportDate]);

  const selectedExportSessions = useMemo(() => {
    if (exportSessionTime === 'ALL') return exportDaySessions;
    return exportDaySessions.filter((s) => s.time === exportSessionTime);
  }, [exportDaySessions, exportSessionTime]);

  useEffect(() => {
    if (
      exportSessionTime !== 'ALL' &&
      !exportDaySessions.some((s) => s.time === exportSessionTime)
    ) {
      setExportSessionTime('ALL');
    }
  }, [exportDaySessions, exportSessionTime]);

  useEffect(() => {
    if (!showExportModal) return;
    let cancelled = false;
    setExportLoading(true);
    generateDailyVitalsPng({
      date: exportDate,
      sessions: selectedExportSessions,
    })
      .then((res) => {
        if (!cancelled) {
          setExportImage(res);
          setExportLoading(false);
        }
      })
      .catch((err) => {
        console.error('Export daily vitals PNG error:', err);
        if (!cancelled) {
          setExportImage(null);
          setExportLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showExportModal, exportDate, selectedExportSessions]);

  const openExportModal = (targetDate?: string, targetTime = 'ALL') => {
    setExportDate(targetDate || dateFilter || format(new Date(), 'yyyy-MM-dd'));
    setExportSessionTime(targetTime);
    setShowExportModal(true);
  };

  const exportDisplayDate = useMemo(() => {
    const parsed = parseISO(exportDate);
    return !isNaN(parsed.getTime()) ? format(parsed, 'dd/MM/yyyy') : exportDate;
  }, [exportDate]);

  const exportTotalCount = useMemo(
    () => selectedExportSessions.reduce((sum, s) => sum + s.items.length, 0),
    [selectedExportSessions]
  );

  const loadRoomIntoBatch = (roomName: string) => {
    const group = roomGroups.find((g) => g.room === roomName);
    if (!group) return;
    setSelectedBatchRoom(roomName);
    setIsRoomBatchMode(true);
    setRows(
      group.patients.map((p) => ({
        id: createDraftDocId('daily_vital_signs'),
        presentPatientId: p.id,
        patientName: p.patientName || '',
        room: p.room || roomName,
        pulse: '',
        bloodPressure: '',
        temperature: '',
        spo2: '',
        note: '',
      }))
    );
  };

  const openNewSession = () => {
    setSessionDate(format(new Date(), 'yyyy-MM-dd'));
    setSessionTime(format(new Date(), 'HH:mm'));
    setSelectedBatchRoom('');
    setIsRoomBatchMode(false);
    setRows([emptyRow()]);
    setShowModal(true);
  };

  const openRoomBatchSession = (roomName?: string) => {
    setSessionDate(format(new Date(), 'yyyy-MM-dd'));
    setSessionTime(format(new Date(), 'HH:mm'));
    const targetRoom = roomName || roomGroups[0]?.room || '';
    if (targetRoom) {
      loadRoomIntoBatch(targetRoom);
    } else {
      setSelectedBatchRoom('');
      setIsRoomBatchMode(false);
      setRows([emptyRow()]);
    }
    setShowModal(true);
  };

  const openEditSession = (date: string, time: string, items: DailyVitalSign[]) => {
    setSessionDate(date);
    setSessionTime(time);
    setSelectedBatchRoom('');
    setIsRoomBatchMode(false);
    setRows(
      items.map((i) => ({
        id: i.id,
        presentPatientId: i.presentPatientId,
        patientName: i.patientName || '',
        room: i.room || '',
        pulse: i.pulse || '',
        bloodPressure: i.bloodPressure || '',
        temperature: i.temperature || '',
        spo2: i.spo2 || '',
        note: i.note || '',
      }))
    );
    setShowModal(true);
  };

  const handlePickNewPatient = (p: PatientPrefill) => {
    setRows((prev) => {
      const firstEmptyIdx = prev.findIndex((r) => !r.patientName.trim());
      if (firstEmptyIdx >= 0) {
        const copy = [...prev];
        copy[firstEmptyIdx] = {
          id: copy[firstEmptyIdx].id || createDraftDocId('daily_vital_signs'),
          presentPatientId: p.sourceId,
          patientName: p.patientName || '',
          room: p.room || '',
          pulse: '',
          bloodPressure: '',
          temperature: '',
          spo2: '',
          note: '',
        };
        return copy;
      }
      return [
        ...prev,
        {
          id: createDraftDocId('daily_vital_signs'),
          presentPatientId: p.sourceId,
          patientName: p.patientName || '',
          room: p.room || '',
          pulse: '',
          bloodPressure: '',
          temperature: '',
          spo2: '',
          note: '',
        },
      ];
    });
  };

  const updateRow = (idx: number, field: keyof VitalRowForm, value: string) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = rows.filter((r) => {
      if (!r.patientName.trim()) return false;
      return isRoomBatchMode ? rowHasMeasurement(r) : true;
    });
    if (valid.length === 0) {
      showToast(
        isRoomBatchMode
          ? 'Nhập ít nhất 1 chỉ số sinh hiệu để lưu.'
          : 'Vui lòng nhập tên ít nhất 1 bệnh nhân.',
        'error'
      );
      return;
    }

    await runWithLock(async () => {
      const rowsWithIds = rows.map((r) =>
        r.patientName.trim() ? { ...r, id: r.id || createDraftDocId('daily_vital_signs') } : r
      );
      setRows(rowsWithIds);
      const toSave = rowsWithIds.filter((r) => {
        if (!r.patientName.trim()) return false;
        return isRoomBatchMode ? rowHasMeasurement(r) : true;
      });

      setSaving(true);
      try {
        const batch = writeBatch(db);
        const isoTs = `${sessionDate}T${sessionTime}:00`;
        toSave.forEach((r) => {
          const docId = r.id || createDraftDocId('daily_vital_signs');
          const ref = doc(db, 'daily_vital_signs', docId);
          batch.set(
            ref,
            {
              ...(r.presentPatientId ? { presentPatientId: r.presentPatientId } : {}),
              patientName: r.patientName.trim(),
              room: r.room.trim(),
              pulse: r.pulse.trim(),
              bloodPressure: r.bloodPressure.trim(),
              temperature: r.temperature.trim(),
              spo2: r.spo2.trim(),
              note: r.note.trim(),
              time: sessionTime,
              date: sessionDate,
              timestamp: isoTs,
            },
            { merge: true }
          );
        });
        await batch.commit();
        showToast(
          selectedBatchRoom
            ? `Đã lưu ${toSave.length} BN phòng ${selectedBatchRoom} (${sessionTime}).`
            : `Đã lưu ${toSave.length} bản ghi sinh hiệu (${sessionTime}).`
        );
        setShowModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu sinh hiệu hằng ngày.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleDelete = (v: DailyVitalSign, sessionLabel: string) => {
    confirmDelete({
      title: 'Xóa bản ghi sinh hiệu?',
      description: `Sinh hiệu của “${v.patientName}” (${sessionLabel}) sẽ bị xóa. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'daily_vital_signs', v.id));
          showToast('Đã xóa bản ghi sinh hiệu.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa bản ghi.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Sinh hiệu hằng ngày
        </h2>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {roomGroups.length > 0 && (
            <button
              type="button"
              onClick={() => openRoomBatchSession()}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#DFD8FA] dark:border-violet-800 bg-white dark:bg-[#111325] hover:border-violet-400 text-violet-700 dark:text-violet-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <BedDouble className="w-4 h-4" />
              <span>Nhập theo phòng</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openExportModal()}
            className="min-h-[42px] px-3.5 rounded-xl border border-[#DFD8FA] dark:border-violet-800 bg-[#F4F1FF] dark:bg-violet-950/40 hover:bg-[#EAE3FF] dark:hover:bg-violet-950/60 text-violet-700 dark:text-violet-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <ImageDown className="w-4 h-4" />
            <span>Xuất ảnh trong ngày</span>
          </button>

          <button
            type="button"
            onClick={openNewSession}
            className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nhập cữ sinh hiệu</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên bệnh nhân, số phòng..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => {
              setDateFilter(e.target.value);
              setVisibleDays(5);
            }}
            className="h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
          {dateFilter && (
            <button
              type="button"
              onClick={() => {
                setDateFilter('');
                setVisibleDays(5);
              }}
              className="h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 text-xs font-semibold text-violet-600 dark:text-violet-400 hover:border-violet-500 whitespace-nowrap transition-colors"
            >
              5 ngày gần nhất
            </button>
          )}
        </div>
      </div>

      {/* Session Tables */}
      {displayedSessions.length === 0 ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có dữ liệu</p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedSessions.map(([key, items]) => {
            const [d, t] = key.split('|');
            const parsed = parseISO(d);
            const dateStr = !isNaN(parsed.getTime()) ? format(parsed, 'dd/MM/yyyy') : d;

            return (
              <section
                key={key}
                className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl overflow-hidden"
              >
                <div className="px-5 py-3 border-b border-[#EAE6F6] dark:border-[#242640] bg-[#F7F4FF] dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="font-mono text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                    Cữ {t} · Ngày {dateStr} ({items.length} BN)
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openExportModal(d, t)}
                      className="h-8 px-2.5 rounded-lg border border-[#DFD8FA] dark:border-violet-800 bg-white dark:bg-slate-900 text-xs font-medium text-violet-700 dark:text-violet-300 hover:border-violet-500 inline-flex items-center gap-1"
                    >
                      <ImageDown className="w-3.5 h-3.5" />
                      <span>Xuất ảnh</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditSession(d, t, items)}
                      className="h-8 px-2.5 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500 inline-flex items-center gap-1"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>Sửa cữ đo</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-slate-400">
                        <th className="py-2.5 px-5">Bệnh nhân</th>
                        <th className="py-2.5 px-3">Phòng</th>
                        <th className="py-2.5 px-3 text-right">Huyết áp</th>
                        <th className="py-2.5 px-3 text-right">Mạch</th>
                        <th className="py-2.5 px-3 text-right">Nhiệt độ</th>
                        <th className="py-2.5 px-3 text-right">SpO2</th>
                        <th className="py-2.5 px-4">Ghi chú</th>
                        <th className="py-2.5 px-4 text-right">Xóa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                      {items.map((v) => {
                        const issue = evaluateVitalIssues(v);
                        return (
                          <tr
                            key={v.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                          >
                            <td className="py-3 px-5">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {v.patientName}
                              </div>
                              {issue && (
                                <div
                                  className={`text-xs font-medium mt-0.5 ${
                                    issue.severity === 'critical'
                                      ? 'text-red-600 dark:text-red-400'
                                      : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  {issue.reasons.join(' · ')}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                              {v.room || '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums text-slate-900 dark:text-slate-100">
                              {v.bloodPressure || '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums text-slate-900 dark:text-slate-100">
                              {v.pulse || '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums text-slate-900 dark:text-slate-100">
                              {v.temperature ? `${v.temperature}°` : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-xs sm:text-sm tabular-nums text-slate-900 dark:text-slate-100">
                              {v.spo2 ? `${v.spo2}%` : '—'}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-500 dark:text-slate-400 max-w-xs truncate">
                              {v.note || '—'}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleDelete(v, `Cữ ${t} · ${dateStr}`)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                                aria-label="Xóa dòng"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {isRecentMode && (
        <LoadMoreDaysFooter
          remainingItems={recentSlice.remainingItemsCount}
          remainingDays={recentSlice.remainingDatesCount}
          isExpanded={visibleDays > 5}
          itemUnit="cữ đo"
          onLoadMore={() => setVisibleDays((d) => d + 5)}
          onCollapse={() => setVisibleDays(5)}
        />
      )}

      {/* Batch Session Form Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-3xl max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                Nhập cữ sinh hiệu hằng ngày
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Ngày đo
                    </label>
                    <input
                      type="date"
                      required
                      value={sessionDate}
                      onChange={(e) => setSessionDate(e.target.value)}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Giờ đo
                    </label>
                    <Time24Input
                      value={sessionTime}
                      onChange={setSessionTime}
                      ariaLabel="Giờ đo dấu hiệu sinh tồn (24 giờ)"
                    />
                  </div>
                </div>

                {roomGroups.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400">
                        Nạp nhanh toàn bộ BN theo phòng
                      </span>
                      {selectedBatchRoom && (
                        <span className="text-[11px] font-medium text-violet-600 dark:text-violet-400">
                          Tự bỏ qua dòng chưa nhập số đo
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {roomGroups.map((group) => {
                        const active = selectedBatchRoom === group.room;
                        return (
                          <button
                            key={group.room}
                            type="button"
                            onClick={() => loadRoomIntoBatch(group.room)}
                            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                              active
                                ? 'bg-violet-600 text-white border-violet-600'
                                : 'bg-[#FAF8FF] dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-[#E5E0F5] dark:border-slate-700 hover:border-violet-400'
                            }`}
                          >
                            P.{group.room} ({group.patients.length})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!isRoomBatchMode && (
                  <QuickPatientPicker
                    source="present"
                    label="Chọn từ bệnh nhân hiện diện"
                    onSelect={handlePickNewPatient}
                  />
                )}

                <div className="space-y-2.5">
                  {rows.map((r, idx) => {
                    const filled = rowHasMeasurement(r);
                    return (
                      <div
                        key={r.id || idx}
                        className={`p-2.5 sm:p-3.5 rounded-xl border space-y-2 transition-colors ${
                          isRoomBatchMode && filled
                            ? 'border-violet-300 dark:border-violet-700 bg-[#F7F4FF] dark:bg-violet-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          {isRoomBatchMode ? (
                            <div className="min-w-0 flex items-baseline gap-2">
                              <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                {r.patientName}
                              </span>
                              <span className="text-xs font-mono text-violet-600 dark:text-violet-400 shrink-0">
                                P.{r.room}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs font-semibold text-slate-500">
                              Bệnh nhân #{idx + 1}
                            </span>
                          )}
                          {rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-xs text-red-600 hover:underline shrink-0"
                            >
                              Bỏ qua
                            </button>
                          )}
                        </div>

                        {!isRoomBatchMode && (
                          <div className="grid grid-cols-12 gap-2">
                            <AutoExpandField
                              required
                              value={r.patientName}
                              onChange={(e) => updateRow(idx, 'patientName', e.target.value)}
                              placeholder="Họ tên bệnh nhân *"
                              className="col-span-8 h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100"
                            />
                            <AutoExpandField
                              value={r.room}
                              onChange={(e) => updateRow(idx, 'room', e.target.value)}
                              placeholder="Phòng"
                              className="col-span-4 h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                            />
                          </div>
                        )}

                        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                          <label className="space-y-0.5">
                            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                              HA
                            </span>
                            <input
                              type="text"
                              value={r.bloodPressure}
                              onChange={(e) => updateRow(idx, 'bloodPressure', e.target.value)}
                              placeholder="120/80"
                              className="w-full h-10 px-2 sm:px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                              Mạch
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={r.pulse}
                              onChange={(e) => updateRow(idx, 'pulse', e.target.value)}
                              placeholder="80"
                              className="w-full h-10 px-2 sm:px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                              Nhiệt
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={r.temperature}
                              onChange={(e) => updateRow(idx, 'temperature', e.target.value)}
                              placeholder="37"
                              className="w-full h-10 px-2 sm:px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                            />
                          </label>
                          <label className="space-y-0.5">
                            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                              SpO2
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={r.spo2}
                              onChange={(e) => updateRow(idx, 'spo2', e.target.value)}
                              placeholder="98"
                              className="w-full h-10 px-2 sm:px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                            />
                          </label>
                        </div>

                        <AutoExpandField
                          allowNewlines
                          value={r.note}
                          onChange={(e) => updateRow(idx, 'note', e.target.value)}
                          placeholder="Ghi chú (nếu có)"
                          className="w-full h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsRoomBatchMode(false);
                    setRows((prev) => [...prev, emptyRow()]);
                  }}
                  className="w-full h-9 sm:h-10 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-400 inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm bệnh nhân vào cữ đo</span>
                </button>
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving || (isRoomBatchMode && readyToSaveCount === 0)}
                  className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {saving
                      ? 'Đang lưu...'
                      : readyToSaveCount > 0
                        ? `Lưu cữ đo (${readyToSaveCount} BN)`
                        : 'Lưu cữ đo'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ImageExportModal
        open={showExportModal}
        title="Xuất ảnh dấu hiệu sinh tồn trong ngày"
        subtitle={
          exportTotalCount > 0
            ? `Ngày ${exportDisplayDate} · ${selectedExportSessions.length} cữ đo · ${exportTotalCount} lượt đo`
            : `Ngày ${exportDisplayDate}`
        }
        loading={exportLoading}
        emptyMessage={`Chưa có kết quả dấu hiệu sinh tồn trong ngày ${exportDisplayDate}.`}
        image={exportImage}
        onClose={() => setShowExportModal(false)}
        controls={
          <>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>Ngày</span>
              <input
                type="date"
                value={exportDate}
                onChange={(e) => {
                  setExportDate(e.target.value);
                  setExportSessionTime('ALL');
                }}
                className="h-9 px-2.5 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
            </label>

            {exportDaySessions.length > 0 && (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                <span>Cữ đo</span>
                <select
                  value={exportSessionTime}
                  onChange={(e) => setExportSessionTime(e.target.value)}
                  className="h-9 px-2.5 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                >
                  <option value="ALL">
                    Tất cả cữ trong ngày ({exportDaySessions.length})
                  </option>
                  {exportDaySessions.map((s) => (
                    <option key={s.time} value={s.time}>
                      Cữ {s.time} ({s.items.length} BN)
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        }
      />
    </div>
  );
}
