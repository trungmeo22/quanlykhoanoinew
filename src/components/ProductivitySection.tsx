import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  isWithinInterval,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useWardData } from '../context/WardDataContext';

function normalizeName(name?: string): string {
  return (name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function safeParseDate(str?: string): Date | null {
  if (!str) return null;
  const parsed = parseISO(str);
  if (!isNaN(parsed.getTime())) {
    return startOfDay(parsed);
  }
  const fallback = parseISO(str.slice(0, 10));
  return isNaN(fallback.getTime()) ? null : startOfDay(fallback);
}

export default function ProductivitySection({ standalone = false }: { standalone?: boolean }) {
  const { dutyReports, dailyDutyReports, newVitals, presentPatients, discharges, targets } =
    useWardData();
  const [timeRange, setTimeRange] = useState<'day' | 'week' | 'month'>('day');
  const chartScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = chartScrollRef.current;
    if (!el || timeRange !== 'day') return;
    el.scrollLeft = el.scrollWidth;
  }, [timeRange, dailyDutyReports.length]);

  // Combined Chart: Bar = Hiện diện, Lines = Vào viện & Ra viện
  const chartData = useMemo(() => {
    const now = new Date();
    const list: {
      name: string;
      fullLabel: string;
      patientRemaining: number;
      patientIn: number;
      patientOut: number;
    }[] = [];

    if (timeRange === 'day') {
      for (let i = 13; i >= 0; i--) {
        const d = subDays(now, i);
        const key = format(d, 'yyyy-MM-dd');
        const rep = dailyDutyReports.find((r) => r.date === key);
        list.push({
          name: format(d, 'dd/MM'),
          fullLabel: format(d, 'dd/MM/yyyy'),
          patientRemaining: rep?.patientRemaining || 0,
          patientIn: rep?.patientIn || 0,
          patientOut: rep?.patientOut || 0,
        });
      }
    } else if (timeRange === 'week') {
      for (let i = 5; i >= 0; i--) {
        const ref = subWeeks(now, i);
        const start = startOfWeek(ref, { weekStartsOn: 1 });
        const end = endOfWeek(ref, { weekStartsOn: 1 });
        const inWeek = dailyDutyReports.filter((r) => {
          const d = safeParseDate(r.date);
          return d ? isWithinInterval(d, { start, end }) : false;
        });
        list.push({
          name: i === 0 ? 'Tuần này' : format(start, 'dd/MM'),
          fullLabel: `${format(start, 'dd/MM')} – ${format(end, 'dd/MM/yyyy')}`,
          patientRemaining:
            inWeek.length > 0
              ? Math.round(inWeek.reduce((s, r) => s + r.patientRemaining, 0) / inWeek.length)
              : 0,
          patientIn: inWeek.reduce((s, r) => s + r.patientIn, 0),
          patientOut: inWeek.reduce((s, r) => s + r.patientOut, 0),
        });
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const ref = subMonths(now, i);
        const start = startOfMonth(ref);
        const end = endOfMonth(ref);
        const inMonth = dailyDutyReports.filter((r) => {
          const d = safeParseDate(r.date);
          return d ? isWithinInterval(d, { start, end }) : false;
        });
        list.push({
          name: format(start, 'MM/yy'),
          fullLabel: `Tháng ${format(start, 'MM/yyyy')}`,
          patientRemaining:
            inMonth.length > 0
              ? Math.round(inMonth.reduce((s, r) => s + r.patientRemaining, 0) / inMonth.length)
              : 0,
          patientIn: inMonth.reduce((s, r) => s + r.patientIn, 0),
          patientOut: inMonth.reduce((s, r) => s + r.patientOut, 0),
        });
      }
    }

    return list;
  }, [dailyDutyReports, timeRange]);

  // Period summary (Vào, Ra, Hiện diện TB)
  const periodMetrics = useMemo(() => {
    const now = new Date();
    const cutoff =
      timeRange === 'day'
        ? subDays(now, 14)
        : timeRange === 'week'
          ? subWeeks(now, 6)
          : subMonths(now, 6);

    const scoped = dailyDutyReports.filter((r) => {
      const d = safeParseDate(r.date);
      return d ? d >= cutoff : false;
    });

    const totalIn = scoped.reduce((s, r) => s + r.patientIn, 0);
    const totalOut = scoped.reduce((s, r) => s + r.patientOut, 0);
    const totalBedDays = scoped.reduce((s, r) => s + r.patientRemaining, 0);
    const avgBed = scoped.length > 0 ? totalBedDays / scoped.length : 0;
    const occupancy = targets.bedTarget > 0 ? (avgBed / targets.bedTarget) * 100 : 0;

    return { totalIn, totalOut, totalBedDays, avgBed, occupancy, reportDays: scoped.length };
  }, [dailyDutyReports, timeRange, targets.bedTarget]);

  // Average Bed Days (Ngày giường trung bình) = average hospital stay (ngày ra - ngày vào) of reported discharge cases
  const avgBedDaysInfo = useMemo(() => {
    const admitMap = new Map<string, Date[]>();
    const addAdmit = (name: string | undefined, dateStr: string | undefined) => {
      const key = normalizeName(name);
      const d = safeParseDate(dateStr);
      if (!key || !d) return;
      const arr = admitMap.get(key) || [];
      arr.push(d);
      admitMap.set(key, arr);
    };

    presentPatients.forEach((p) => {
      addAdmit(p.patientName, p.admittedAt || p.createdAt);
    });
    dutyReports.forEach((rep) => {
      (rep.newPatients || []).forEach((np) => addAdmit(np.name, rep.date));
    });
    newVitals.forEach((nv) => {
      addAdmit(nv.patientName, nv.datetime);
    });

    admitMap.forEach((dates) => dates.sort((a, b) => a.getTime() - b.getTime()));

    // Collect all reported discharge cases (from discharge_records + any discharged present_patients not yet in discharges)
    const dischargeCases: { nameKey: string; outDate: Date; explicitAdmit: Date | null }[] = [];
    const seenKeys = new Set<string>();

    discharges.forEach((dc) => {
      const nameKey = normalizeName(dc.patientName);
      const outDate = safeParseDate(dc.date || dc.scheduledAt);
      if (!nameKey || !outDate) return;
      seenKeys.add(`${nameKey}|${format(outDate, 'yyyy-MM-dd')}`);
      dischargeCases.push({
        nameKey,
        outDate,
        explicitAdmit: safeParseDate(dc.admittedAt),
      });
    });

    presentPatients.forEach((p) => {
      if (p.status !== 'discharged') return;
      const nameKey = normalizeName(p.patientName);
      const outDate = safeParseDate(p.removeAt || p.dischargedAt);
      if (!nameKey || !outDate) return;
      const dedupKey = `${nameKey}|${format(outDate, 'yyyy-MM-dd')}`;
      if (seenKeys.has(dedupKey)) return;
      seenKeys.add(dedupKey);
      dischargeCases.push({
        nameKey,
        outDate,
        explicitAdmit: safeParseDate(p.admittedAt || p.createdAt),
      });
    });

    const now = startOfDay(new Date());
    const cutoff =
      timeRange === 'day'
        ? subDays(now, 14)
        : timeRange === 'week'
          ? subWeeks(now, 6)
          : subMonths(now, 6);

    const calcPairs = (restrictCutoff: boolean) => {
      const durations: number[] = [];
      dischargeCases.forEach((item) => {
        if (restrictCutoff && item.outDate < cutoff) return;

        let admitDate: Date | null = null;
        if (item.explicitAdmit) {
          const diff = differenceInCalendarDays(item.outDate, item.explicitAdmit);
          if (diff >= 0 && diff <= 180) {
            admitDate = item.explicitAdmit;
          }
        }

        if (!admitDate) {
          const admits = admitMap.get(item.nameKey);
          if (admits && admits.length > 0) {
            for (let i = admits.length - 1; i >= 0; i--) {
              const diff = differenceInCalendarDays(item.outDate, admits[i]);
              if (diff >= 0 && diff <= 180) {
                admitDate = admits[i];
                break;
              }
            }
          }
        }

        if (admitDate) {
          const stay = Math.max(1, differenceInCalendarDays(item.outDate, admitDate));
          durations.push(stay);
        }
      });
      return durations;
    };

    let durations = calcPairs(true);
    if (durations.length === 0) {
      durations = calcPairs(false);
    }

    if (durations.length > 0) {
      const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
      return {
        value: avg,
        matchedCount: durations.length,
      };
    }

    return {
      value: 0,
      matchedCount: 0,
    };
  }, [dutyReports, newVitals, presentPatients, discharges, timeRange]);

  return (
    <section
      className={
        standalone
          ? 'space-y-4'
          : 'pt-5 border-t border-[#EAE6F6] dark:border-[#242640] space-y-4'
      }
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          className={
            standalone
              ? 'text-xl font-bold text-slate-900 dark:text-slate-100'
              : 'text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100'
          }
        >
          Năng suất khoa
        </h2>

        <div className="inline-flex p-0.5 rounded-lg bg-[#EFEAFA] dark:bg-slate-800">
          {(
            [
              { id: 'day', label: 'Ngày' },
              { id: 'week', label: 'Tuần' },
              { id: 'month', label: 'Tháng' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTimeRange(t.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                timeRange === t.id
                  ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Productivity KPIs — Pastel Color-Coded Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <div className="p-4 rounded-2xl bg-[#F3EEFF] dark:bg-violet-950/25 border border-[#E3DAFD] dark:border-violet-900/45">
          <div className="text-xs font-semibold text-violet-900/75 dark:text-violet-300">
            Ngày giường trung bình
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-violet-700 dark:text-violet-300">
            {avgBedDaysInfo.value > 0 ? avgBedDaysInfo.value.toFixed(1) : '—'}
            {avgBedDaysInfo.value > 0 && (
              <span className="text-xs font-sans font-medium text-violet-600/70 dark:text-violet-400/70 ml-1">
                ngày
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-violet-800/65 dark:text-violet-300/65 tabular-nums">
            {avgBedDaysInfo.matchedCount > 0
              ? `${avgBedDaysInfo.matchedCount} ca báo ra viện`
              : 'Chưa có ca ra viện đủ ngày vào–ra'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#EBF4FF] dark:bg-sky-950/25 border border-[#D8E7FD] dark:border-sky-900/45">
          <div className="text-xs font-semibold text-sky-900/75 dark:text-sky-300">
            Hiện diện TB
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-sky-900 dark:text-sky-200">
            {periodMetrics.avgBed.toFixed(1)}
            <span className="text-sm font-normal text-sky-700/70 dark:text-sky-300/70">/{targets.bedTarget}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-sky-800/65 dark:text-sky-300/65 tabular-nums">
            Công suất {periodMetrics.occupancy.toFixed(0)}%
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#ECFBF3] dark:bg-emerald-950/25 border border-[#D3F3E2] dark:border-emerald-900/45">
          <div className="text-xs font-semibold text-emerald-900/75 dark:text-emerald-300">
            Vào / Ra ({timeRange === 'day' ? '14N' : timeRange === 'week' ? '6T' : '6Th'})
          </div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">
            <span className="text-emerald-700 dark:text-emerald-400">+{periodMetrics.totalIn}</span>
            <span className="text-slate-300 dark:text-slate-700 mx-1">/</span>
            <span className="text-amber-600 dark:text-amber-400">-{periodMetrics.totalOut}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-emerald-900/65 dark:text-emerald-300/65 tabular-nums">
            {periodMetrics.reportDays} báo cáo
          </div>
        </div>
      </div>

      {/* Combined Chart: Bar = Hiện diện, Lines = Vào viện & Ra viện */}
      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Hiện diện, Vào viện & Ra viện
          </h3>
          <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
            Chỉ tiêu {targets.bedTarget} giường
          </span>
        </div>

        <div ref={chartScrollRef} className="overflow-x-auto no-scrollbar">
          <div className={`h-64 ${timeRange === 'day' ? 'min-w-[720px] sm:min-w-0 w-full' : 'w-full'}`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(139,92,246,0.12)" />
                <XAxis
                  dataKey="name"
                  interval={0}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="rem"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#7c3aed' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="flow"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={32}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #e4dff8',
                    fontSize: 12,
                  }}
                  labelFormatter={(label, payload) => payload?.[0]?.payload?.fullLabel || label}
                />
                <Bar
                  yAxisId="rem"
                  dataKey="patientRemaining"
                  name="Hiện diện"
                  fill="#8b5cf6"
                  fillOpacity={0.22}
                  stroke="#7c3aed"
                  strokeWidth={1}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={28}
                />
                <Line
                  yAxisId="flow"
                  type="monotone"
                  dataKey="patientIn"
                  name="Vào viện"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#10b981' }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  yAxisId="flow"
                  type="monotone"
                  dataKey="patientOut"
                  name="Ra viện"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#f59e0b' }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Fixed Legend & Mobile Swipe Hint */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-violet-500/25 border border-violet-600 inline-block" />
              <span>Hiện diện</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
              <span>Vào viện</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
              <span>Ra viện</span>
            </span>
          </div>
          {timeRange === 'day' && (
            <span className="sm:hidden text-[11px] text-slate-400 dark:text-slate-500">
              Vuốt ngang để xem trước / sau
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
