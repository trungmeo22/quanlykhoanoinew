import React, { useEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { Plus, Search, Edit2, Trash2, X, AlertTriangle } from 'lucide-react';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { CriticalPatient, PatientPrefill } from '../types';
import QuickPatientPicker from './QuickPatientPicker';
import PatientNameAutocomplete from './PatientNameAutocomplete';
import { AutoExpandField } from './AutoExpandField';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

export default function CriticalPatientsManagement() {
  const {
    criticalPatients,
    saveCriticalPatient,
    deleteCriticalPatient,
    getLatestVitalsForPatient,
    prefillPatient,
    clearPrefill,
  } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<CriticalPatient | null>(null);
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');

  const [form, setForm] = useState({
    patientName: '',
    age: '',
    room: '',
    doctor: '',
    diagnosis: '',
    note: '',
  });

  const applyPrefill = (p: PatientPrefill) => {
    const derivedNote = [
      p.bloodPressure ? `HA ${p.bloodPressure}` : '',
      p.pulse ? `M ${p.pulse}` : '',
      p.spo2 ? `SpO2 ${p.spo2}%` : '',
      p.note || '',
    ]
      .filter(Boolean)
      .join(' · ');

    setForm({
      patientName: p.patientName || '',
      room: p.room || '',
      age: p.age || '',
      doctor: p.doctor || '',
      diagnosis: p.diagnosis || '',
      note: derivedNote,
    });
  };

  useEffect(() => {
    if (prefillPatient) {
      setEditing(null);
      draftIdRef.current = createDraftDocId('critical_patients');
      setForm({
        patientName: prefillPatient.patientName || '',
        age: prefillPatient.age || '',
        room: prefillPatient.room || '',
        doctor: prefillPatient.doctor || '',
        diagnosis: prefillPatient.diagnosis || '',
        note: [
          prefillPatient.bloodPressure ? `HA ${prefillPatient.bloodPressure}` : '',
          prefillPatient.pulse ? `M ${prefillPatient.pulse}` : '',
          prefillPatient.spo2 ? `SpO2 ${prefillPatient.spo2}%` : '',
          prefillPatient.note || '',
        ]
          .filter(Boolean)
          .join(' · '),
      });
      setShowModal(true);
      clearPrefill();
    }
  }, [prefillPatient, clearPrefill]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return criticalPatients;
    return criticalPatients.filter(
      (p) =>
        p.patientName?.toLowerCase().includes(q) ||
        p.room?.toLowerCase().includes(q) ||
        p.doctor?.toLowerCase().includes(q) ||
        p.diagnosis?.toLowerCase().includes(q) ||
        p.note?.toLowerCase().includes(q)
    );
  }, [criticalPatients, search]);

  const openAdd = () => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('critical_patients');
    setForm({ patientName: '', age: '', room: '', doctor: '', diagnosis: '', note: '' });
    setShowModal(true);
  };

  const openEdit = (p: CriticalPatient) => {
    setEditing(p);
    draftIdRef.current = p.id;
    setForm({
      patientName: p.patientName || '',
      age: p.age || '',
      room: p.room || '',
      doctor: p.doctor || '',
      diagnosis: p.diagnosis || '',
      note: p.note || '',
    });
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.patientName.trim()) return;
    await runWithLock(async () => {
      setSaving(true);
      try {
        const targetId =
          editing?.id || draftIdRef.current || createDraftDocId('critical_patients');
        draftIdRef.current = targetId;
        await saveCriticalPatient(form, editing, targetId);
        showToast(editing ? 'Đã cập nhật bệnh nhân nặng.' : 'Đã thêm bệnh nhân nặng mới.');
        setShowModal(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu dữ liệu.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const handleDelete = (p: CriticalPatient) => {
    confirmDelete({
      title: 'Xóa bệnh nhân nặng?',
      description: `Bệnh nhân “${p.patientName}” sẽ bị xóa khỏi danh sách theo dõi bệnh nặng. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        try {
          await deleteCriticalPatient(p.id);
          showToast('Đã xóa khỏi danh sách bệnh nhân nặng.');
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
          Bệnh nhân nặng ({criticalPatients.length})
        </h2>

        <button
          type="button"
          onClick={openAdd}
          className="min-h-[42px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm bệnh nhân nặng</span>
        </button>
      </div>

      <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-3.5">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo họ tên, phòng, bác sĩ, chẩn đoán hoặc diễn biến..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-10 text-center">
          <AlertTriangle className="w-8 h-8 text-rose-300 dark:text-rose-800 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
            Chưa có bệnh nhân nặng
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#111325] border border-[#F5D0DA] dark:border-[#242640] rounded-2xl divide-y divide-[#F9E6EC] dark:divide-slate-800 overflow-hidden">
          {filtered.map((p) => {
            const latest = getLatestVitalsForPatient(p.patientName, p.room);
            const dt = p.createdAt ? parseISO(p.createdAt) : null;
            return (
              <div
                key={p.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FFF8FA] dark:hover:bg-slate-800/20 transition-colors"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {p.patientName}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {p.age ? `${p.age} tuổi · ` : ''}Phòng {p.room || '—'}
                      {p.doctor ? ` · BS ${p.doctor}` : ''}
                      {dt && !isNaN(dt.getTime()) ? ` · ${format(dt, 'dd/MM/yyyy HH:mm')}` : ''}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {p.diagnosis || 'Chưa ghi nhận chẩn đoán'}
                  </div>
                  {p.note && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {p.note}
                    </p>
                  )}
                  {(latest.bloodPressure || latest.pulse || latest.spo2 || latest.bgLatest) && (
                    <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      <span className="font-sans text-[11px] font-medium text-violet-600 dark:text-violet-400">
                        Chỉ số gần nhất:
                      </span>
                      {latest.bloodPressure && <span>HA {latest.bloodPressure}</span>}
                      {latest.pulse && <span>M {latest.pulse}</span>}
                      {latest.temperature && <span>T° {latest.temperature}°C</span>}
                      {latest.spo2 && <span>SpO2 {latest.spo2}%</span>}
                      {latest.bgLatest && (
                        <span>
                          ĐH {latest.bgLatest.value} mmol/L ({latest.bgLatest.time})
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(p)}
                    className="h-9 px-3 rounded-lg border border-[#E5E0F5] dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-400 inline-flex items-center gap-1.5"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Sửa diễn biến</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p)}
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

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
            onClick={() => setShowModal(false)}
          />
          <div className="relative z-10 w-full sm:max-w-lg max-h-[90dvh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden">
            <div className="px-4 sm:px-5 py-2.5 sm:py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                {editing ? 'Cập nhật bệnh nhân nặng' : 'Thêm bệnh nhân nặng mới'}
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
                {!editing && (
                  <QuickPatientPicker
                    source="present"
                    label="Chọn từ bệnh nhân hiện có"
                    onSelect={applyPrefill}
                  />
                )}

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
                    <AutoExpandField
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: e.target.value })}
                      className="w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Số phòng
                    </label>
                    <AutoExpandField
                      value={form.room}
                      onChange={(e) => setForm({ ...form, room: e.target.value })}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Bác sĩ phụ trách
                    </label>
                    <AutoExpandField
                      value={form.doctor}
                      onChange={(e) => setForm({ ...form, doctor: e.target.value })}
                      className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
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
                    className="w-full h-9 sm:h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Diễn biến / Ghi chú
                  </label>
                  <AutoExpandField
                    collapsedRows={2}
                    allowNewlines
                    value={form.note}
                    onChange={(e) => setForm({ ...form, note: e.target.value })}
                    className="w-full p-2.5 sm:p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
                  />
                </div>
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
