import React, { useEffect, useMemo, useRef, useState } from 'react';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { format, isBefore, parseISO, startOfDay } from 'date-fns';
import { Plus, Search, Edit2, Trash2, CheckCircle2, Clock, X } from 'lucide-react';
import { db } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { DelayedTestRecord, PatientPrefill, TestStatus } from '../types';
import QuickPatientPicker from './QuickPatientPicker';
import { AutoExpandField } from './AutoExpandField';
import { sliceByRecentDays } from '../utils/recentDaysPagination';
import LoadMoreDaysFooter from './LoadMoreDaysFooter';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

export default function DelayedTestResultManagement() {
  const { delayedTests, prefillPatient, clearPrefill } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TestStatus>('Chưa trả');
  const [visibleDays, setVisibleDays] = useState(5);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<DelayedTestRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');

  const [form, setForm] = useState({
    patientName: '',
    phone: '',
    testType: '',
    returnDate: format(new Date(), 'yyyy-MM-dd'),
    doctor: '',
    status: 'Chưa trả' as TestStatus,
  });

  const applyPrefill = (p: PatientPrefill) => {
    setForm((prev) => ({
      ...prev,
      patientName: p.patientName || prev.patientName,
      phone: p.phone || prev.phone,
      doctor: p.doctor || prev.doctor,
    }));
  };

  useEffect(() => {
    if (prefillPatient) {
      setEditing(null);
      draftIdRef.current = createDraftDocId('delayed_test_records');
      setForm({
        patientName: prefillPatient.patientName || '',
        phone: prefillPatient.phone || '',
        testType: '',
        returnDate: format(new Date(), 'yyyy-MM-dd'),
        doctor: prefillPatient.doctor || '',
        status: 'Chưa trả',
      });
      setShowModal(true);
      clearPrefill();
    }
  }, [prefillPatient, clearPrefill]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return delayedTests.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.patientName?.toLowerCase().includes(q) ||
        r.testType?.toLowerCase().includes(q) ||
        r.doctor?.toLowerCase().includes(q) ||
        r.phone?.toLowerCase().includes(q)
      );
    });
  }, [delayedTests, search, statusFilter]);

  const shouldPaginateByDays = statusFilter !== 'Chưa trả' && !search.trim();
  const recentSlice = useMemo(
    () =>
      sliceByRecentDays(
        filtered,
        (r) => r.returnDate || r.createdAt?.slice(0, 10) || '',
        visibleDays
      ),
    [filtered, visibleDays]
  );
  const displayedTests = shouldPaginateByDays ? recentSlice.visibleItems : filtered;

  const openAdd = () => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('delayed_test_records');
    setForm({
      patientName: '',
      phone: '',
      testType: '',
      returnDate: format(new Date(), 'yyyy-MM-dd'),
      doctor: '',
      status: 'Chưa trả',
    });
    setShowModal(true);
  };

  const openEdit = (r: DelayedTestRecord) => {
    setEditing(r);
    draftIdRef.current = r.id;
    setForm({
      patientName: r.patientName || '',
      phone: r.phone || '',
      testType: r.testType || '',
      returnDate: r.returnDate || format(new Date(), 'yyyy-MM-dd'),
      doctor: r.doctor || '',
      status: r.status || 'Chưa trả',
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.patientName.trim()) return;
    await runWithLock(async () => {
      setSaving(true);
      try {
        const payload = {
          patientName: form.patientName.trim(),
          phone: form.phone.trim(),
          testType: form.testType.trim(),
          returnDate: form.returnDate,
          doctor: form.doctor.trim(),
          status: form.status,
          createdAt: editing?.createdAt || new Date().toISOString(),
        };
        const targetId =
          editing?.id || draftIdRef.current || createDraftDocId('delayed_test_records');
        draftIdRef.current = targetId;
        await setDoc(doc(db, 'delayed_test_records', targetId), payload, { merge: true });
        showToast(editing ? 'Đã cập nhật phiếu xét nghiệm.' : 'Đã thêm xét nghiệm chờ trả kết quả.');
        setShowModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu bản ghi.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const toggleStatus = async (r: DelayedTestRecord) => {
    const next: TestStatus = r.status === 'Chưa trả' ? 'Đã trả' : 'Chưa trả';
    try {
      await setDoc(doc(db, 'delayed_test_records', r.id), { status: next }, { merge: true });
      showToast(`${r.patientName}: ${next}`);
    } catch (err) {
      console.error(err);
      showToast('Không thể cập nhật trạng thái.', 'error');
    }
  };

  const handleDelete = (r: DelayedTestRecord) => {
    confirmDelete({
      title: 'Xóa phiếu xét nghiệm?',
      description: `Phiếu xét nghiệm của “${r.patientName}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'delayed_test_records', r.id));
          showToast('Đã xóa phiếu xét nghiệm.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa.', 'error');
        }
      },
    });
  };

  const todayStart = startOfDay(new Date());

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          Xét nghiệm trả chậm ({delayedTests.filter((t) => t.status === 'Chưa trả').length})
        </h2>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm XN chờ trả</span>
        </button>
      </div>

      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm bệnh nhân, loại xét nghiệm, SĐT, bác sĩ..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
        <div className="inline-flex p-1 rounded-xl bg-[#EFEAFA] dark:bg-slate-800 self-start sm:self-auto">
          {(['Chưa trả', 'Đã trả', 'ALL'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setVisibleDays(5);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-900 text-violet-700 dark:text-violet-300 shadow-xs font-semibold'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {st === 'ALL' ? 'Tất cả' : st}
            </button>
          ))}
        </div>
      </div>

      {displayedTests.length === 0 ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có dữ liệu</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl divide-y divide-[#F1EEF9] dark:divide-slate-800 overflow-hidden">
          {displayedTests.map((r) => {
            const due = r.returnDate ? parseISO(r.returnDate) : null;
            const validDue = due && !isNaN(due.getTime());
            const overdue = r.status === 'Chưa trả' && validDue && isBefore(due, todayStart);

            return (
              <div
                key={r.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                      {r.patientName}
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {r.phone || 'Chưa có SĐT'}
                      {r.doctor ? ` · BS ${r.doctor}` : ''}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                    {r.testType || 'Chưa ghi loại xét nghiệm'}
                  </div>
                  <div className="text-xs font-mono tabular-nums mt-0.5 text-slate-500 dark:text-slate-400">
                    <span className={overdue ? 'text-red-600 dark:text-red-400 font-semibold' : ''}>
                      Hẹn trả: {validDue ? format(due, 'dd/MM/yyyy') : r.returnDate || '—'}
                      {overdue ? ' (Quá hạn)' : ''}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span
                      className={
                        r.status === 'Đã trả'
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-amber-600 dark:text-amber-400 font-semibold'
                      }
                    >
                      {r.status}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleStatus(r)}
                    className={`h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
                      r.status === 'Chưa trả'
                        ? 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {r.status === 'Chưa trả' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Đã trả</span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        <span>Chuyển chưa trả</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(r)}
                    className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center"
                    aria-label="Sửa"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(r)}
                    className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600 inline-flex items-center justify-center"
                    aria-label="Xóa"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {shouldPaginateByDays && (
        <LoadMoreDaysFooter
          remainingItems={recentSlice.remainingItemsCount}
          remainingDays={recentSlice.remainingDatesCount}
          isExpanded={visibleDays > 5}
          itemUnit="phiếu"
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
          <div className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? 'Sửa phiếu xét nghiệm' : 'Thêm xét nghiệm chờ trả'}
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
                {!editing && <QuickPatientPicker onSelect={applyPrefill} />}

                <div className="grid grid-cols-12 gap-2 sm:gap-3">
                  <div className="col-span-7 sm:col-span-6">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Họ tên bệnh nhân *
                    </label>
                    <AutoExpandField
                      required
                      value={form.patientName}
                      onChange={(e) => setForm({ ...form, patientName: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="col-span-5 sm:col-span-6">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Số điện thoại
                    </label>
                    <AutoExpandField
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Loại xét nghiệm *
                  </label>
                  <AutoExpandField
                    required
                    allowNewlines
                    value={form.testType}
                    onChange={(e) => setForm({ ...form, testType: e.target.value })}
                    placeholder="VD: Cấy máu, Giải phẫu bệnh, AFB..."
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Ngày hẹn trả
                    </label>
                    <input
                      type="date"
                      required
                      value={form.returnDate}
                      onChange={(e) => setForm({ ...form, returnDate: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Trạng thái
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value as TestStatus })}
                      className="w-full h-9 sm:h-10 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="Chưa trả">Chưa trả</option>
                      <option value="Đã trả">Đã trả</option>
                    </select>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Bác sĩ chỉ định
                    </label>
                    <AutoExpandField
                      value={form.doctor}
                      onChange={(e) => setForm({ ...form, doctor: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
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
                  {saving ? 'Đang lưu...' : 'Lưu thông tin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
