import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, query, setDoc, where } from 'firebase/firestore';
import { format, parseISO } from 'date-fns';
import {
  ArrowLeft,
  Plus,
  X,
  Trash2,
} from 'lucide-react';
import { db } from '../firebase';
import { AutoExpandField } from './AutoExpandField';
import { Time24Input } from './Time24Input';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { BGPatient, BGRecord } from '../types';
import {
  BG_SLOTS,
  BGAnySlot,
  buildDayMatrix,
  computeInsulinAdjustments,
  formatInsulinCompact,
  getBGLevel,
  getBGLevelClasses,
  mapTimeToSlot,
} from '../utils/bloodGlucoseHelpers';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

interface BloodGlucoseDetailProps {
  patient: BGPatient;
  onBack: () => void;
}

function SlotSparkline({ values }: { values: number[] }) {
  if (values.length === 0) {
    return <div className="h-7 flex items-center text-[11px] text-slate-300 dark:text-slate-700">—</div>;
  }

  const w = 112;
  const h = 28;
  const padX = 5;
  const padY = 5;
  const minVal = Math.min(...values, 4);
  const maxVal = Math.max(...values, 12);
  const span = Math.max(maxVal - minVal, 1);

  const pts = values.map((v, i) => {
    const x =
      values.length === 1
        ? w / 2
        : padX + (i / (values.length - 1)) * (w - padX * 2);
    const y = h - padY - ((v - minVal) / span) * (h - padY * 2);
    return { x, y, v, color: getBGLevelClasses(getBGLevel(v)).dotColor };
  });

  const linePoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath =
    pts.length >= 2
      ? `M ${pts[0].x.toFixed(1)},${h} L ${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')} L ${pts[pts.length - 1].x.toFixed(1)},${h} Z`
      : '';

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible shrink-0">
      {areaPath && <path d={areaPath} fill="rgba(124, 58, 237, 0.12)" />}
      {pts.length >= 2 && (
        <polyline
          fill="none"
          stroke="#7c3aed"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={linePoints}
        />
      )}
      {pts.map((p, idx) => (
        <circle key={idx} cx={p.x} cy={p.y} r="2.6" fill={p.color} />
      ))}
    </svg>
  );
}

export default function BloodGlucoseDetail({ patient, onBack }: BloodGlucoseDetailProps) {
  const { showToast } = useToast();
  const { confirmDelete: askConfirmDelete } = useConfirmDelete();
  const [records, setRecords] = useState<BGRecord[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<BGRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');

  // Form states
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [time, setTime] = useState('06:00');
  const [isOtherSlot, setIsOtherSlot] = useState(false);
  const [testResult, setTestResult] = useState<string>('');
  const [insulinType, setInsulinType] = useState('');
  const [dose, setDose] = useState<string>('');
  const [note, setNote] = useState('');
  const timeInputRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    const q = query(collection(db, 'bg_records'), where('patientId', '==', patient.id), limit(150));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...(d.data() as BGRecord), id: d.id }));
        list.sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
        setRecords(list);
      },
      (err) => console.error('bg_records listener error:', err)
    );
    return () => unsub();
  }, [patient.id]);

  // All day rows (descending: newest day on top)
  const allDayRows = useMemo(() => buildDayMatrix(records), [records]);

  const filteredRows = allDayRows;

  const rangeDateSpan = useMemo(() => {
    if (filteredRows.length === 0) return '';
    const newest = filteredRows[0].date;
    const oldest = filteredRows[filteredRows.length - 1].date;
    const d1 = parseISO(oldest);
    const d2 = parseISO(newest);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return '';
    if (oldest === newest) return format(d2, 'dd/MM/yyyy');
    return `${format(d1, 'dd/MM')} – ${format(d2, 'dd/MM/yyyy')} (${filteredRows.length} ngày)`;
  }, [filteredRows]);

  // Sparkline trend per time slot (chronological oldest -> newest)
  const slotTrends = useMemo(() => {
    const asc = [...filteredRows].reverse();
    return BG_SLOTS.map((slot) => {
      const values: number[] = [];
      asc.forEach((row) => {
        const recs = row.slots[slot.id];
        const last = recs[recs.length - 1];
        if (last && last.testResult !== '' && last.testResult !== undefined) {
          const n = Number(last.testResult);
          if (!isNaN(n) && n > 0) values.push(n);
        }
      });
      const first = values.length > 0 ? values[0] : null;
      const latest = values.length > 0 ? values[values.length - 1] : null;
      const delta = first !== null && latest !== null && values.length >= 2 ? latest - first : null;
      return { ...slot, values, first, latest, delta };
    });
  }, [filteredRows]);

  // Insulin adjustment history
  const insulinHistory = useMemo(() => computeInsulinAdjustments(allDayRows).slice(0, 6), [allDayRows]);

  const openAdd = (prefillDate?: string, prefillSlot?: BGAnySlot) => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('bg_records');
    setDate(prefillDate || format(new Date(), 'yyyy-MM-dd'));
    if (prefillSlot === 'other') {
      setIsOtherSlot(true);
      setTime(format(new Date(), 'HH:mm'));
    } else {
      setIsOtherSlot(false);
      setTime(prefillSlot || '06:00');
    }
    setTestResult('');
    setInsulinType('');
    setDose('');
    setNote('');
    setShowAdd(true);
  };

  const openEdit = (r: BGRecord) => {
    setEditing(r);
    draftIdRef.current = r.id;
    setDate(r.date);
    setTime(r.time || '06:00');
    setIsOtherSlot(r.slotType === 'other');
    setTestResult(r.testResult !== undefined && r.testResult !== '' ? String(r.testResult) : '');
    setInsulinType(r.insulinType || '');
    setDose(r.dose !== undefined && r.dose !== '' ? String(r.dose) : '');
    setNote(r.note || '');
    setShowAdd(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await runWithLock(async () => {
      setSaving(true);
      try {
        const payload = {
          patientId: patient.id,
          date,
          time,
          slotType: isOtherSlot ? ('other' as const) : mapTimeToSlot(time),
          testResult: testResult === '' ? '' : Number(testResult),
          insulinType: insulinType.trim(),
          dose: dose === '' ? '' : Number(dose),
          note: note.trim(),
          createdAt: editing?.createdAt || new Date().toISOString(),
        };
        const targetId = editing?.id || draftIdRef.current || createDraftDocId('bg_records');
        draftIdRef.current = targetId;
        await setDoc(doc(db, 'bg_records', targetId), payload, { merge: true });
        showToast(editing ? 'Đã cập nhật chỉ số đường huyết.' : 'Đã lưu chỉ số đường huyết mới.');
        setShowAdd(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu dữ liệu đường huyết.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleDeleteEditing = () => {
    if (!editing) return;
    const target = editing;
    askConfirmDelete({
      title: 'Xóa mốc đường huyết?',
      description: `Chỉ số lúc ${target.time || '—'} ngày ${target.date || '—'} của ${patient.name} sẽ bị xóa. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        setSaving(true);
        try {
          await deleteDoc(doc(db, 'bg_records', target.id));
          setShowAdd(false);
          setEditing(null);
          showToast('Đã xóa bản ghi đường huyết.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa bản ghi.', 'error');
        } finally {
          setSaving(false);
        }
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#EAE6F6] dark:border-slate-800 bg-white dark:bg-[#111325] inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:border-violet-500 shrink-0"
            aria-label="Quay lại"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 truncate">
              {patient.name}
            </h2>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
              Phòng {patient.room || '—'} · BS {patient.doctor || '—'}
              {rangeDateSpan ? ` · ${rangeDateSpan}` : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openAdd()}
            className="h-9 px-3.5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Nhập đường huyết</span>
          </button>
        </div>
      </div>

      {/* Main Responsive Split: Table (8 cols) + Trends & Insulin History (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Matrix Table */}
        <div className="lg:col-span-8 space-y-3">
          {filteredRows.length === 0 ? (
            <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có dữ liệu đường huyết</p>
              <button
                type="button"
                onClick={() => openAdd()}
                className="mt-3 h-9 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Nhập chỉ số đầu tiên</span>
              </button>
            </div>
          ) : (
            <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl overflow-hidden">
              {/* Mobile single-frame layout (no horizontal scroll) */}
              <div className="sm:hidden divide-y divide-[#F1EEF9] dark:divide-slate-800">
                {filteredRows.map((row) => (
                  <div key={row.date} className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                          {row.ddmm}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {row.weekdayFull}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAdd(row.date, 'other')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-violet-700 dark:text-violet-300 bg-[#F3EEFF] dark:bg-violet-950/40 hover:bg-[#EAE2FF] dark:hover:bg-violet-900/40 transition-colors"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Mốc khác</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-4 gap-1.5">
                      {BG_SLOTS.map((slot) => {
                        const cellRecs = row.slots[slot.id];
                        if (cellRecs.length === 0) {
                          return (
                            <button
                              key={slot.id}
                              type="button"
                              onClick={() => openAdd(row.date, slot.id)}
                              className="min-h-[54px] rounded-xl bg-[#FAF8FF] dark:bg-slate-950/50 border border-dashed border-[#E5E0F5] dark:border-slate-800 flex flex-col items-center justify-center gap-0.5 text-slate-400 dark:text-slate-600 hover:border-violet-300 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                              aria-label={`Thêm ${row.ddmm} ${slot.timeLabel}`}
                            >
                              <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                {slot.timeLabel}
                              </span>
                              <span className="font-mono text-xs leading-none">—</span>
                            </button>
                          );
                        }

                        return (
                          <div key={slot.id} className="space-y-1">
                            {cellRecs.map((rec) => {
                              const level = getBGLevel(rec.testResult);
                              const cls = getBGLevelClasses(level);
                              const insText = formatInsulinCompact(rec);
                              const hasVal =
                                rec.testResult !== undefined && rec.testResult !== '';

                              return (
                                <button
                                  key={rec.id}
                                  type="button"
                                  onClick={() => openEdit(rec)}
                                  className={`w-full min-h-[54px] rounded-xl px-1 py-1.5 flex flex-col items-center justify-center text-center transition-all hover:ring-1 hover:ring-violet-500/40 ${cls.pillBg}`}
                                >
                                  <span className="font-mono text-[10px] font-medium text-slate-500 dark:text-slate-400 leading-none mb-0.5">
                                    {slot.timeLabel}
                                  </span>
                                  <span
                                    className={`font-mono text-sm font-bold tabular-nums leading-tight ${cls.text}`}
                                  >
                                    {hasVal ? rec.testResult : '—'}
                                  </span>
                                  {insText && (
                                    <span className="mt-0.5 max-w-full truncate text-[10px] leading-tight text-slate-600 dark:text-slate-300 font-medium px-0.5">
                                      {insText}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>

                    {row.otherRecords.length > 0 && (
                      <div className="pt-1 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-violet-600 dark:text-violet-400 mr-0.5">
                          Đột xuất:
                        </span>
                        {row.otherRecords.map((rec) => {
                          const level = getBGLevel(rec.testResult);
                          const cls = getBGLevelClasses(level);
                          const insText = formatInsulinCompact(rec);
                          const hasVal =
                            rec.testResult !== undefined && rec.testResult !== '';

                          return (
                            <button
                              key={rec.id}
                              type="button"
                              onClick={() => openEdit(rec)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs transition-all hover:ring-1 hover:ring-violet-500/40 ${cls.pillBg}`}
                            >
                              <span className="font-mono text-[11px] font-semibold text-violet-600 dark:text-violet-400 tabular-nums">
                                {rec.time || '—'}
                              </span>
                              <span className={`font-mono font-bold tabular-nums ${cls.text}`}>
                                {hasVal ? rec.testResult : '—'}
                              </span>
                              {insText && (
                                <span className="text-[10px] text-slate-600 dark:text-slate-300 font-medium">
                                  · {insText}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop full-width table (no horizontal scroll) */}
              <div className="hidden sm:block">
                <table className="w-full table-fixed border-collapse">
                  <thead>
                    <tr className="bg-[#F7F4FF] dark:bg-slate-950/60 border-b border-[#EAE6F6] dark:border-slate-800">
                      <th className="w-[82px] md:w-[96px] py-2.5 px-3 md:px-4 text-left text-xs font-bold text-slate-600 dark:text-slate-300">
                        Ngày
                      </th>
                      {BG_SLOTS.map((slot) => (
                        <th
                          key={slot.id}
                          className="py-2.5 px-1.5 md:px-2 text-center text-xs font-mono font-bold text-slate-700 dark:text-slate-200"
                        >
                          {slot.shortLabel}
                        </th>
                      ))}
                      <th className="py-2.5 px-1.5 md:px-2 text-center text-xs font-bold text-violet-600 dark:text-violet-400">
                        Mốc khác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredRows.map((row) => (
                      <tr key={row.date} className="hover:bg-slate-50/40 dark:hover:bg-slate-800/20">
                        <td className="py-2.5 px-3 md:px-4 align-middle border-r border-slate-100 dark:border-slate-800/80">
                          <div className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                            {row.ddmm}
                          </div>
                          <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {row.weekdayFull}
                          </div>
                        </td>

                        {BG_SLOTS.map((slot) => {
                          const cellRecs = row.slots[slot.id];
                          if (cellRecs.length === 0) {
                            return (
                              <td
                                key={slot.id}
                                className="p-1.5 md:p-2 align-middle text-center border-r border-slate-100 dark:border-slate-800/70"
                              >
                                <button
                                  type="button"
                                  onClick={() => openAdd(row.date, slot.id)}
                                  className="w-full min-h-[48px] rounded-xl flex items-center justify-center text-slate-300 dark:text-slate-700 hover:bg-[#F3EEFF]/80 dark:hover:bg-slate-800/50 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                                  aria-label={`Thêm ${row.ddmm} ${slot.timeLabel}`}
                                >
                                  <span className="font-mono text-xs">—</span>
                                </button>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={slot.id}
                              className="p-1.5 md:p-2 align-middle text-center border-r border-slate-100 dark:border-slate-800/70"
                            >
                              <div className="space-y-1.5">
                                {cellRecs.map((rec) => {
                                  const level = getBGLevel(rec.testResult);
                                  const cls = getBGLevelClasses(level);
                                  const insText = formatInsulinCompact(rec);
                                  const hasVal =
                                    rec.testResult !== undefined && rec.testResult !== '';

                                  return (
                                    <button
                                      key={rec.id}
                                      type="button"
                                      onClick={() => openEdit(rec)}
                                      className="w-full rounded-xl p-1 md:p-1.5 hover:ring-1 hover:ring-violet-500/40 transition-all text-center group"
                                    >
                                      <div
                                        className={`rounded-lg py-1 px-1.5 md:px-2 font-mono text-sm md:text-[15px] font-bold tabular-nums leading-tight ${cls.pillBg} ${cls.text}`}
                                      >
                                        {hasVal ? rec.testResult : '—'}
                                        {hasVal && (
                                          <span className="hidden md:inline text-[10px] font-sans font-medium opacity-75 ml-0.5">
                                            mmol/L
                                          </span>
                                        )}
                                      </div>
                                      <div
                                        className={`mt-1 text-[10px] md:text-[11px] leading-tight truncate px-0.5 ${
                                          insText
                                            ? 'text-slate-700 dark:text-slate-300 font-medium'
                                            : 'text-slate-400 dark:text-slate-600'
                                        }`}
                                      >
                                        {insText || 'Không dùng'}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          );
                        })}

                        {/* Ad-hoc / Mốc khác column */}
                        <td className="p-1.5 md:p-2 align-middle text-center">
                          {row.otherRecords.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => openAdd(row.date, 'other')}
                              className="w-full min-h-[48px] rounded-xl flex items-center justify-center text-slate-300 dark:text-slate-700 hover:bg-[#F3EEFF]/80 dark:hover:bg-violet-950/30 hover:text-violet-600 dark:hover:text-violet-400 transition-colors"
                              aria-label={`Thêm ${row.ddmm} mốc khác`}
                            >
                              <span className="font-mono text-xs">—</span>
                            </button>
                          ) : (
                            <div className="space-y-1">
                              {row.otherRecords.map((rec) => {
                                const level = getBGLevel(rec.testResult);
                                const cls = getBGLevelClasses(level);
                                const insText = formatInsulinCompact(rec);
                                const hasVal =
                                  rec.testResult !== undefined && rec.testResult !== '';

                                return (
                                  <button
                                    key={rec.id}
                                    type="button"
                                    onClick={() => openEdit(rec)}
                                    className="w-full rounded-xl p-1 hover:ring-1 hover:ring-violet-500/40 transition-all text-center"
                                  >
                                    <div className="font-mono text-[10px] text-violet-600 dark:text-violet-400 font-semibold tabular-nums leading-none mb-0.5">
                                      {rec.time || '—'}
                                    </div>
                                    <div
                                      className={`rounded-lg py-0.5 px-1.5 font-mono text-sm font-bold tabular-nums leading-tight ${cls.pillBg} ${cls.text}`}
                                    >
                                      {hasVal ? rec.testResult : '—'}
                                    </div>
                                    {insText && (
                                      <div className="mt-0.5 text-[10px] leading-tight truncate text-slate-600 dark:text-slate-300 font-medium">
                                        {insText}
                                      </div>
                                    )}
                                  </button>
                                );
                              })}
                              <button
                                type="button"
                                onClick={() => openAdd(row.date, 'other')}
                                className="w-full py-0.5 rounded-lg text-[10px] font-semibold text-violet-600 dark:text-violet-400 hover:bg-[#F3EEFF] dark:hover:bg-violet-950/40 transition-colors"
                              >
                                + Thêm
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Trends per Time Slot + Insulin Adjustment History */}
        <div className="lg:col-span-4 space-y-4">
          {/* Trend per time slot */}
          <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
              Xu hướng theo thời điểm
            </h3>
            <div className="divide-y divide-[#F1EEF9] dark:divide-slate-800">
              {slotTrends.map((t) => {
                const deltaImproved =
                  t.delta !== null &&
                  ((t.delta < 0 && (t.first ?? 0) >= 8.5) || (t.delta > 0 && (t.first ?? 0) < 4.4));
                return (
                  <div
                    key={t.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                  >
                    <span className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 w-9 shrink-0">
                      {t.shortLabel}
                    </span>

                    <SlotSparkline values={t.values} />

                    <div className="text-right font-mono tabular-nums min-w-[78px] shrink-0">
                      {t.latest !== null ? (
                        <>
                          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                            {t.first !== null && t.values.length >= 2
                              ? `${t.first.toFixed(1)} → ${t.latest.toFixed(1)}`
                              : t.latest.toFixed(1)}
                          </div>
                          {t.delta !== null && (
                            <div
                              className={`text-[11px] font-semibold ${
                                t.delta === 0
                                  ? 'text-slate-400'
                                  : deltaImproved
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : t.delta < 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {t.delta > 0 ? `↑ ${t.delta.toFixed(1)}` : t.delta < 0 ? `↓ ${Math.abs(t.delta).toFixed(1)}` : '0.0'}
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-slate-300 dark:text-slate-700">—</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Insulin Adjustment History */}
          <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-3">
              Lịch sử điều chỉnh insulin
            </h3>
            {insulinHistory.length === 0 ? (
              <p className="text-xs text-slate-400 dark:text-slate-500">Chưa có thay đổi liều</p>
            ) : (
              <ul className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                {insulinHistory.map((item) => (
                  <li key={item.id} className="flex items-baseline gap-2">
                    <span className="font-mono font-semibold text-violet-600 dark:text-violet-400 shrink-0 tabular-nums">
                      {item.ddmm}:
                    </span>
                    <span>{item.summary}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>

      {/* Add/Edit Record Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowAdd(false)}
          />
          <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? 'Cập nhật đường huyết' : 'Nhập đường huyết & Insulin'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Ngày
                    </label>
                    <input
                      type="date"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Giờ đo
                    </label>
                    <Time24Input
                      focusRef={timeInputRef}
                      value={time}
                      onChange={setTime}
                      highlighted={isOtherSlot}
                      ariaLabel="Giờ đo đường huyết (24 giờ)"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {BG_SLOTS.map((slot) => (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => {
                        setIsOtherSlot(false);
                        setTime(slot.id);
                      }}
                      className={`flex-1 h-8 rounded-lg text-xs font-mono font-semibold border transition-colors whitespace-nowrap ${
                        !isOtherSlot && time === slot.id
                          ? 'bg-violet-600 border-violet-600 text-white dark:bg-violet-500 dark:border-violet-500'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {slot.timeLabel}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setIsOtherSlot(true);
                      if (BG_SLOTS.some((s) => s.id === time)) {
                        setTime(format(new Date(), 'HH:mm'));
                      }
                      window.requestAnimationFrame(() => timeInputRef.current?.focus());
                    }}
                    className={`h-8 px-2.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                      isOtherSlot
                        ? 'bg-violet-600 border-violet-600 text-white dark:bg-violet-500 dark:border-violet-500'
                        : 'border-slate-200 dark:border-slate-700 text-violet-600 dark:text-violet-400 hover:border-violet-400'
                    }`}
                  >
                    Mốc khác
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Đường huyết (mmol/L)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={testResult}
                    onChange={(e) => setTestResult(e.target.value)}
                    placeholder="7.4"
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Loại Insulin
                    </label>
                    <AutoExpandField
                      value={insulinType}
                      onChange={(e) => setInsulinType(e.target.value)}
                      placeholder="Actrapid, Lantus..."
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Liều (U)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={dose}
                      onChange={(e) => setDose(e.target.value)}
                      placeholder="4"
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ghi chú
                  </label>
                  <AutoExpandField
                    allowNewlines
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-2 shrink-0 pb-safe">
                {editing ? (
                  <button
                    type="button"
                    onClick={handleDeleteEditing}
                    disabled={saving}
                    className="h-9 sm:h-10 px-3 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAdd(false)}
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
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
