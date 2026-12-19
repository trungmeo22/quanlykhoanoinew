import React, { useEffect, useMemo, useState } from 'react';
import { addHours, differenceInMinutes, format, parseISO } from 'date-fns';
import { doc, updateDoc } from 'firebase/firestore';
import { AlertTriangle, ArrowRight, Check } from 'lucide-react';
import { db } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { HolterRecord } from '../types';

function safeParseDate(iso?: string): Date | null {
  if (!iso) return null;
  const d = parseISO(iso);
  return isNaN(d.getTime()) ? null : d;
}

function calculateHolterStats(records: HolterRecord[], totalMachines: number, now: Date) {
  const relevantRecords = records.filter(
    (r) => r.status === 'Đang lắp' || r.status === 'Chưa lắp'
  );
  const dangDeo = records.filter((r) => r.status === 'Đang lắp').length;
  const dangCho = records.filter((r) => r.status === 'Chưa lắp').length;

  // Occupied machines:
  // 1. All machines currently worn ('Đang lắp') regardless of schedule
  // 2. Scheduled machines ('Chưa lắp') whose 24h window covers now
  const occupiedMachines = relevantRecords.filter((r) => {
    if (r.status === 'Đang lắp') return true;
    const start = safeParseDate(r.scheduledDate);
    if (!start) return false;
    const end = addHours(start, 24);
    return now >= start && now < end;
  }).length;

  const mayTrong = Math.max(0, totalMachines - occupiedMachines);
  let khiNaoTrong = 'Sẵn sàng';

  if (mayTrong === 0) {
    const datedRecords = relevantRecords
      .map((r) => ({ r, start: safeParseDate(r.scheduledDate) }))
      .filter((item): item is { r: HolterRecord; start: Date } => item.start !== null);

    const getEffectiveEnd = (item: { r: HolterRecord; start: Date }) => {
      const end = addHours(item.start, 24);
      if (item.r.status === 'Đang lắp' && end <= now) {
        return now;
      }
      return end;
    };

    const isValidSlot = (S: Date) => {
      const E = addHours(S, 24);
      const checkPoints = new Set<number>();
      checkPoints.add(S.getTime());
      checkPoints.add(E.getTime());

      datedRecords.forEach((item) => {
        const rStart = item.start.getTime();
        const rEnd = getEffectiveEnd(item).getTime();
        if (rStart > S.getTime() && rStart < E.getTime()) checkPoints.add(rStart);
        if (rEnd > S.getTime() && rEnd < E.getTime()) checkPoints.add(rEnd);
      });

      for (const timeMs of Array.from(checkPoints)) {
        const t = new Date(timeMs);
        const activeCount = datedRecords.filter((item) => {
          const end = getEffectiveEnd(item);
          return t >= item.start && t < end;
        }).length;

        if (activeCount >= totalMachines) return false;
      }
      return true;
    };

    const potentialStarts = datedRecords
      .map((item) => getEffectiveEnd(item))
      .filter((t) => t >= now)
      .sort((a, b) => a.getTime() - b.getTime());

    let found = false;
    for (const S of [now, ...potentialStarts]) {
      if (isValidSlot(S)) {
        khiNaoTrong = format(S, 'HH:mm dd/MM/yyyy');
        found = true;
        break;
      }
    }
    if (!found) khiNaoTrong = 'Chưa xác định';
  }

  return { dangDeo, dangCho, mayTrong, khiNaoTrong };
}

export default function HolterQuickPanel() {
  const { haRecords, ecgRecords, navigateTo } = useWardData();
  const { haMachines, ecgMachines } = useSettings();
  const { showToast } = useToast();

  const [nowTick, setNowTick] = useState(() => Date.now());
  const [completingId, setCompletingId] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60000);
    return () => window.clearInterval(id);
  }, []);

  const now = useMemo(() => new Date(nowTick), [nowTick]);

  const haStats = useMemo(
    () => calculateHolterStats(haRecords, haMachines, now),
    [haRecords, haMachines, now]
  );
  const ecgStats = useMemo(
    () => calculateHolterStats(ecgRecords, ecgMachines, now),
    [ecgRecords, ecgMachines, now]
  );

  const overdueRecords = useMemo(() => {
    const all = [...haRecords, ...ecgRecords];
    return all
      .filter((r) => {
        if (r.status !== 'Đang lắp') return false;
        const start = safeParseDate(r.scheduledDate);
        if (!start) return false;
        return now.getTime() >= addHours(start, 24).getTime();
      })
      .map((r) => {
        const start = safeParseDate(r.scheduledDate)!;
        const overdueMins = Math.max(0, differenceInMinutes(now, addHours(start, 24)));
        return { record: r, overdueMins };
      })
      .sort((a, b) => b.overdueMins - a.overdueMins);
  }, [haRecords, ecgRecords, now]);

  const handleQuickRemove = async (rec: HolterRecord) => {
    setCompletingId(rec.id);
    try {
      await updateDoc(doc(db, 'holter_records', rec.id), { status: 'Đã tháo' });
      showToast(`Đã xác nhận tháo Holter ${rec.type} cho ${rec.patientName}.`);
    } catch (err) {
      console.error(err);
      showToast('Không thể cập nhật trạng thái Holter.', 'error');
    } finally {
      setCompletingId(null);
    }
  };

  const renderNextFree = (value: string) => {
    if (value === 'Sẵn sàng') {
      return (
        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Sẵn sàng</span>
      );
    }
    if (value.includes(' ')) {
      const [timePart, datePart] = value.split(' ');
      return (
        <div className="font-mono text-xs sm:text-sm font-semibold text-red-600 dark:text-red-400 tabular-nums leading-tight">
          <div>{timePart}</div>
          <div className="text-[11px] font-medium opacity-85">{datePart}</div>
        </div>
      );
    }
    return (
      <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">{value}</span>
    );
  };

  return (
    <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl flex flex-col overflow-hidden shrink-0">
      {/* Header */}
      <div className="px-4 py-2.5 border-b border-[#EAE6F6] dark:border-[#242640] bg-[#F4F1FF]/80 dark:bg-violet-950/25 flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Tracking Holter
        </h2>
      </div>

      {/* Quick Tracking Table */}
      <div className="w-full overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800 bg-[#FAF9FE] dark:bg-slate-950/40">
                <th className="px-4 py-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400 w-1/3">
                  Trạng thái
                </th>
                <th className="px-3 py-2 text-[11px] font-semibold text-violet-600 dark:text-violet-400 text-center w-1/3">
                  <button
                    type="button"
                    onClick={() => navigateTo('holter_ha')}
                    className="hover:underline inline-flex items-center gap-1"
                  >
                    <span>Holter HA</span>
                    <span className="font-mono text-[10px] opacity-75">({haMachines})</span>
                  </button>
                </th>
                <th className="px-3 py-2 text-[11px] font-semibold text-violet-600 dark:text-violet-400 text-center w-1/3">
                  <button
                    type="button"
                    onClick={() => navigateTo('holter_ecg')}
                    className="hover:underline inline-flex items-center gap-1"
                  >
                    <span>Holter ECG</span>
                    <span className="font-mono text-[10px] opacity-75">({ecgMachines})</span>
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {/* Máy trống */}
              <tr className="bg-[#EDF5FF] dark:bg-sky-950/25">
                <td className="px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Máy trống
                </td>
                <td className="px-3 py-2 text-center font-mono text-base font-bold tabular-nums">
                  <span
                    className={
                      haStats.mayTrong > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {haStats.mayTrong}
                  </span>
                </td>
                <td className="px-3 py-2 text-center font-mono text-base font-bold tabular-nums">
                  <span
                    className={
                      ecgStats.mayTrong > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {ecgStats.mayTrong}
                  </span>
                </td>
              </tr>

              {/* Đang đeo */}
              <tr>
                <td className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
                  Đang đeo
                </td>
                <td className="px-3 py-2 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {haStats.dangDeo}
                </td>
                <td className="px-3 py-2 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {ecgStats.dangDeo}
                </td>
              </tr>

              {/* Đang chờ */}
              <tr>
                <td className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
                  Đang chờ
                </td>
                <td className="px-3 py-2 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {haStats.dangCho}
                </td>
                <td className="px-3 py-2 text-center font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {ecgStats.dangCho}
                </td>
              </tr>

              {/* Khi nào trống */}
              <tr>
                <td className="px-4 py-2 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
                  Khi nào trống
                </td>
                <td className="px-3 py-2 text-center text-xs sm:text-sm">
                  {renderNextFree(haStats.khiNaoTrong)}
                </td>
                <td className="px-3 py-2 text-center text-xs sm:text-sm">
                  {renderNextFree(ecgStats.khiNaoTrong)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

      {/* Overdue Removal Alert Strip */}
      {overdueRecords.length > 0 && (
        <div className="px-4 py-2.5 border-t border-rose-200 dark:border-rose-900/60 bg-rose-50/90 dark:bg-rose-950/30 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-700 dark:text-rose-300">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{overdueRecords.length} máy quá giờ tháo (24h)</span>
          </div>
          <div className="space-y-1">
            {overdueRecords.slice(0, 3).map(({ record, overdueMins }) => {
              const hours = Math.floor(overdueMins / 60);
              const mins = overdueMins % 60;
              const label = hours > 0 ? `quá ${hours}g${mins > 0 ? `${mins}p` : ''}` : `quá ${mins}p`;
              return (
                <div
                  key={record.id}
                  className="flex items-center justify-between gap-2 text-xs text-rose-900 dark:text-rose-100"
                >
                  <button
                    type="button"
                    onClick={() => navigateTo(record.type === 'ECG' ? 'holter_ecg' : 'holter_ha')}
                    className="min-w-0 truncate text-left hover:underline"
                  >
                    <span className="font-semibold">{record.type}</span> · {record.patientName}{' '}
                    <span className="text-rose-600 dark:text-rose-300 font-mono">({label})</span>
                  </button>
                  <button
                    type="button"
                    disabled={completingId === record.id}
                    onClick={() => handleQuickRemove(record)}
                    className="h-6 px-2 rounded-md bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                  >
                    <Check className="w-3 h-3" />
                    <span>Đã tháo</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Footer Quick Links */}
      <div className="px-5 py-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={() => navigateTo('holter_ha')}
          className="font-medium text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 inline-flex items-center gap-1"
        >
          <span>Holter HA</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => navigateTo('holter_ecg')}
          className="font-medium text-slate-600 dark:text-slate-400 hover:text-violet-600 dark:hover:text-violet-400 inline-flex items-center gap-1"
        >
          <span>Holter ECG</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}
