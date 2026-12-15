import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Save, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import { useSettings } from '../context/SettingsContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { useAppUpdate } from '../context/AppUpdateContext';
import { PWAInstallButton } from './PWAInstallButton';
import { CustomField } from '../types';
import { AutoExpandField } from './AutoExpandField';
import { useSubmitLock } from '../hooks/useSubmitGuard';

export default function Settings() {
  const {
    departments,
    addDepartment,
    removeDepartment,
    haMachines,
    ecgMachines,
    updateMachines,
    functionFields,
    addField,
    removeField,
  } = useSettings();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();
  const { currentBuildId, builtAt, checking, checkNow, applyUpdate } = useAppUpdate();

  const [newDept, setNewDept] = useState('');
  const [haCount, setHaCount] = useState(haMachines);
  const [ecgCount, setEcgCount] = useState(ecgMachines);

  useEffect(() => {
    setHaCount(haMachines);
    setEcgCount(ecgMachines);
  }, [haMachines, ecgMachines]);

  const [fieldName, setFieldName] = useState('');
  const [fieldType, setFieldType] = useState<CustomField['type']>('text');
  const [fieldOptions, setFieldOptions] = useState('');
  const [savingMachines, setSavingMachines] = useState(false);
  const [savingDept, setSavingDept] = useState(false);
  const [savingField, setSavingField] = useState(false);
  const machinesLock = useSubmitLock();
  const deptLock = useSubmitLock();
  const fieldLock = useSubmitLock();

  const consultFields = functionFields['hoichan'] || [];

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newDept.trim();
    if (!trimmed) return;
    await deptLock.runWithLock(async () => {
      setSavingDept(true);
      try {
        await addDepartment(trimmed);
        setNewDept('');
        showToast('Đã thêm khoa vào danh mục.');
      } catch (err) {
        console.error(err);
        showToast('Không thể thêm khoa.', 'error');
      } finally {
        setSavingDept(false);
      }
    });
  };

  const handleSaveMachines = async (e: React.FormEvent) => {
    e.preventDefault();
    await machinesLock.runWithLock(async () => {
      setSavingMachines(true);
      try {
        await updateMachines(
          Math.max(1, Number(haCount) || 1),
          Math.max(1, Number(ecgCount) || 1)
        );
        showToast('Đã cập nhật số lượng máy Holter.');
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu cấu hình máy.', 'error');
      } finally {
        setSavingMachines(false);
      }
    });
  };

  const handleAddCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fieldName.trim();
    if (!trimmed) return;
    await fieldLock.runWithLock(async () => {
      setSavingField(true);
      try {
        const field: CustomField = {
          id: `field_${Date.now()}`,
          name: trimmed,
          type: fieldType,
          options:
            fieldType === 'select'
              ? fieldOptions
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : undefined,
        };
        await addField('hoichan', field);
        setFieldName('');
        setFieldOptions('');
        showToast('Đã thêm trường dữ liệu tùy chỉnh cho Hội chẩn.');
      } catch (err) {
        console.error(err);
        showToast('Không thể thêm trường dữ liệu.', 'error');
      } finally {
        setSavingField(false);
      }
    });
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Cài đặt</h2>

      {/* Holter Machine Counts */}
      <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Số lượng máy Holter
        </h3>

        <form onSubmit={handleSaveMachines} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Số máy Holter HA
            </label>
            <input
              type="number"
              min={1}
              value={haCount}
              onChange={(e) => setHaCount(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm font-mono focus:outline-none focus:border-violet-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Số máy Holter ECG
            </label>
            <input
              type="number"
              min={1}
              value={ecgCount}
              onChange={(e) => setEcgCount(Number(e.target.value))}
              className="w-full h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm font-mono focus:outline-none focus:border-violet-500"
            />
          </div>
          <button
            type="submit"
            disabled={savingMachines}
            className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{savingMachines ? 'Đang lưu...' : 'Lưu cấu hình máy'}</span>
          </button>
        </form>
      </section>

      {/* Departments Directory */}
      <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Danh mục khoa hội chẩn
        </h3>

        <form onSubmit={handleAddDept} className="flex items-start gap-2">
          <AutoExpandField
            value={newDept}
            onChange={(e) => setNewDept(e.target.value)}
            placeholder="Nhập tên khoa mới (VD: Khoa Tim mạch)..."
            className="flex-1 h-10 px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm focus:outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            disabled={savingDept}
            className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{savingDept ? 'Đang thêm...' : 'Thêm khoa'}</span>
          </button>
        </form>

        <div className="divide-y divide-[#F1EEF9] dark:divide-slate-800 border border-[#EAE6F6] dark:border-slate-800 rounded-xl overflow-hidden">
          {departments.map((d) => (
            <div key={d} className="px-4 py-2.5 flex items-center justify-between text-sm">
              <span className="font-medium text-slate-800 dark:text-slate-200">{d}</span>
              <button
                type="button"
                onClick={() =>
                  confirmDelete({
                    title: 'Xóa khoa khỏi danh mục?',
                    description: `Khoa “${d}” sẽ bị xóa khỏi danh sách hội chẩn. Thao tác này không thể hoàn tác.`,
                    onConfirm: async () => {
                      await removeDepartment(d);
                      showToast(`Đã xóa ${d}.`);
                    },
                  })
                }
                className="p-1.5 text-slate-400 hover:text-red-600"
                aria-label={`Xóa ${d}`}
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Custom Fields for Consultation */}
      <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
          Trường mở rộng Hội chẩn
        </h3>

        <form onSubmit={handleAddCustomField} className="grid grid-cols-1 sm:grid-cols-12 items-start gap-2.5">
          <AutoExpandField
            value={fieldName}
            onChange={(e) => setFieldName(e.target.value)}
            placeholder="Tên trường (VD: Mức độ khẩn)"
            className="sm:col-span-5 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          />
          <select
            value={fieldType}
            onChange={(e) => setFieldType(e.target.value as CustomField['type'])}
            className="sm:col-span-3 h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
          >
            <option value="text">Văn bản</option>
            <option value="number">Số</option>
            <option value="date">Ngày</option>
            <option value="select">Danh sách chọn</option>
          </select>
          <button
            type="submit"
            disabled={savingField}
            className="sm:col-span-4 h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{savingField ? 'Đang thêm...' : 'Thêm trường'}</span>
          </button>
          {fieldType === 'select' && (
            <AutoExpandField
              value={fieldOptions}
              onChange={(e) => setFieldOptions(e.target.value)}
              placeholder="Các lựa chọn phân tách bằng dấu phẩy (VD: Thường, Khẩn, Cấp cứu)"
              className="sm:col-span-12 h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
            />
          )}
        </form>

        {consultFields.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {consultFields.map((f) => (
              <div key={f.id} className="px-4 py-2.5 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{f.name}</span>
                  <span className="text-xs text-slate-500 ml-2">({f.type})</span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    confirmDelete({
                      title: 'Xóa trường mở rộng?',
                      description: `Trường “${f.name}” sẽ bị xóa khỏi biểu mẫu hội chẩn. Thao tác này không thể hoàn tác.`,
                      onConfirm: async () => {
                        await removeField('hoichan', f.id);
                        showToast(`Đã xóa trường ${f.name}.`);
                      },
                    })
                  }
                  className="p-1.5 text-slate-400 hover:text-red-600"
                  aria-label={`Xóa trường ${f.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* PWA Install & App Version Update */}
      <section className="bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Ứng dụng & Phiên bản (PWA)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
              Phiên bản: {currentBuildId} (
              {(() => {
                const d = new Date(builtAt);
                return !isNaN(d.getTime()) ? format(d, 'dd/MM/yyyy HH:mm') : builtAt;
              })()}
              )
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              disabled={checking}
              onClick={async () => {
                const result = await checkNow();
                if (result === 'latest') {
                  showToast('Ứng dụng đang ở phiên bản mới nhất.');
                } else if (result === 'error') {
                  await applyUpdate();
                }
              }}
              className="min-h-[40px] px-4 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 hover:border-violet-400 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span>{checking ? 'Đang kiểm tra...' : 'Kiểm tra & tải bản mới'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
