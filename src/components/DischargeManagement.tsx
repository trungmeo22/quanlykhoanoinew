import React, { useEffect, useMemo, useState } from 'react';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { addDays, format, parseISO } from 'date-fns';
import { Plus, Search, Edit2, Trash2, X, Zap, ArrowRightLeft, ArrowUpRight, Check } from 'lucide-react';
import { db } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { DischargeRecord, PatientPrefill, PresentDisposition } from '../types';
import QuickPatientPicker from './QuickPatientPicker';
import PatientNameAutocomplete from './PatientNameAutocomplete';
import { AutoExpandField } from './AutoExpandField';
import { Time24Input } from './Time24Input';
import LoadMoreDaysFooter from './LoadMoreDaysFooter';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

interface DischargeRow {
  draftId?: string;
  patientName: string;
  room: string;
  doctor: string;
  doctorTouched?: boolean;
  transferTo: string;
  note: string;
  admittedAt?: string;
}

interface DisplayDischargeRecord extends DischargeRecord {
  isLegacyPresentTransfer?: boolean;
}

const createEmptyDischargeRow = (): DischargeRow => ({
  draftId: createDraftDocId('discharge_records'),
  patientName: '',
  room: '',
  doctor: '',
  doctorTouched: false,
  transferTo: '',
  note: '',
});

const normalizeName = (name?: string) => (name || '').trim().toLowerCase().replace(/\s+/g, ' ');

const isTransferDisposition = (d?: PresentDisposition) =>
  d === 'transfer_dept' || d === 'transfer_hosp';

const getReportedTimestamp = (r: DisplayDischargeRecord): number => {
  if (r.createdAt) {
    const t = Date.parse(r.createdAt);
    if (!isNaN(t)) return t;
  }
  return 0;
};

const isSuddenDischarge = (r: DischargeRecord): boolean => {
  if (isTransferDisposition(r.disposition)) return false;
  if (typeof r.isSuddenDischarge === 'boolean') return r.isSuddenDischarge;
  if (r.createdAt) {
    const createdDate = new Date(r.createdAt);
    if (!isNaN(createdDate.getTime())) {
      const createdDay = format(createdDate, 'yyyy-MM-dd');
      return Boolean(r.date && r.date <= createdDay);
    }
  }
  return false;
};

export default function DischargeManagement() {
  const {
    discharges,
    presentPatients,
    newVitals,
    prefillPatient,
    clearPrefill,
    resolvePatientDoctor,
    syncDischargeRecordToPresent,
    revertPresentDischargeByRecord,
  } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [search, setSearch] = useState('');
  const [visibleDays, setVisibleDays] = useState(2);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editing, setEditing] = useState<DischargeRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();

  const [date, setDate] = useState(format(addDays(new Date(), 1), 'yyyy-MM-dd'));
  const [dischargeTime, setDischargeTime] = useState('08:30');
  const [disposition, setDisposition] = useState<PresentDisposition>('discharge');
  const [rows, setRows] = useState<DischargeRow[]>(() => [createEmptyDischargeRow()]);

  useEffect(() => {
    if (prefillPatient) {
      setEditing(null);
      setDisposition('discharge');
      setDate(format(addDays(new Date(), 1), 'yyyy-MM-dd'));
      setDischargeTime('08:30');
      const existingDoctor =
        (prefillPatient.doctor || '').trim() ||
        resolvePatientDoctor(prefillPatient.patientName || '', prefillPatient.room);
      setRows([
        {
          draftId: createDraftDocId('discharge_records'),
          patientName: prefillPatient.patientName || '',
          room: prefillPatient.room || '',
          doctor: existingDoctor,
          doctorTouched: false,
          transferTo: '',
          note: '',
          admittedAt: prefillPatient.datetime,
        },
      ]);
      setShowAddModal(true);
      clearPrefill();
    }
  }, [prefillPatient, clearPrefill, resolvePatientDoctor]);

  const combinedRecords = useMemo<DisplayDischargeRecord[]>(() => {
    const list: DisplayDischargeRecord[] = discharges.map((d) => ({ ...d }));
    const existingKeys = new Set(
      discharges.map((d) => `${d.date}|${normalizeName(d.patientName)}|${d.disposition || 'discharge'}`)
    );

    presentPatients.forEach((p) => {
      if (
        p.status !== 'discharged' ||
        (p.disposition !== 'transfer_dept' && p.disposition !== 'transfer_hosp')
      ) {
        return;
      }
      const rawAt = p.transferAt || p.dischargedAt || p.updatedAt || '';
      const [dPart, tPart] = rawAt.split('T');
      const transferDate = /^\d{4}-\d{2}-\d{2}$/.test(dPart || '')
        ? dPart
        : format(new Date(), 'yyyy-MM-dd');
      const transferTime = /^\d{2}:\d{2}/.test(tPart || '') ? tPart.slice(0, 5) : '';
      const key = `${transferDate}|${normalizeName(p.patientName)}|${p.disposition}`;
      if (existingKeys.has(key)) return;
      existingKeys.add(key);

      list.push({
        id: `present_transfer_${p.id}`,
        patientName: p.patientName,
        room: p.room || '',
        doctor: (p.doctor || '').trim() || resolvePatientDoctor(p.patientName, p.room),
        note: [p.diagnosis, p.transferReason].filter(Boolean).join(' · '),
        date: transferDate,
        dischargeTime: transferTime || undefined,
        scheduledAt: transferTime ? `${transferDate}T${transferTime}` : transferDate,
        admittedAt: p.admittedAt || p.createdAt,
        disposition: p.disposition,
        transferTo: p.transferTo || '',
        isSuddenDischarge: false,
        createdAt: p.dischargedAt || p.updatedAt || new Date().toISOString(),
        isLegacyPresentTransfer: true,
      });
    });

    return list;
  }, [discharges, presentPatients, resolvePatientDoctor]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return combinedRecords;
    return combinedRecords.filter((r) => {
      const dispLabel =
        r.disposition === 'transfer_dept'
          ? 'chuyển khoa'
          : r.disposition === 'transfer_hosp'
            ? 'chuyển viện'
            : 'ra viện';
      const resolvedDoctor =
        (r.doctor || '').trim() || resolvePatientDoctor(r.patientName, r.room);
      return (
        r.patientName?.toLowerCase().includes(q) ||
        r.room?.toLowerCase().includes(q) ||
        resolvedDoctor.toLowerCase().includes(q) ||
        r.note?.toLowerCase().includes(q) ||
        r.transferTo?.toLowerCase().includes(q) ||
        dispLabel.includes(q)
      );
    });
  }, [combinedRecords, search, resolvePatientDoctor]);

  const grouped = useMemo(() => {
    const map: Record<string, DisplayDischargeRecord[]> = {};
    filtered.forEach((r) => {
      const k = r.date || 'Khác';
      if (!map[k]) map[k] = [];
      map[k].push(r);
    });
    Object.values(map).forEach((items) =>
      items.sort((a, b) => {
        const diff = getReportedTimestamp(b) - getReportedTimestamp(a);
        if (diff !== 0) return diff;
        const timeCmp = (b.dischargeTime || '08:30').localeCompare(a.dischargeTime || '08:30');
        if (timeCmp !== 0) return timeCmp;
        return b.id.localeCompare(a.id);
      })
    );
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
  }, [filtered]);

  const visibleGroups = search.trim() ? grouped : grouped.slice(0, visibleDays);
  const hiddenGroups = search.trim() ? [] : grouped.slice(visibleDays);
  const remainingItemsCount = hiddenGroups.reduce((sum, [, items]) => sum + items.length, 0);
  const remainingDaysCount = hiddenGroups.length;

  const resolveAdmittedAt = (patientName: string, explicit?: string) => {
    if (explicit) return explicit;
    const norm = patientName.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!norm) return undefined;
    const fromPresent = presentPatients.find(
      (p) => p.patientName.trim().toLowerCase().replace(/\s+/g, ' ') === norm
    );
    if (fromPresent?.admittedAt || fromPresent?.createdAt) {
      return fromPresent.admittedAt || fromPresent.createdAt;
    }
    const fromVital = newVitals.find(
      (v) => v.patientName.trim().toLowerCase().replace(/\s+/g, ' ') === norm
    );
    return fromVital?.datetime;
  };

  const openAdd = () => {
    setEditing(null);
    setDisposition('discharge');
    setDate(format(addDays(new Date(), 1), 'yyyy-MM-dd'));
    setDischargeTime('08:30');
    setRows([createEmptyDischargeRow()]);
    setShowAddModal(true);
  };

  const openEdit = (r: DisplayDischargeRecord) => {
    setEditing(r);
    setDisposition(r.disposition || 'discharge');
    setDate(r.date || format(new Date(), 'yyyy-MM-dd'));
    setDischargeTime(r.dischargeTime || '08:30');
    const resolvedDoctor = (r.doctor || '').trim() || resolvePatientDoctor(r.patientName, r.room);
    setRows([
      {
        draftId: r.isLegacyPresentTransfer ? createDraftDocId('discharge_records') : r.id,
        patientName: r.patientName || '',
        room: r.room || '',
        doctor: resolvedDoctor,
        doctorTouched: Boolean((r.doctor || '').trim()),
        transferTo: r.transferTo || '',
        note: r.note || '',
        admittedAt: r.admittedAt,
      },
    ]);
    setShowAddModal(true);
  };

  const handleChangeDisposition = (nextDisp: PresentDisposition) => {
    setDisposition(nextDisp);
    if (editing) return;
    const now = new Date();
    const todayStr = format(now, 'yyyy-MM-dd');
    const tomorrowStr = format(addDays(now, 1), 'yyyy-MM-dd');
    if (nextDisp === 'discharge') {
      if (date === todayStr) {
        setDate(tomorrowStr);
        setDischargeTime('08:30');
      }
    } else if (date === tomorrowStr && dischargeTime === '08:30') {
      setDate(todayStr);
      setDischargeTime(format(now, 'HH:mm'));
    }
  };

  const handlePickPatient = (p: PatientPrefill) => {
    const resolvedDoctor =
      (p.doctor || '').trim() || resolvePatientDoctor(p.patientName || '', p.room);
    setRows((prev) => {
      const idx = prev.findIndex((r) => !r.patientName.trim());
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          draftId: copy[idx].draftId || createDraftDocId('discharge_records'),
          patientName: p.patientName || '',
          room: p.room || '',
          doctor: copy[idx].doctorTouched ? copy[idx].doctor : resolvedDoctor,
          admittedAt: p.datetime,
        };
        return copy;
      }
      return [
        ...prev,
        {
          draftId: createDraftDocId('discharge_records'),
          patientName: p.patientName || '',
          room: p.room || '',
          doctor: resolvedDoctor,
          doctorTouched: false,
          transferTo: '',
          note: '',
          admittedAt: p.datetime,
        },
      ];
    });
  };

  const handlePickRowPatient = (idx: number, p: PatientPrefill) => {
    const resolvedDoctor =
      (p.doctor || '').trim() || resolvePatientDoctor(p.patientName || '', p.room);
    setRows((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              draftId: item.draftId || createDraftDocId('discharge_records'),
              patientName: p.patientName || '',
              room: p.room || '',
              doctor: item.doctorTouched && item.doctor.trim() ? item.doctor : resolvedDoctor,
              doctorTouched: false,
              admittedAt: p.datetime,
            }
          : item
      )
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasValid = rows.some((r) => r.patientName.trim());
    if (!hasValid) return;

    await runWithLock(async () => {
      const normalizedRows = rows.map((r) =>
        r.patientName.trim()
          ? { ...r, draftId: r.draftId || createDraftDocId('discharge_records') }
          : r
      );
      setRows(normalizedRows);
      const valid = normalizedRows.filter((r) => r.patientName.trim());

      setSaving(true);
      try {
        const isTransfer = isTransferDisposition(disposition);
        if (editing) {
          const admitIso = resolveAdmittedAt(
            valid[0].patientName,
            valid[0].admittedAt || editing.admittedAt
          );
          const nextSudden = isTransfer
            ? false
            : date === editing.date
              ? isSuddenDischarge(editing)
              : date <= format(new Date(), 'yyyy-MM-dd');
          const editingRecord = editing as DisplayDischargeRecord;
          const targetId = editingRecord.isLegacyPresentTransfer
            ? valid[0].draftId || createDraftDocId('discharge_records')
            : editing.id;
          await setDoc(
            doc(db, 'discharge_records', targetId),
            {
              patientName: valid[0].patientName.trim(),
              room: valid[0].room.trim(),
              doctor: valid[0].doctor.trim(),
              note: valid[0].note.trim(),
              date,
              dischargeTime,
              scheduledAt: `${date}T${dischargeTime}`,
              disposition,
              transferTo: isTransfer ? valid[0].transferTo.trim() : '',
              isSuddenDischarge: nextSudden,
              ...(admitIso ? { admittedAt: admitIso } : {}),
              createdAt: editing.createdAt || new Date().toISOString(),
            },
            { merge: true }
          );
          await syncDischargeRecordToPresent({
            patientName: valid[0].patientName.trim(),
            room: valid[0].room.trim(),
            doctor: valid[0].doctor.trim(),
            disposition,
            scheduledAt: `${date}T${dischargeTime}`,
            date,
            transferTo: isTransfer ? valid[0].transferTo.trim() : '',
          }).catch((syncErr) => console.error('Sync discharge edit to present error:', syncErr));
          showToast('Đã cập nhật thông tin.');
        } else {
          const now = new Date();
          const sudden = !isTransfer && date <= format(now, 'yyyy-MM-dd');
          await Promise.all(
            valid.map(async (r, idx) => {
              const admitIso = resolveAdmittedAt(r.patientName, r.admittedAt);
              const targetId = r.draftId || createDraftDocId('discharge_records');
              const createdAtIso = new Date(now.getTime() + idx).toISOString();
              await setDoc(
                doc(db, 'discharge_records', targetId),
                {
                  patientName: r.patientName.trim(),
                  room: r.room.trim(),
                  doctor: r.doctor.trim(),
                  note: r.note.trim(),
                  date,
                  dischargeTime,
                  scheduledAt: `${date}T${dischargeTime}`,
                  disposition,
                  transferTo: isTransfer ? r.transferTo.trim() : '',
                  isSuddenDischarge: sudden,
                  ...(admitIso ? { admittedAt: admitIso } : {}),
                  createdAt: createdAtIso,
                },
                { merge: true }
              );
              await syncDischargeRecordToPresent({
                patientName: r.patientName.trim(),
                room: r.room.trim(),
                doctor: r.doctor.trim(),
                disposition,
                scheduledAt: `${date}T${dischargeTime}`,
                date,
                transferTo: isTransfer ? r.transferTo.trim() : '',
              }).catch((syncErr) => console.error('Sync discharge add to present error:', syncErr));
            })
          );
          const actionLabel =
            disposition === 'transfer_dept'
              ? 'chuyển khoa'
              : disposition === 'transfer_hosp'
                ? 'chuyển viện'
                : 'ra viện';
          showToast(`Đã đăng kí ${valid.length} bệnh nhân ${actionLabel}.`);
        }
        setShowAddModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu danh sách ra viện.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleDelete = (r: DischargeRecord) => {
    confirmDelete({
      title: 'Xóa bản ghi ra viện?',
      description: `Thông tin ra viện của “${r.patientName}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'discharge_records', r.id));
          await revertPresentDischargeByRecord({
            patientName: r.patientName,
            room: r.room,
            disposition: r.disposition,
            date: r.date,
          }).catch((syncErr) => console.error('Revert present discharge error:', syncErr));
          showToast('Đã xóa bản ghi ra viện.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa bản ghi.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          Danh sách đăng kí ra viện ({combinedRecords.length})
        </h2>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm đăng kí ra viện</span>
        </button>
      </div>

      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm bệnh nhân, số phòng, bác sĩ, nơi chuyển, ghi chú..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
      </div>

      {visibleGroups.length === 0 ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có dữ liệu</p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleGroups.map(([d, items]) => {
            const parsed = parseISO(d);
            const todayKey = format(new Date(), 'yyyy-MM-dd');
            const tomorrowKey = format(addDays(new Date(), 1), 'yyyy-MM-dd');
            const dayTag =
              d === tomorrowKey ? ' (Ngày mai)' : d === todayKey ? ' (Hôm nay)' : '';
            const label = !isNaN(parsed.getTime()) ? `${format(parsed, 'dd/MM/yyyy')}${dayTag}` : d;
            return (
              <section
                key={d}
                className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl overflow-hidden"
              >
                <div className="px-5 py-3 border-b border-[#F2E7D8] dark:border-[#242640] bg-[#FFF7EC] dark:bg-amber-950/20 flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-amber-950 dark:text-amber-200 tabular-nums">
                    Ngày {label}
                  </span>
                  <span className="text-xs text-amber-900/70 dark:text-amber-300/80 tabular-nums">{items.length} ca</span>
                </div>
                <div className="divide-y divide-[#F1EEF9] dark:divide-slate-800">
                  {items.map((r) => {
                    const sudden = isSuddenDischarge(r);
                    const isTransferDept = r.disposition === 'transfer_dept';
                    const isTransferHosp = r.disposition === 'transfer_hosp';
                    const isTransfer = isTransferDept || isTransferHosp;
                    const displayDoctor =
                      (r.doctor || '').trim() || resolvePatientDoctor(r.patientName, r.room);
                    const createdDt = r.createdAt ? new Date(r.createdAt) : null;
                    const reportedLabel =
                      createdDt && !isNaN(createdDt.getTime())
                        ? format(createdDt, 'yyyy-MM-dd') === r.date
                          ? format(createdDt, 'HH:mm')
                          : format(createdDt, 'HH:mm dd/MM')
                        : '';
                    return (
                      <div
                        key={r.id}
                        className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                              className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                                sudden
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              <span>{r.patientName}</span>
                              {sudden && (
                                <span
                                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-red-600 dark:text-red-400"
                                  title="Ra viện đột xuất trong ngày"
                                >
                                  <Zap className="w-3.5 h-3.5 fill-red-500/20 shrink-0" />
                                  <span>Ra đột xuất</span>
                                </span>
                              )}
                            </span>

                            {isTransferDept && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70">
                                <ArrowRightLeft className="w-3 h-3 shrink-0" />
                                <span>
                                  Chuyển khoa{r.transferTo ? ` → ${r.transferTo}` : ''}
                                </span>
                              </span>
                            )}

                            {isTransferHosp && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70">
                                <ArrowUpRight className="w-3 h-3 shrink-0" />
                                <span>
                                  Chuyển viện{r.transferTo ? ` → ${r.transferTo}` : ''}
                                </span>
                              </span>
                            )}

                            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                              Phòng {r.room || '—'}
                            </span>
                            {displayDoctor && (
                              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                                · BS {displayDoctor}
                              </span>
                            )}
                            {r.dischargeTime && (
                              <span className="text-xs font-mono font-semibold text-violet-600 dark:text-violet-400 tabular-nums">
                                · {isTransfer ? 'Chuyển lúc' : 'Ra lúc'} {r.dischargeTime}
                              </span>
                            )}
                            {reportedLabel && (
                              <span className="text-xs font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                                · Báo {reportedLabel}
                              </span>
                            )}
                          </div>
                          {r.note && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              {r.note}
                            </p>
                          )}
                        </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="p-2 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white"
                          aria-label="Sửa"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        {!r.isLegacyPresentTransfer && (
                          <button
                            type="button"
                            onClick={() => handleDelete(r)}
                            className="p-2 rounded-lg text-slate-400 hover:text-red-600"
                            aria-label="Xóa"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {!search.trim() && (
        <LoadMoreDaysFooter
          remainingItems={remainingItemsCount}
          remainingDays={remainingDaysCount}
          isExpanded={visibleDays > 2}
          collapseLabel="Thu gọn về 2 ngày gần nhất"
          itemUnit="ca"
          onLoadMore={() => setVisibleDays((d) => d + 5)}
          onCollapse={() => setVisibleDays(2)}
        />
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowAddModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-xl max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? 'Sửa thông tin ra viện / chuyển' : 'Thêm danh sách ra viện / chuyển'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    Hình thức
                  </label>
                  <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                    {(
                      [
                        { id: 'discharge', label: 'Ra viện' },
                        { id: 'transfer_dept', label: 'Chuyển khoa' },
                        { id: 'transfer_hosp', label: 'Chuyển viện' },
                      ] as const
                    ).map((opt) => {
                      const active = disposition === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleChangeDisposition(opt.id)}
                          aria-pressed={active}
                          className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                            active
                              ? 'border-violet-600 bg-[#F3EEFF] dark:bg-violet-950/50 dark:border-violet-500 text-violet-700 dark:text-violet-300'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 hover:border-violet-300'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded border inline-flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-violet-600 border-violet-600 text-white dark:bg-violet-500 dark:border-violet-500'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                            }`}
                          >
                            {active && <Check className="w-2.5 h-2.5 stroke-[2.5]" />}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {isTransferDisposition(disposition) ? 'Ngày chuyển' : 'Ngày ra viện'}
                    </label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {isTransferDisposition(disposition) ? 'Giờ chuyển' : 'Giờ dự kiến ra'}
                    </label>
                    <Time24Input
                      value={dischargeTime}
                      onChange={setDischargeTime}
                    />
                  </div>
                </div>

                {!editing && (
                  <QuickPatientPicker
                    source="present"
                    label="Chọn từ bệnh nhân hiện diện"
                    onSelect={handlePickPatient}
                  />
                )}

                <div className="space-y-2.5">
                  {rows.map((r, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 sm:p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2"
                    >
                      <div className="grid grid-cols-12 gap-2">
                        <div className="col-span-8">
                          <PatientNameAutocomplete
                            required
                            value={r.patientName}
                            onChange={(val) =>
                              setRows((prev) =>
                                prev.map((item, i) => {
                                  if (i !== idx) return item;
                                  const autoDoc = !item.doctorTouched
                                    ? resolvePatientDoctor(val, item.room)
                                    : item.doctor;
                                  return { ...item, patientName: val, doctor: autoDoc };
                                })
                              )
                            }
                            onSelectPatient={(p) => handlePickRowPatient(idx, p)}
                            openOnFocus={!editing}
                            placeholder="Họ tên bệnh nhân *"
                            className="w-full h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                          />
                        </div>
                        <AutoExpandField
                          value={r.room}
                          onChange={(e) => {
                            const nextRoom = e.target.value;
                            setRows((prev) =>
                              prev.map((item, i) => {
                                if (i !== idx) return item;
                                const autoDoc =
                                  !item.doctorTouched && !item.doctor.trim()
                                    ? resolvePatientDoctor(item.patientName, nextRoom)
                                    : item.doctor;
                                return { ...item, room: nextRoom, doctor: autoDoc };
                              })
                            );
                          }}
                          placeholder="Phòng"
                          className="col-span-4 h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div
                        className={
                          isTransferDisposition(disposition)
                            ? 'grid grid-cols-1 sm:grid-cols-2 gap-2'
                            : ''
                        }
                      >
                        <AutoExpandField
                          value={r.doctor}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, doctor: e.target.value, doctorTouched: true }
                                  : item
                              )
                            )
                          }
                          placeholder="Bác sĩ điều trị (tự điền nếu đã có)"
                          className="w-full h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                        />
                        {isTransferDisposition(disposition) && (
                          <AutoExpandField
                            value={r.transferTo}
                            onChange={(e) =>
                              setRows((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, transferTo: e.target.value } : item
                                )
                              )
                            }
                            placeholder={
                              disposition === 'transfer_dept'
                                ? 'Khoa chuyển đến (vd: ICU, Tim mạch...)'
                                : 'Bệnh viện chuyển đến'
                            }
                            className="w-full h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                          />
                        )}
                      </div>
                      <div className="flex items-start gap-2">
                        <AutoExpandField
                          allowNewlines
                          value={r.note}
                          onChange={(e) =>
                            setRows((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, note: e.target.value } : item
                              )
                            )
                          }
                          placeholder={
                            isTransferDisposition(disposition)
                              ? 'Chẩn đoán / Lý do chuyển...'
                              : 'Ghi chú ra viện (đơn thuốc, hẹn tái khám...)'
                          }
                          className="flex-1 h-9 px-2.5 sm:px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                        />
                        {!editing && rows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="h-9 text-xs text-red-600 px-2 shrink-0"
                          >
                            Xóa
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {!editing && (
                  <button
                    type="button"
                    onClick={() => setRows((prev) => [...prev, createEmptyDischargeRow()])}
                    className="w-full h-9 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:border-violet-500"
                  >
                    + Thêm bệnh nhân khác
                  </button>
                )}
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving
                    ? 'Đang lưu...'
                    : disposition === 'transfer_dept'
                      ? 'Lưu chuyển khoa'
                      : disposition === 'transfer_hosp'
                        ? 'Lưu chuyển viện'
                        : 'Lưu ra viện'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
