import React, { useMemo, useRef, useState } from 'react';
import { format, parseISO, subDays, subMonths } from 'date-fns';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { Plus, Search, Edit2, Trash2, X } from 'lucide-react';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { ErrorReport } from '../types';
import { AutoExpandField } from './AutoExpandField';
import { sliceByRecentDays } from '../utils/recentDaysPagination';
import LoadMoreDaysFooter from './LoadMoreDaysFooter';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

const GROUPS: ErrorReport['error_group'][] = ['Vào viện', 'Hàng ngày', 'Ra viện', 'Khác'];
const RESPONSIBILITIES: ErrorReport['responsibility'][] = ['Bác sĩ', 'Điều dưỡng', 'Khác'];

export default function ErrorReportDashboard() {
  const { errorReports, addErrorReports, updateErrorReport, deleteErrorReport } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [range, setRange] = useState<'7d' | '30d' | '6m'>('30d');
  const [search, setSearch] = useState('');
  const [visibleDays, setVisibleDays] = useState(5);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<ErrorReport | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');

  const [form, setForm] = useState<Omit<ErrorReport, 'id' | 'created_at'>>({
    date: format(new Date(), 'yyyy-MM-dd'),
    error_description: '',
    error_group: 'Hàng ngày',
    responsibility: 'Bác sĩ',
  });

  const scopedReports = useMemo(() => {
    const now = new Date();
    const cutoff =
      range === '7d' ? subDays(now, 7) : range === '30d' ? subDays(now, 30) : subMonths(now, 6);
    const q = search.trim().toLowerCase();

    return errorReports.filter((r) => {
      if (r.date) {
        const d = parseISO(r.date);
        if (!isNaN(d.getTime()) && d < cutoff) return false;
      }
      if (!q) return true;
      return (
        r.error_description?.toLowerCase().includes(q) ||
        r.error_group?.toLowerCase().includes(q) ||
        r.responsibility?.toLowerCase().includes(q)
      );
    });
  }, [errorReports, range, search]);

  const chartData = useMemo(() => {
    return GROUPS.map((g) => ({
      name: g,
      'Bác sĩ': scopedReports.filter((r) => r.error_group === g && r.responsibility === 'Bác sĩ').length,
      'Điều dưỡng': scopedReports.filter((r) => r.error_group === g && r.responsibility === 'Điều dưỡng').length,
      Khác: scopedReports.filter((r) => r.error_group === g && r.responsibility === 'Khác').length,
    }));
  }, [scopedReports]);

  const recentSlice = useMemo(
    () =>
      sliceByRecentDays(
        scopedReports,
        (r) => r.date || r.created_at?.slice(0, 10) || '',
        visibleDays
      ),
    [scopedReports, visibleDays]
  );

  const displayedReports = search.trim() ? scopedReports : recentSlice.visibleItems;

  const openAdd = () => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('error_reports');
    setForm({
      date: format(new Date(), 'yyyy-MM-dd'),
      error_description: '',
      error_group: 'Hàng ngày',
      responsibility: 'Bác sĩ',
    });
    setShowModal(true);
  };

  const openEdit = (r: ErrorReport) => {
    setEditing(r);
    draftIdRef.current = r.id;
    setForm({
      date: r.date,
      error_description: r.error_description,
      error_group: r.error_group,
      responsibility: r.responsibility,
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.error_description.trim()) return;
    await runWithLock(async () => {
      setSaving(true);
      try {
        if (editing) {
          await updateErrorReport(editing.id, form);
          showToast('Đã cập nhật báo cáo sự cố.');
        } else {
          const targetId = draftIdRef.current || createDraftDocId('error_reports');
          draftIdRef.current = targetId;
          await addErrorReports([form], targetId);
          showToast('Đã ghi nhận báo cáo sự cố mới.');
        }
        setShowModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu báo cáo sự cố.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleDelete = (r: ErrorReport) => {
    confirmDelete({
      title: 'Xóa báo cáo sự cố?',
      description: `Báo cáo sự cố ngày ${r.date} (${r.error_group}) sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        try {
          await deleteErrorReport(r.id);
          showToast('Đã xóa bản ghi sự cố.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa.', 'error');
        }
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          Báo cáo sự cố ({scopedReports.length})
        </h2>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Ghi nhận sự cố</span>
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
            placeholder="Tìm nội dung sự cố, phân nhóm..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
        <div className="inline-flex p-1 rounded-xl bg-[#EFEAFA] dark:bg-slate-800 self-start sm:self-auto">
          {(
            [
              { id: '7d', label: '7 ngày' },
              { id: '30d', label: '30 ngày' },
              { id: '6m', label: '6 tháng' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setRange(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                range === t.id
                  ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chart */}
      <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-5">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-4">
          Phân bổ sự cố
        </h3>
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e5e0f5', fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="Bác sĩ" stackId="a" fill="#7c3aed" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Điều dưỡng" stackId="a" fill="#f59e0b" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Khác" stackId="a" fill="#a78bfa" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Error List */}
      <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl divide-y divide-[#F1EEF9] dark:divide-slate-800 overflow-hidden">
        {displayedReports.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">Chưa có dữ liệu</div>
        ) : (
          displayedReports.map((r) => (
            <div
              key={r.id}
              className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30"
            >
              <div className="min-w-0 flex-1">
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {r.date} · Nhóm: {r.error_group} · Trách nhiệm: {r.responsibility}
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 mt-1">
                  {r.error_description}
                </p>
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
                <button
                  type="button"
                  onClick={() => handleDelete(r)}
                  className="p-2 rounded-lg text-slate-400 hover:text-red-600"
                  aria-label="Xóa"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </section>

      {!search.trim() && (
        <LoadMoreDaysFooter
          remainingItems={recentSlice.remainingItemsCount}
          remainingDays={recentSlice.remainingDatesCount}
          isExpanded={visibleDays > 5}
          itemUnit="sự cố"
          onLoadMore={() => setVisibleDays((d) => d + 5)}
          onCollapse={() => setVisibleDays(5)}
        />
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-md max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? 'Chỉnh sửa sự cố' : 'Ghi nhận sự cố / lỗi'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="p-3.5 sm:p-5 overflow-y-auto space-y-2.5 sm:space-y-3.5 flex-1 min-h-0">
                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Ngày ghi nhận
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Nhóm khâu
                    </label>
                    <select
                      value={form.error_group}
                      onChange={(e) =>
                        setForm({ ...form, error_group: e.target.value as ErrorReport['error_group'] })
                      }
                      className="w-full h-9 sm:h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
                    >
                      {GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Trách nhiệm
                    </label>
                    <select
                      value={form.responsibility}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          responsibility: e.target.value as ErrorReport['responsibility'],
                        })
                      }
                      className="w-full h-9 sm:h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm"
                    >
                      {RESPONSIBILITIES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Mô tả sự cố *
                  </label>
                  <AutoExpandField
                    collapsedRows={2}
                    allowNewlines
                    required
                    value={form.error_description}
                    onChange={(e) => setForm({ ...form, error_description: e.target.value })}
                    placeholder="Ghi rõ nội dung sự cố để rút kinh nghiệm..."
                    className="w-full p-2.5 sm:p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                  />
                </div>
              </div>
              <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-end gap-2 shrink-0 pb-safe">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="h-9 sm:h-10 px-4 rounded-xl text-sm font-medium text-slate-600"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 sm:h-10 px-5 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold disabled:opacity-50"
                >
                  {saving ? 'Đang lưu...' : 'Lưu sự cố'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
