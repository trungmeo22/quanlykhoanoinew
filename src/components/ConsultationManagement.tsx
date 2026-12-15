import React, { useEffect, useMemo, useRef, useState } from 'react';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { format, parseISO } from 'date-fns';
import { Plus, Search, Edit2, Trash2, X } from 'lucide-react';
import { db } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { Consultation, PatientPrefill } from '../types';
import QuickPatientPicker from './QuickPatientPicker';
import PatientNameAutocomplete from './PatientNameAutocomplete';
import { AutoExpandField } from './AutoExpandField';
import { sliceByRecentDays } from '../utils/recentDaysPagination';
import LoadMoreDaysFooter from './LoadMoreDaysFooter';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

export default function ConsultationManagement() {
  const { consultations, prefillPatient, clearPrefill } = useWardData();
  const { departments, functionFields } = useSettings();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();
  const customFields = functionFields['hoichan'] || [];

  const [search, setSearch] = useState('');
  const [visibleDays, setVisibleDays] = useState(5);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<Consultation | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');

  const [form, setForm] = useState({
    patientName: '',
    age: '',
    department: '',
    doctor: '',
    diagnosis: '',
    plan: '',
    date: format(new Date(), 'yyyy-MM-dd'),
    customData: {} as Record<string, any>,
  });

  const applyPrefill = (p: PatientPrefill) => {
    setForm((prev) => ({
      ...prev,
      patientName: p.patientName || '',
      age: p.age || '',
      doctor: p.doctor || '',
      diagnosis: p.diagnosis || '',
    }));
  };

  useEffect(() => {
    if (prefillPatient) {
      setEditing(null);
      draftIdRef.current = createDraftDocId('consultations');
      setForm({
        patientName: prefillPatient.patientName || '',
        age: prefillPatient.age || '',
        department: departments[0] || '',
        doctor: prefillPatient.doctor || '',
        diagnosis: prefillPatient.diagnosis || '',
        plan: '',
        date: format(new Date(), 'yyyy-MM-dd'),
        customData: {},
      });
      setShowModal(true);
      clearPrefill();
    }
  }, [prefillPatient, clearPrefill, departments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return consultations;
    return consultations.filter(
      (c) =>
        c.patientName?.toLowerCase().includes(q) ||
        c.department?.toLowerCase().includes(q) ||
        c.doctor?.toLowerCase().includes(q) ||
        c.diagnosis?.toLowerCase().includes(q) ||
        c.plan?.toLowerCase().includes(q)
    );
  }, [consultations, search]);

  const recentSlice = useMemo(
    () =>
      sliceByRecentDays(
        filtered,
        (c) => c.date || c.createdAt?.slice(0, 10) || '',
        visibleDays
      ),
    [filtered, visibleDays]
  );

  const displayedConsultations = search.trim() ? filtered : recentSlice.visibleItems;

  const openAdd = () => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('consultations');
    setForm({
      patientName: '',
      age: '',
      department: departments[0] || '',
      doctor: '',
      diagnosis: '',
      plan: '',
      date: format(new Date(), 'yyyy-MM-dd'),
      customData: {},
    });
    setShowModal(true);
  };

  const openEdit = (c: Consultation) => {
    setEditing(c);
    draftIdRef.current = c.id;
    setForm({
      patientName: c.patientName || '',
      age: c.age ? String(c.age) : '',
      department: c.department || '',
      doctor: c.doctor || '',
      diagnosis: c.diagnosis || '',
      plan: c.plan || '',
      date: c.date || format(new Date(), 'yyyy-MM-dd'),
      customData: c.customData || {},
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
          age: Number(form.age) || 0,
          department: form.department.trim(),
          doctor: form.doctor.trim(),
          diagnosis: form.diagnosis.trim(),
          plan: form.plan.trim(),
          date: form.date,
          customData: form.customData,
          createdAt: editing?.createdAt || new Date().toISOString(),
        };
        const targetId = editing?.id || draftIdRef.current || createDraftDocId('consultations');
        draftIdRef.current = targetId;
        await setDoc(doc(db, 'consultations', targetId), payload, { merge: true });
        showToast(editing ? 'Đã cập nhật phiếu hội chẩn.' : 'Đã lưu hồ sơ hội chẩn mới.');
        setShowModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu hội chẩn.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleDelete = (c: Consultation) => {
    confirmDelete({
      title: 'Xóa hồ sơ hội chẩn?',
      description: `Phiếu hội chẩn của “${c.patientName}” sẽ bị xóa vĩnh viễn. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'consultations', c.id));
          showToast('Đã xóa bản ghi hội chẩn.');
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
          Hội chẩn ({consultations.length})
        </h2>
        <button
          type="button"
          onClick={openAdd}
          className="min-h-[42px] px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm hội chẩn</span>
        </button>
      </div>

      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm bệnh nhân, khoa hội chẩn, bác sĩ, chẩn đoán..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
      </div>

      {displayedConsultations.length === 0 ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có dữ liệu</p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl divide-y divide-[#F1EEF9] dark:divide-slate-800 overflow-hidden">
          {displayedConsultations.map((c) => {
            const parsed = c.date ? parseISO(c.date) : null;
            const dateStr = parsed && !isNaN(parsed.getTime()) ? format(parsed, 'dd/MM/yyyy') : c.date;
            return (
              <div
                key={c.id}
                className="p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-3 hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {c.patientName}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {c.age ? `${c.age} tuổi · ` : ''}
                      {c.department || '—'} · BS {c.doctor || '—'} · {dateStr}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    Chẩn đoán: {c.diagnosis || '—'}
                  </div>
                  {c.plan && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                      Hướng xử trí: {c.plan}
                    </p>
                  )}
                  {customFields.length > 0 && c.customData && (
                    <div className="pt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {customFields.map((f) =>
                        c.customData?.[f.id] ? (
                          <span key={f.id}>
                            {f.name}: <strong className="text-slate-700 dark:text-slate-300">{c.customData[f.id]}</strong>
                          </span>
                        ) : null
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center"
                    aria-label="Sửa"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(c)}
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

      {!search.trim() && (
        <LoadMoreDaysFooter
          remainingItems={recentSlice.remainingItemsCount}
          remainingDays={recentSlice.remainingDatesCount}
          isExpanded={visibleDays > 5}
          itemUnit="ca"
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
                {editing ? 'Sửa phiếu hội chẩn' : 'Thêm phiếu hội chẩn mới'}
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
                {!editing && <QuickPatientPicker source="present" onSelect={applyPrefill} />}

                <div className="grid grid-cols-12 gap-2 sm:gap-3">
                  <div className="col-span-9 sm:col-span-8">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Họ tên bệnh nhân *
                    </label>
                    <PatientNameAutocomplete
                      required
                      value={form.patientName}
                      onChange={(val) => setForm((prev) => ({ ...prev, patientName: val }))}
                      onSelectPatient={applyPrefill}
                      openOnFocus={!editing}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div className="col-span-3 sm:col-span-4">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Tuổi
                    </label>
                    <input
                      type="number"
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Khoa hội chẩn
                    </label>
                    <select
                      value={form.department}
                      onChange={(e) => setForm({ ...form, department: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm text-slate-900 dark:text-slate-100"
                    >
                      <option value="">Chọn khoa...</option>
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Bác sĩ hội chẩn
                    </label>
                    <AutoExpandField
                      value={form.doctor}
                      onChange={(e) => setForm({ ...form, doctor: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Ngày
                    </label>
                    <input
                      type="date"
                      required
                      value={form.date}
                      onChange={(e) => setForm({ ...form, date: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Chẩn đoán
                  </label>
                  <AutoExpandField
                    allowNewlines
                    value={form.diagnosis}
                    onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Hướng xử trí / Kế hoạch
                  </label>
                  <AutoExpandField
                    collapsedRows={2}
                    allowNewlines
                    value={form.plan}
                    onChange={(e) => setForm({ ...form, plan: e.target.value })}
                    className="w-full p-2.5 sm:p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>

                {customFields.map((field) => (
                  <div key={field.id}>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {field.name}
                      {field.required ? ' *' : ''}
                    </label>
                    {field.type === 'select' ? (
                      <select
                        required={field.required}
                        value={form.customData[field.id] || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            customData: { ...form.customData, [field.id]: e.target.value },
                          })
                        }
                        className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                      >
                        <option value="">Chọn...</option>
                        {(field.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : field.type === 'text' ? (
                      <AutoExpandField
                        required={field.required}
                        allowNewlines
                        value={form.customData[field.id] || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            customData: { ...form.customData, [field.id]: e.target.value },
                          })
                        }
                        className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                      />
                    ) : (
                      <input
                        type={field.type}
                        required={field.required}
                        value={form.customData[field.id] || ''}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            customData: { ...form.customData, [field.id]: e.target.value },
                          })
                        }
                        className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                      />
                    )}
                  </div>
                ))}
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
                  {saving ? 'Đang lưu...' : 'Lưu phiếu hội chẩn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
