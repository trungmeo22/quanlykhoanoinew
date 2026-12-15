import React, { useRef, useState } from 'react';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { format, isBefore, parseISO, startOfDay } from 'date-fns';
import { Plus, CheckCircle2, Circle, Clock, Trash2, Edit2, X } from 'lucide-react';
import { db } from '../firebase';
import { useWardData } from '../context/WardDataContext';
import { useToast } from '../context/ToastContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { TaskStatus, WeeklyTask } from '../types';
import { AutoExpandField } from './AutoExpandField';
import { createDraftDocId, useSubmitLock } from '../hooks/useSubmitGuard';

const STATUS_CYCLE: Record<TaskStatus, TaskStatus> = {
  'Chưa làm': 'Đang làm',
  'Đang làm': 'Đã xong',
  'Đã xong': 'Chưa làm',
};

interface WeeklyTaskListProps {
  className?: string;
}

export default function WeeklyTaskList({ className = '' }: WeeklyTaskListProps) {
  const { weeklyTasks } = useWardData();
  const { showToast } = useToast();
  const { confirmDelete } = useConfirmDelete();

  const [filter, setFilter] = useState<'active' | 'all'>('active');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<WeeklyTask | null>(null);
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState('');
  const [deadline, setDeadline] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [status, setStatus] = useState<TaskStatus>('Chưa làm');
  const [saving, setSaving] = useState(false);
  const { runWithLock } = useSubmitLock();
  const draftIdRef = useRef<string>('');

  const visibleTasks =
    filter === 'active'
      ? weeklyTasks.filter((t) => t.status !== 'Đã xong')
      : weeklyTasks;

  const openAdd = () => {
    setEditing(null);
    draftIdRef.current = createDraftDocId('weekly_tasks');
    setTitle('');
    setAssignee('');
    setDeadline(format(new Date(), 'yyyy-MM-dd'));
    setStatus('Chưa làm');
    setShowForm(true);
  };

  const openEdit = (t: WeeklyTask) => {
    setEditing(t);
    draftIdRef.current = t.id;
    setTitle(t.title);
    setAssignee(t.assignee);
    setDeadline(t.deadline);
    setStatus(t.status);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !assignee.trim() || !deadline) return;
    await runWithLock(async () => {
      setSaving(true);
      try {
        const payload = {
          title: title.trim(),
          assignee: assignee.trim(),
          deadline,
          status,
        };
        const targetId = editing?.id || draftIdRef.current || createDraftDocId('weekly_tasks');
        draftIdRef.current = targetId;
        await setDoc(doc(db, 'weekly_tasks', targetId), payload, { merge: true });
        showToast(editing ? 'Đã cập nhật công việc tuần.' : 'Đã thêm công việc mới.');
        setShowForm(false);
      } catch (err) {
        console.error(err);
        showToast('Không thể lưu công việc. Vui lòng thử lại.', 'error');
      } finally {
        setSaving(false);
      }
    });
  };

  const cycleStatus = async (task: WeeklyTask) => {
    const next = STATUS_CYCLE[task.status] || 'Chưa làm';
    try {
      await setDoc(doc(db, 'weekly_tasks', task.id), { status: next }, { merge: true });
    } catch (err) {
      console.error(err);
      showToast('Lỗi cập nhật trạng thái.', 'error');
    }
  };

  const handleDelete = (task: WeeklyTask) => {
    confirmDelete({
      title: 'Xóa công việc?',
      description: `Công việc “${task.title}” sẽ bị xóa khỏi danh sách tuần. Thao tác này không thể hoàn tác.`,
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, 'weekly_tasks', task.id));
          showToast('Đã xóa công việc.');
        } catch (err) {
          console.error(err);
          showToast('Không thể xóa công việc.', 'error');
        }
      },
    });
  };

  const todayStart = startOfDay(new Date());

  return (
    <section
      className={`bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-2xl flex flex-col overflow-hidden ${className}`}
    >
      <div className="px-4 py-2.5 border-b border-[#D9F2E4] dark:border-[#242640] bg-[#ECFBF3] dark:bg-emerald-950/20 flex items-center justify-between gap-2 shrink-0">
        <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
          Công việc tuần ({weeklyTasks.filter((t) => t.status !== 'Đã xong').length})
        </h2>

        <div className="flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-[#DDF5E8] dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setFilter('active')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                filter === 'active'
                  ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Đang mở
            </button>
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                filter === 'all'
                  ? 'bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-300 shadow-xs font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Tất cả
            </button>
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="h-8 px-2.5 rounded-lg border border-[#C7ECD9] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-violet-500 text-slate-700 dark:text-slate-200 hover:text-violet-600 dark:hover:text-violet-400 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="p-4 border-b border-[#EAE6F6] dark:border-slate-800 bg-[#FAF8FF] dark:bg-slate-950/50 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {editing ? 'Chỉnh sửa công việc' : 'Thêm công việc mới'}
            </span>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <AutoExpandField
            required
            allowNewlines
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nội dung công việc..."
            className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 items-start gap-2">
            <AutoExpandField
              required
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              placeholder="Người phụ trách"
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
            <input
              type="date"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            />
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
            >
              <option value="Chưa làm">Chưa làm</option>
              <option value="Đang làm">Đang làm</option>
              <option value="Đã xong">Đã xong</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="h-8 px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-8 px-3.5 rounded-lg bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs font-semibold disabled:opacity-50"
            >
              {saving ? 'Đang lưu...' : 'Lưu việc'}
            </button>
          </div>
        </form>
      )}

      <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1 min-h-0 overflow-y-auto">
        {visibleTasks.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">Chưa có công việc</p>
          </div>
        ) : (
          visibleTasks.map((task) => {
            const parsedDeadline = task.deadline ? parseISO(task.deadline) : null;
            const overdue =
              task.status !== 'Đã xong' &&
              parsedDeadline &&
              !isNaN(parsedDeadline.getTime()) &&
              isBefore(parsedDeadline, todayStart);

            return (
              <div
                key={task.id}
                className="px-4 py-2.5 flex items-start justify-between gap-2.5 hover:bg-[#FAF8FF] dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => cycleStatus(task)}
                    className="mt-0.5 shrink-0 text-slate-400 hover:text-violet-500 dark:hover:text-violet-400 transition-colors"
                    title="Chuyển trạng thái"
                  >
                    {task.status === 'Đã xong' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : task.status === 'Đang làm' ? (
                      <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Circle className="w-4 h-4" />
                    )}
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-medium leading-snug ${
                        task.status === 'Đã xong'
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      <span>{task.assignee}</span>
                      <span aria-hidden="true"> · </span>
                      <span className={overdue ? 'text-red-600 dark:text-red-400 font-medium' : ''}>
                        Hạn{' '}
                        {parsedDeadline && !isNaN(parsedDeadline.getTime())
                          ? format(parsedDeadline, 'dd/MM')
                          : task.deadline}
                        {overdue ? ' (Quá hạn)' : ''}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{task.status}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(task)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    aria-label="Sửa công việc"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(task)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                    aria-label="Xóa công việc"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
