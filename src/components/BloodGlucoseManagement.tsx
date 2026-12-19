import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, deleteDoc, doc, getDocs, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { format, parseISO } from 'date-fns';
import { Plus, Search, ChevronRight, Edit2, Trash2, X, ImageDown, ListChecks, Save } from 'lucide-react';
import { db } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { BGPatient, BGRecord, PatientPrefill } from '../types';
import {
  BG_SLOTS,
  BGSlotId,
  formatInsulinCompact,
  getBGLevel,
  getBGLevelClasses,
  mapRecordToSlot,
} from '../utils/bloodGlucoseHelpers';
import QuickPatientPicker from './QuickPatientPicker';
import PatientNameAutocomplete from './PatientNameAutocomplete';
import BloodGlucoseDetail from './BloodGlucoseDetail';
import { AutoExpandField } from './AutoExpandField';
import ImageExportModal from './ImageExportModal';
import {
  DailyBloodGlucoseRowInput,
  GeneratedExportImage,
  generateDailyBloodGlucosePng,
} from '../utils/dailyExportImage';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

export default function BloodGlucoseManagement() {
  const { bgPatients, bgRecordsToday, prefillPatient, clearPrefill } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [selectedPatient, setSelectedPatient] = useState<BGPatient | null>(null);
  const [search, setSearch] = useState('');
  const [slotFilter, setSlotFilter] = useState<string>('ALL');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<BGPatient | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');

  const [name, setName] = useState('');
  const [room, setRoom] = useState('');
  const [doctor, setDoctor] = useState('');

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportDate, setExportDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [exportOnlyMeasured, setExportOnlyMeasured] = useState(true);
  const [exportRemoteRecords, setExportRemoteRecords] = useState<BGRecord[]>([]);
  const [exportFetching, setExportFetching] = useState(false);
  const [exportImage, setExportImage] = useState<GeneratedExportImage | null>(null);
  const [exportGenerating, setExportGenerating] = useState(false);

  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchDate, setBatchDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [batchSlot, setBatchSlot] = useState<Exclude<BGSlotId, 'other'>>('06:00');
  const [batchRows, setBatchRows] = useState<
    {
      patientId: string;
      patientName: string;
      room: string;
      existingId?: string;
      testResult: string;
      insulinType: string;
      dose: string;
      note: string;
    }[]
  >([]);
  const [batchSaving, setBatchSaving] = useState(false);
  const batchLock = useSubmitLock();

  const applyPrefill = (p: PatientPrefill) => {
    setName(p.patientName || '');
    setRoom(p.room || '');
    setDoctor(p.doctor || '');
  };

  useEffect(() => {
    if (prefillPatient) {
      setEditing(null);
      draftIdRef.current = createDraftDocId('bg_patients');
      setName(prefillPatient.patientName || '');
      setRoom(prefillPatient.room || '');
      setDoctor(prefillPatient.doctor || '');
      setShowModal(true);
      clearPrefill();
    }
  }, [prefillPatient, clearPrefill]);

  const { recordsByPatientSlot, otherByPatient } = useMemo(() => {
    const map: Record<string, Partial<Record<BGSlotId, BGRecord>>> = {};
    const otherMap: Record<string, BGRecord[]> = {};
    bgRecordsToday.forEach((r) => {
      const slot = mapRecordToSlot(r);
      if (slot === 'other') {
        if (!otherMap[r.patientId]) otherMap[r.patientId] = [];
        otherMap[r.patientId].push(r);
      } else {
        if (!map[r.patientId]) map[r.patientId] = {};
        map[r.patientId][slot] = r;
      }
    });
    Object.values(otherMap).forEach((arr) =>
      arr.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
    );
    return { recordsByPatientSlot: map, otherByPatient: otherMap };
  }, [bgRecordsToday]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bgPatients.filter((p) => {
      if (q) {
        const hit =
          p.name?.toLowerCase().includes(q) ||
          p.room?.toLowerCase().includes(q) ||
          p.doctor?.toLowerCase().includes(q);
        if (!hit) return false;
      }
      if (slotFilter === 'other') {
        return Boolean(otherByPatient[p.id] && otherByPatient[p.id].length > 0);
      }
      if (slotFilter !== 'ALL') {
        const slotMap = recordsByPatientSlot[p.id];
        return Boolean(slotMap && slotMap[slotFilter as BGSlotId]);
      }
      return true;
    });
  }, [bgPatients, recordsByPatientSlot, otherByPatient, search, slotFilter]);

  const todayStr = format(new Date(), 'yyyy-MM-dd');

  useEffect(() => {
    if (!showExportModal) return;
    if (exportDate === todayStr) {
      setExportFetching(false);
      return;
    }
    let cancelled = false;
    setExportFetching(true);
    getDocs(query(collection(db, 'bg_records'), where('date', '==', exportDate)))
      .then((snap) => {
        if (!cancelled) {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as BGRecord));
          setExportRemoteRecords(list);
          setExportFetching(false);
        }
      })
      .catch((err) => {
        console.error('Fetch BG records for export error:', err);
        if (!cancelled) {
          setExportRemoteRecords([]);
          setExportFetching(false);
          showToast('Không thể tải kết quả đường huyết ngày đã chọn.', 'error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showExportModal, exportDate, todayStr, showToast]);

  const exportSourceRecords = exportDate === todayStr ? bgRecordsToday : exportRemoteRecords;

  const exportPrepared = useMemo(() => {
    const slotMap: Record<string, Partial<Record<BGSlotId, BGRecord>>> = {};
    const otherMap: Record<string, BGRecord[]> = {};
    exportSourceRecords.forEach((r) => {
      const slot = mapRecordToSlot(r);
      if (slot === 'other') {
        if (!otherMap[r.patientId]) otherMap[r.patientId] = [];
        otherMap[r.patientId].push(r);
      } else {
        if (!slotMap[r.patientId]) slotMap[r.patientId] = {};
        slotMap[r.patientId][slot] = r;
      }
    });
    Object.values(otherMap).forEach((arr) =>
      arr.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
    );

    const allRows: DailyBloodGlucoseRowInput[] = bgPatients.map((patient) => ({
      patient,
      slots: slotMap[patient.id] || {},
      otherRecords: otherMap[patient.id] || [],
    }));

    const rows = exportOnlyMeasured
      ? allRows.filter(
          (row) => Object.keys(row.slots).length > 0 || row.otherRecords.length > 0
        )
      : allRows;

    const totalMeasurements = rows.reduce(
      (sum, row) => sum + Object.keys(row.slots).length + row.otherRecords.length,
      0
    );

    return { rows, totalMeasurements };
  }, [bgPatients, exportSourceRecords, exportOnlyMeasured]);

  useEffect(() => {
    if (!showExportModal || exportFetching) return;
    let cancelled = false;
    setExportGenerating(true);
    generateDailyBloodGlucosePng({
      date: exportDate,
      rows: exportPrepared.rows,
      totalMeasurements: exportPrepared.totalMeasurements,
    })
      .then((res) => {
        if (!cancelled) {
          setExportImage(res);
          setExportGenerating(false);
        }
      })
      .catch((err) => {
        console.error('Export daily BG PNG error:', err);
        if (!cancelled) {
          setExportImage(null);
          setExportGenerating(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [showExportModal, exportFetching, exportDate, exportPrepared]);

  const exportDisplayDate = useMemo(() => {
    const parsed = parseISO(exportDate);
    return !isNaN(parsed.getTime()) ? format(parsed, 'dd/MM/yyyy') : exportDate;
  }, [exportDate]);

  const openExportModal = () => {
    setExportDate(format(new Date(), 'yyyy-MM-dd'));
    setShowExportModal(true);
  };

  const getDefaultSlotByHour = (): Exclude<BGSlotId, 'other'> => {
    const h = new Date().getHours();
    if (h < 9) return '06:00';
    if (h < 14) return '11:00';
    if (h < 19) return '17:00';
    return '21:00';
  };

  const populateBatchRows = (slot: Exclude<BGSlotId, 'other'>, dateStr: string) => {
    const todayKey = format(new Date(), 'yyyy-MM-dd');
    const isToday = dateStr === todayKey;
    const sorted = [...bgPatients].sort((a, b) => {
      const rCmp = (a.room || '').localeCompare(b.room || '', 'vi', { numeric: true });
      if (rCmp !== 0) return rCmp;
      return (a.name || '').localeCompare(b.name || '', 'vi');
    });
    setBatchRows(
      sorted.map((p) => {
        const existing = isToday ? recordsByPatientSlot[p.id]?.[slot] : undefined;
        return {
          patientId: p.id,
          patientName: p.name,
          room: p.room || '',
          existingId: existing?.id,
          testResult:
            existing?.testResult !== undefined && existing?.testResult !== ''
              ? String(existing.testResult)
              : '',
          insulinType: existing?.insulinType || '',
          dose:
            existing?.dose !== undefined && existing?.dose !== '' ? String(existing.dose) : '',
          note: existing?.note || '',
        };
      })
    );
  };

  const openBatchModal = () => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const slot = getDefaultSlotByHour();
    setBatchDate(todayStr);
    setBatchSlot(slot);
    populateBatchRows(slot, todayStr);
    setShowBatchModal(true);
  };

  const updateBatchRow = (
    patientId: string,
    field: 'testResult' | 'insulinType' | 'dose' | 'note',
    value: string
  ) => {
    setBatchRows((prev) =>
      prev.map((row) => (row.patientId === patientId ? { ...row, [field]: value } : row))
    );
  };

  const batchFilledCount = useMemo(
    () =>
      batchRows.filter(
        (r) => r.testResult.trim() || r.insulinType.trim() || r.dose.trim() || r.note.trim()
      ).length,
    [batchRows]
  );

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const toSave = batchRows.filter(
      (r) => r.testResult.trim() || r.insulinType.trim() || r.dose.trim() || r.note.trim()
    );
    if (toSave.length === 0) {
      showToast('Nhập ít nhất 1 chỉ số đường huyết hoặc Insulin để lưu.', 'error');
      return;
    }

    await batchLock.runWithLock(async () => {
      setBatchSaving(true);
      try {
        const batch = writeBatch(db);
        const nowIso = new Date().toISOString();
        toSave.forEach((r) => {
          const docId = r.existingId || createDraftDocId('bg_records');
          const parsedVal =
            r.testResult.trim() === '' ? '' : Number(r.testResult.replace(',', '.'));
          const parsedDose = r.dose.trim() === '' ? '' : Number(r.dose.replace(',', '.'));
          batch.set(
            doc(db, 'bg_records', docId),
            {
              patientId: r.patientId,
              date: batchDate,
              time: batchSlot,
              slotType: batchSlot,
              testResult: parsedVal === '' || isNaN(parsedVal) ? '' : parsedVal,
              insulinType: r.insulinType.trim(),
              dose: parsedDose === '' || isNaN(parsedDose) ? '' : parsedDose,
              note: r.note.trim(),
              createdAt: nowIso,
            },
            { merge: true }
          );
        });
        await batch.commit();
        showToast(`Đã lưu ${toSave.length} BN cữ ${batchSlot} (${batchDate}).`);
        setShowBatchModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu danh sách đường huyết.', 'error');
      } finally {
        setBatchSaving(false);
      }
    });
  };

  if (selectedPatient) {
    return (
      <BloodGlucoseDetail
        patient={selectedPatient}
        onBack={() => setSelectedPatient(null)}
      />
    );
  }

  const openAdd = () => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('bg_patients');
    setName('');
    setRoom('');
    setDoctor('');
    setShowModal(true);
  };

  const openEdit = (p: BGPatient, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditing(p);
    draftIdRef.current = p.id;
    setName(p.name || '');
    setRoom(p.room || '');
    setDoctor(p.doctor || '');
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await runWithLock(async () => {
      setSaving(true);
      try {
        const payload = {
          name: name.trim(),
          room: room.trim(),
          doctor: doctor.trim(),
          createdAt: editing?.createdAt || new Date().toISOString(),
        };
        const targetId = editing?.id || draftIdRef.current || createDraftDocId('bg_patients');
        draftIdRef.current = targetId;
        await setDoc(doc(db, 'bg_patients', targetId), payload, { merge: true });
        showToast(
          editing
            ? 'Đã cập nhật thông tin bệnh nhân.'
            : 'Đã thêm bệnh nhân vào danh sách theo dõi đường huyết.'
        );
        setShowModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu bệnh nhân.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleDelete = (p: BGPatient, e: React.MouseEvent) => {
    e.stopPropagation();
    confirmDelete({
      title: 'Xóa bệnh nhân đường huyết?',
      description: `Hồ sơ theo dõi đường huyết của “${p.name}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'bg_patients', p.id));
          showToast('Đã xóa bệnh nhân khỏi danh sách đường huyết.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa bệnh nhân.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          Đường huyết & Insulin ({bgPatients.length})
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {bgPatients.length > 0 && (
            <button
              type="button"
              onClick={openBatchModal}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#DFD8FA] dark:border-violet-800 bg-white dark:bg-[#111325] hover:border-violet-400 text-violet-700 dark:text-violet-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <ListChecks className="w-4 h-4" />
              <span>Nhập theo cữ</span>
            </button>
          )}

          <button
            type="button"
            onClick={openExportModal}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#DFD8FA] dark:border-violet-800 bg-[#F4F1FF] dark:bg-violet-950/40 hover:bg-[#EAE3FF] dark:hover:bg-violet-950/60 text-violet-700 dark:text-violet-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <ImageDown className="w-4 h-4" />
            <span>Xuất ảnh trong ngày</span>
          </button>

          <button
            type="button"
            onClick={openAdd}
            className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm bệnh nhân</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên bệnh nhân, số phòng, bác sĩ..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EFEAFA] dark:bg-slate-800 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSlotFilter('ALL')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              slotFilter === 'ALL'
                ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Tất cả
          </button>
          {BG_SLOTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSlotFilter(s.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-medium whitespace-nowrap ${
                slotFilter === s.id
                  ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {s.timeLabel}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSlotFilter('other')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              slotFilter === 'other'
                ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Mốc khác
          </button>
        </div>
      </div>

      {/* Patient Multi-Slot Matrix */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có dữ liệu</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl overflow-hidden">
          {/* Desktop Table Header */}
          <div className="hidden lg:grid lg:grid-cols-12 items-center px-5 py-2.5 bg-[#F7F4FF] dark:bg-slate-950/60 border-b border-[#EAE6F6] dark:border-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300">
            <div className="col-span-3">Bệnh nhân</div>
            <div className="col-span-7 grid grid-cols-4 text-center font-mono">
              {BG_SLOTS.map((s) => (
                <div key={s.id}>{s.shortLabel}</div>
              ))}
            </div>
            <div className="col-span-2 text-right">Thao tác</div>
          </div>

          <div className="divide-y divide-[#F1EEF9] dark:divide-slate-800">
            {filtered.map((p) => {
              const todayMap = recordsByPatientSlot[p.id] || {};
              const todayOther = otherByPatient[p.id] || [];
              const actionButtons = (
                <>
                  <button
                    type="button"
                    onClick={(e) => openEdit(p, e)}
                    className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center shrink-0"
                    aria-label="Sửa"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDelete(p, e)}
                    className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600 inline-flex items-center justify-center shrink-0"
                    aria-label="Xóa"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </>
              );

              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedPatient(p)}
                  className="px-3.5 sm:px-5 py-3 grid grid-cols-1 lg:grid-cols-12 lg:items-center gap-2.5 lg:gap-3 cursor-pointer hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30 transition-colors"
                >
                  {/* Patient Info + Inline Mobile Actions */}
                  <div className="lg:col-span-3 min-w-0 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {p.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 truncate">
                        Phòng {p.room || '—'} · BS {p.doctor || '—'}
                      </div>
                    </div>
                    <div className="flex lg:hidden items-center gap-1.5 shrink-0">
                      {actionButtons}
                      <ChevronRight className="w-4 h-4 text-slate-400 ml-0.5 shrink-0" />
                    </div>
                  </div>

                  {/* Today's 4-slot matrix + ad-hoc readings */}
                  <div className="lg:col-span-7 space-y-1.5">
                    <div className="grid grid-cols-4 gap-1 sm:gap-2">
                      {BG_SLOTS.map((slot) => {
                        const rec = todayMap[slot.id];
                        const hasVal =
                          rec && rec.testResult !== undefined && rec.testResult !== '';
                        const level = getBGLevel(rec?.testResult);
                        const cls = getBGLevelClasses(level);
                        const insText = formatInsulinCompact(rec);

                        return (
                          <div
                            key={slot.id}
                            className="text-center rounded-xl px-1 py-1.5 sm:p-1.5 bg-slate-50/70 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-800/80 flex flex-col justify-start"
                          >
                            <div className="lg:hidden font-mono text-[10px] text-slate-400 mb-0.5">
                              {slot.timeLabel}
                            </div>
                            <div
                              className={`rounded-md py-0.5 px-1 font-mono text-xs sm:text-sm font-bold tabular-nums leading-tight ${
                                hasVal ? `${cls.pillBg} ${cls.text}` : 'text-slate-300 dark:text-slate-700'
                              }`}
                            >
                              {hasVal ? rec!.testResult : '—'}
                            </div>
                            <div className="mt-1 text-[10px] sm:text-[11px] leading-snug text-slate-600 dark:text-slate-300 break-words whitespace-normal">
                              {insText || (hasVal ? 'Không dùng' : '')}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {todayOther.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 py-1 rounded-lg bg-[#F3EEFF]/80 dark:bg-violet-950/30 text-xs">
                        <span className="font-semibold text-violet-700 dark:text-violet-300">
                          Mốc khác:
                        </span>
                        {todayOther.map((rec) => {
                          const level = getBGLevel(rec.testResult);
                          const cls = getBGLevelClasses(level);
                          const insText = formatInsulinCompact(rec);
                          const hasVal =
                            rec.testResult !== undefined && rec.testResult !== '';
                          return (
                            <span
                              key={rec.id}
                              className="inline-flex items-center gap-1 font-mono tabular-nums"
                            >
                              <span className="text-slate-500 dark:text-slate-400">{rec.time}</span>
                              <span className={`font-bold ${hasVal ? cls.text : 'text-slate-400'}`}>
                                {hasVal ? rec.testResult : '—'}
                              </span>
                              {insText && (
                                <span className="font-sans text-[11px] text-slate-600 dark:text-slate-300">
                                  ({insText})
                                </span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Desktop Actions */}
                  <div className="hidden lg:flex lg:col-span-2 items-center justify-end gap-1.5 shrink-0">
                    {actionButtons}
                    <ChevronRight className="w-4 h-4 text-slate-400 ml-0.5" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Legend Bar */}
      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-700 dark:text-slate-300">
          Đường huyết hôm nay (mmol/L)
        </span>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono tabular-nums text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span>3.9 – 8.9</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span>9.0 – 11.9</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
            <span>≥ 12.0 / &lt; 3.9</span>
          </span>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? 'Sửa thông tin bệnh nhân' : 'Thêm bệnh nhân theo dõi ĐH'}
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
                {!editing && (
                  <QuickPatientPicker
                    source="present"
                    label="Chọn từ bệnh nhân hiện diện"
                    onSelect={applyPrefill}
                  />
                )}

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Họ tên bệnh nhân *
                  </label>
                  <PatientNameAutocomplete
                    required
                    value={name}
                    onChange={setName}
                    onSelectPatient={applyPrefill}
                    openOnFocus={!editing}
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Số phòng
                    </label>
                    <AutoExpandField
                      value={room}
                      onChange={(e) => setRoom(e.target.value)}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Bác sĩ phụ trách
                    </label>
                    <AutoExpandField
                      value={doctor}
                      onChange={(e) => setDoctor(e.target.value)}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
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

      {/* Batch Blood Glucose Entry Modal by Slot */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowBatchModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-2xl max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                Nhập đường huyết hàng loạt theo cữ
              </h3>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBatch} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-3 flex-1 min-h-0">
                <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                  <div className="sm:w-44">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Ngày đo
                    </label>
                    <input
                      type="date"
                      required
                      value={batchDate}
                      onChange={(e) => {
                        const nextDate = e.target.value;
                        setBatchDate(nextDate);
                        populateBatchRows(batchSlot, nextDate);
                      }}
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="flex-1 space-y-1">
                    <span className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400">
                      Cữ đo (tự bỏ qua dòng để trống)
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['06:00', '11:00', '17:00', '21:00'] as Exclude<BGSlotId, 'other'>[]).map(
                        (slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => {
                              setBatchSlot(slot);
                              populateBatchRows(slot, batchDate);
                            }}
                            className={`h-10 rounded-xl border text-xs sm:text-sm font-mono font-semibold transition-colors ${
                              batchSlot === slot
                                ? 'bg-violet-600 text-white border-violet-600'
                                : 'bg-[#FAF8FF] dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-[#E5E0F5] dark:border-slate-700 hover:border-violet-400'
                            }`}
                          >
                            {slot}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  {batchRows.map((row) => {
                    const hasValue = Boolean(
                      row.testResult.trim() ||
                        row.insulinType.trim() ||
                        row.dose.trim() ||
                        row.note.trim()
                    );
                    const numericVal = Number(row.testResult.replace(',', '.'));
                    const level =
                      row.testResult.trim() !== '' && !isNaN(numericVal)
                        ? getBGLevel(numericVal)
                        : null;
                    return (
                      <div
                        key={row.patientId}
                        className={`p-3 rounded-xl border space-y-2 transition-colors ${
                          hasValue
                            ? 'border-violet-300 dark:border-violet-700 bg-[#F7F4FF] dark:bg-violet-950/20'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex items-baseline gap-2">
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                              {row.patientName}
                            </span>
                            {row.room && (
                              <span className="text-xs font-mono text-violet-600 dark:text-violet-400 shrink-0">
                                P.{row.room}
                              </span>
                            )}
                          </div>
                          {row.existingId && (
                            <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
                              Đã có số đo
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-12 gap-1.5 sm:gap-2">
                          <label className="col-span-4 space-y-0.5">
                            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                              ĐH (mmol/L)
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.testResult}
                              onChange={(e) =>
                                updateBatchRow(row.patientId, 'testResult', e.target.value)
                              }
                              placeholder="VD: 7.5"
                              className={`w-full h-10 px-2.5 rounded-lg border text-sm font-mono ${
                                level && level !== 'empty' && level !== 'target'
                                  ? `${getBGLevelClasses(level).pillBg} ${getBGLevelClasses(level).text} border-current/30 font-semibold`
                                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
                              }`}
                            />
                          </label>
                          <label className="col-span-5 space-y-0.5">
                            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                              Loại Insulin
                            </span>
                            <input
                              type="text"
                              value={row.insulinType}
                              onChange={(e) =>
                                updateBatchRow(row.patientId, 'insulinType', e.target.value)
                              }
                              placeholder="Actrapid..."
                              className="w-full h-10 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                            />
                          </label>
                          <label className="col-span-3 space-y-0.5">
                            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 px-0.5">
                              Liều (UI)
                            </span>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={row.dose}
                              onChange={(e) => updateBatchRow(row.patientId, 'dose', e.target.value)}
                              placeholder="8"
                              className="w-full h-10 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100"
                            />
                          </label>
                        </div>

                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) => updateBatchRow(row.patientId, 'note', e.target.value)}
                          placeholder="Ghi chú (nếu có)"
                          className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowBatchModal(false)}
                  className="h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={batchSaving || batchFilledCount === 0}
                  className="h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {batchSaving
                      ? 'Đang lưu...'
                      : batchFilledCount > 0
                        ? `Lưu cữ ${batchSlot} (${batchFilledCount} BN)`
                        : `Lưu cữ ${batchSlot}`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ImageExportModal
        open={showExportModal}
        title="Xuất ảnh đường huyết & Insulin trong ngày"
        subtitle={
          exportPrepared.rows.length > 0
            ? `Ngày ${exportDisplayDate} · ${exportPrepared.rows.length} BN · ${exportPrepared.totalMeasurements} lượt đo`
            : `Ngày ${exportDisplayDate}`
        }
        loading={exportFetching || exportGenerating}
        emptyMessage={
          exportOnlyMeasured
            ? `Chưa có kết quả đo đường huyết trong ngày ${exportDisplayDate}.`
            : 'Chưa có bệnh nhân trong danh sách theo dõi đường huyết.'
        }
        image={exportImage}
        onClose={() => setShowExportModal(false)}
        controls={
          <>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>Ngày</span>
              <input
                type="date"
                value={exportDate}
                onChange={(e) => setExportDate(e.target.value)}
                className="h-9 px-2.5 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
              />
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={exportOnlyMeasured}
                onChange={(e) => setExportOnlyMeasured(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 text-violet-600 focus:ring-violet-500"
              />
              <span>Chỉ hiện BN có kết quả đo</span>
            </label>
          </>
        }
      />
    </div>
  );
}
