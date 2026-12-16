import React, { useMemo, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Plus, SlidersHorizontal, Trash2, Edit2, X } from 'lucide-react';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { DailyStatisticsReport, ProductivityTargets } from '../types';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

const PROCEDURE_META: { key: keyof Omit<DailyStatisticsReport, 'id' | 'date'>; label: string }[] = [
  { key: 'ultrasound', label: 'Siêu âm' },
  { key: 'holterHA', label: 'Holter HA' },
  { key: 'holterECG', label: 'Holter ECG' },
  { key: 'emg', label: 'Điện cơ (EMG)' },
  { key: 'respiratoryFunction', label: 'Chức năng hô hấp' },
  { key: 'jointInjection', label: 'Tiêm khớp' },
];

export default function ProductivityDashboard({ embedded = false }: { embedded?: boolean }) {
  const {
    dailyDutyReports,
    statsReports,
    targets,
    addStatsReport,
    updateStatsReport,
    deleteStatsReport,
    saveTargets,
  } = useWardData();
  const { showToast } = useToast();

  const [selectedMonth, setSelectedMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [showAddStats, setShowAddStats] = useState(false);
  const [editingStat, setEditingStat] = useState<DailyStatisticsReport | null>(null);
  const [showTargets, setShowTargets] = useState(false);
  const [saving, setSaving] = useState(false);
  const statSubmitLock = useSubmitLock();
  const targetsSubmitLock = useSubmitLock();
  const statDraftIdRef = useRef<string>('');

  const [statForm, setStatForm] = useState<Omit<DailyStatisticsReport, 'id'>>({
    date: format(new Date(), 'yyyy-MM-dd'),
    ultrasound: 0,
    holterHA: 0,
    holterECG: 0,
    emg: 0,
    respiratoryFunction: 0,
    jointInjection: 0,
  });

  const [targetForm, setTargetForm] = useState<ProductivityTargets>(targets);

  const monthDuty = useMemo(
    () => dailyDutyReports.filter((r) => r.date?.startsWith(selectedMonth)),
    [dailyDutyReports, selectedMonth]
  );

  const monthStats = useMemo(
    () => statsReports.filter((r) => r.date?.startsWith(selectedMonth)),
    [statsReports, selectedMonth]
  );

  const bedMetrics = useMemo(() => {
    if (monthDuty.length === 0) return { avgBed: 0, totalIn: 0, totalOut: 0, occupancy: 0 };
    const totalRem = monthDuty.reduce((acc, r) => acc + r.patientRemaining, 0);
    const totalIn = monthDuty.reduce((acc, r) => acc + r.patientIn, 0);
    const totalOut = monthDuty.reduce((acc, r) => acc + r.patientOut, 0);
    const avgBed = totalRem / monthDuty.length;
    const occupancy = targets.bedTarget > 0 ? (avgBed / targets.bedTarget) * 100 : 0;
    return { avgBed, totalIn, totalOut, occupancy };
  }, [monthDuty, targets.bedTarget]);

  const procedureTotals = useMemo(() => {
    const totals: Record<string, number> = {};
    PROCEDURE_META.forEach((m) => {
      totals[m.key] = monthStats.reduce((sum, r) => sum + (Number(r[m.key]) || 0), 0);
    });
    return totals;
  }, [monthStats]);

  const bedChartData = useMemo(() => {
    return monthDuty.map((r) => {
      const parsed = parseISO(r.date);
      return {
        label: !isNaN(parsed.getTime()) ? format(parsed, 'dd/MM') : r.date,
        remaining: r.patientRemaining,
        in: r.patientIn,
        out: r.patientOut,
      };
    });
  }, [monthDuty]);

  const openAddStat = () => {
    setEditingStat(null);
    statDraftIdRef.current = createDraftDocId('daily_statistics_reports');
    setStatForm({
      date: format(new Date(), 'yyyy-MM-dd'),
      ultrasound: 0,
      holterHA: 0,
      holterECG: 0,
      emg: 0,
      respiratoryFunction: 0,
      jointInjection: 0,
    });
    setShowAddStats(true);
  };

  const openEditStat = (r: DailyStatisticsReport) => {
    setEditingStat(r);
    statDraftIdRef.current = r.id;
    setStatForm({
      date: r.date,
      ultrasound: r.ultrasound || 0,
      holterHA: r.holterHA || 0,
      holterECG: r.holterECG || 0,
      emg: r.emg || 0,
      respiratoryFunction: r.respiratoryFunction || 0,
      jointInjection: r.jointInjection || 0,
    });
    setShowAddStats(true);
  };

  const handleSaveStat = async (e: React.FormEvent) => {
    e.preventDefault();
    await statSubmitLock.runWithLock(async () => {
      setSaving(true);
      try {
        if (editingStat) {
          await updateStatsReport(editingStat.id, statForm);
          showToast('Đã cập nhật số liệu thủ thuật.');
        } else {
          const targetId =
            statDraftIdRef.current || createDraftDocId('daily_statistics_reports');
          statDraftIdRef.current = targetId;
          await addStatsReport(statForm, targetId);
          showToast('Đã lưu thống kê thủ thuật trong ngày.');
        }
        setShowAddStats(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu thống kê.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleSaveTargets = async (e: React.FormEvent) => {
    e.preventDefault();
    await targetsSubmitLock.runWithLock(async () => {
      setSaving(true);
      try {
        await saveTargets(targetForm);
        showToast('Đã cập nhật chỉ tiêu tháng.');
        setShowTargets(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu chỉ tiêu.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {embedded ? (
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Chỉ tiêu & Thủ thuật theo tháng
          </h3>
        ) : (
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Năng suất khoa
          </h2>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => {
              setTargetForm(targets);
              setShowTargets(true);
            }}
            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Chỉ tiêu</span>
          </button>
          <button
            type="button"
            onClick={openAddStat}
            className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Nhập thủ thuật</span>
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-[#EAE6F6] dark:divide-[#242640] overflow-hidden">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Bệnh nhân TB/ngày</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {bedMetrics.avgBed.toFixed(1)}
            <span className="text-sm font-normal text-slate-400">/{targets.bedTarget}</span>
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Công suất {bedMetrics.occupancy.toFixed(0)}%
          </div>
        </div>
        <div className="p-4 sm:p-5 border-l border-[#EAE6F6] dark:border-[#242640] lg:border-l-0">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng vào viện tháng</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-violet-600 dark:text-violet-400">
            {bedMetrics.totalIn}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">{monthDuty.length} ngày có báo cáo</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng ra viện tháng</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {bedMetrics.totalOut}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Ngày ĐT TB mục tiêu: {targets.avgTreatmentDays || 7} ngày
          </div>
        </div>
        <div className="p-4 sm:p-5 border-l border-[#EAE6F6] dark:border-[#242640] lg:border-l-0">
          <div className="text-xs text-slate-500 dark:text-slate-400">Tổng lượt thủ thuật</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {Object.values(procedureTotals).reduce((a, b) => a + b, 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">{monthStats.length} ngày ghi nhận</div>
        </div>
      </div>

      {/* Bed Occupancy Chart */}
      <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-5">
        <div className="flex items-baseline justify-between mb-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Biến động số bệnh nhân hiện diện trong tháng {selectedMonth}
          </h3>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            Chỉ tiêu giường: {targets.bedTarget}
          </span>
        </div>

        {bedChartData.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Chưa có dữ liệu
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={bedChartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e5e0f5', fontSize: 12 }} />
                <ReferenceLine y={targets.bedTarget} stroke="#d97706" strokeDasharray="4 4" />
                <Area
                  type="monotone"
                  dataKey="remaining"
                  name="Hiện diện"
                  stroke="#7c3aed"
                  fill="#7c3aed"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Procedure Targets Progress */}
      <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          Tiến độ chỉ tiêu thủ thuật tháng {selectedMonth}
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {PROCEDURE_META.map((m) => {
            const actual = procedureTotals[m.key] || 0;
            const target = Number(targets[m.key]) || 0;
            const pct = target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : 0;
            return (
              <div
                key={m.key}
                className="p-4 rounded-xl border border-[#EAE6F6] dark:border-slate-800 bg-[#FAF8FF] dark:bg-slate-950/40"
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {m.label}
                  </span>
                  <span className="font-mono text-xs font-bold tabular-nums text-violet-600 dark:text-violet-400">
                    {actual}/{target} ({pct}%)
                  </span>
                </div>
                <div className="mt-2.5 h-2 rounded-full bg-[#EFEAFA] dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      pct >= 100
                        ? 'bg-emerald-600'
                        : pct >= 70
                          ? 'bg-violet-500'
                          : 'bg-amber-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily Procedure Log Table */}
      <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Nhật ký thủ thuật theo ngày ({monthStats.length})
          </h3>
        </div>
        {monthStats.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">Chưa có dữ liệu</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-slate-400">
                  <th className="py-2.5 px-5">Ngày</th>
                  {PROCEDURE_META.map((m) => (
                    <th key={m.key} className="py-2.5 px-3 text-right">
                      {m.label}
                    </th>
                  ))}
                  <th className="py-2.5 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {[...monthStats].reverse().map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-5 font-mono text-xs font-semibold tabular-nums">
                      {r.date}
                    </td>
                    {PROCEDURE_META.map((m) => (
                      <td key={m.key} className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                        {r[m.key] || 0}
                      </td>
                    ))}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditStat(r)}
                        className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-white"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteStatsReport(r.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add/Edit Daily Stats Modal */}
      {showAddStats && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowAddStats(false)}
          />
          <div className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingStat ? 'Sửa thống kê thủ thuật' : 'Nhập thống kê thủ thuật ngày'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddStats(false)}
                className="p-1.5 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveStat} className="p-5 space-y-4 pb-safe">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Ngày
                </label>
                <input
                  type="date"
                  required
                  value={statForm.date}
                  onChange={(e) => setStatForm({ ...statForm, date: e.target.value })}
                  className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {PROCEDURE_META.map((m) => (
                  <div key={m.key}>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {m.label}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={statForm[m.key]}
                      onChange={(e) =>
                        setStatForm({ ...statForm, [m.key]: Number(e.target.value) || 0 })
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                    />
                  </div>
                ))}
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddStats(false)}
                  className="h-10 px-4 rounded-xl text-sm font-medium text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu số liệu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Targets Modal */}
      {showTargets && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowTargets(false)}
          />
          <div className="relative z-10 w-full sm:max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Thiết lập chỉ tiêu tháng
              </h3>
              <button
                type="button"
                onClick={() => setShowTargets(false)}
                className="p-1.5 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTargets} className="p-5 space-y-4 pb-safe">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Chỉ tiêu giường/ngày
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={targetForm.bedTarget}
                    onChange={(e) =>
                      setTargetForm({ ...targetForm, bedTarget: Number(e.target.value) || 0 })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ngày ĐT trung bình
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    value={targetForm.avgTreatmentDays || 7}
                    onChange={(e) =>
                      setTargetForm({
                        ...targetForm,
                        avgTreatmentDays: Number(e.target.value) || 7,
                      })
                    }
                    className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                  />
                </div>
                {PROCEDURE_META.map((m) => (
                  <div key={m.key}>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {m.label}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={targetForm[m.key]}
                      onChange={(e) =>
                        setTargetForm({ ...targetForm, [m.key]: Number(e.target.value) || 0 })
                      }
                      className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono"
                    />
                  </div>
                ))}
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTargets(false)}
                  className="h-10 px-4 rounded-xl text-sm font-medium text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu chỉ tiêu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
