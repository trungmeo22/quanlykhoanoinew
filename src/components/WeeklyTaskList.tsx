import React, { useState, useEffect } from 'react';
import { WeeklyTask, TaskStatus } from '../types';
import { Plus, Edit2, Trash2, CheckCircle2, Circle, Clock, AlertCircle } from 'lucide-react';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, setDoc, query, orderBy } from 'firebase/firestore';

export default function WeeklyTaskList() {
  const [tasks, setTasks] = useState<WeeklyTask[]>([]);
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  
  // Form state
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState('');
  const [deadline, setDeadline] = useState('');
  const [status, setStatus] = useState<TaskStatus>('Chưa làm');

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'weekly_tasks'), orderBy('deadline', 'asc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setTasks(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as WeeklyTask)));
    }, (error) => {
      console.error("Error fetching weekly tasks:", error);
    });
    return () => unsubscribe();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !assignee || !deadline) return;
    
    const newTask: Omit<WeeklyTask, 'id'> = {
      title,
      assignee,
      deadline,
      status
    };
    
    try {
      await addDoc(collection(db, 'weekly_tasks'), newTask);
      setIsAdding(false);
      resetForm();
    } catch (error) {
      console.error("Error adding task:", error);
    }
  };

  const handleEdit = (task: WeeklyTask) => {
    setEditingId(task.id);
    setTitle(task.title);
    setAssignee(task.assignee);
    setDeadline(task.deadline);
    setStatus(task.status);
    setIsAdding(true);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;

    const updatedTask = { title, assignee, deadline, status };
    try {
      await setDoc(doc(db, 'weekly_tasks', editingId), updatedTask, { merge: true });
      setEditingId(null);
      setIsAdding(false);
      resetForm();
    } catch (error) {
      console.error("Error updating task:", error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'weekly_tasks', id));
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting task:", error);
    }
  };

  const resetForm = () => {
    setTitle('');
    setAssignee('');
    setDeadline('');
    setStatus('Chưa làm');
  };

  const getStatusColor = (status: TaskStatus) => {
    switch (status) {
      case 'Đã xong': return 'text-primary-600 bg-primary-50 dark:text-primary-400 dark:bg-primary-900/30 border-primary-200 dark:border-primary-800';
      case 'Đang làm': return 'text-primary-600 bg-primary-50 dark:text-primary-400 dark:bg-primary-900/30 border-primary-200 dark:border-primary-800';
      case 'Chưa làm': return 'text-gray-600 bg-gray-50 dark:text-gray-400 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700';
      default: return 'text-gray-600 bg-gray-50';
    }
  };

  const StatusIcon = ({ status }: { status: TaskStatus }) => {
    if (status === 'Đã xong') return <CheckCircle2 className="w-4 h-4 mr-1.5" />;
    if (status === 'Đang làm') return <Clock className="w-4 h-4 mr-1.5" />;
    return <Circle className="w-4 h-4 mr-1.5" />;
  };

  // Format date from YYYY-MM-DD to DD/MM
  const formatDate = (dateString: string) => {
    if (!dateString) return '';
    const parts = dateString.split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}`;
    }
    return dateString;
  };

  return (
    <div className="mt-8 bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
      <div className="p-4 sm:p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-800/50">
        <h2 className="text-lg font-bold text-primary-600 dark:text-primary-400">Công Việc Tuần</h2>
        {!isAdding && (
          <button
            onClick={() => { setIsAdding(true); setEditingId(null); resetForm(); }}
            className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-xl shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500/50 transition-colors"
          >
            <Plus className="w-4 h-4 mr-1.5" /> Báo công việc tuần
          </button>
        )}
      </div>

      {isAdding && (
        <div className="p-4 sm:p-6 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
            {editingId ? 'Chỉnh sửa công việc' : 'Thêm công việc mới'}
          </h3>
          <form onSubmit={editingId ? handleUpdate : handleAdd} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Công việc</label>
              <textarea
                placeholder="Nhập nội dung công việc..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="block w-full rounded-xl border-gray-300 dark:border-gray-600 shadow-sm focus:border-primary-500 focus:ring-primary-500 sm:text-sm dark:bg-gray-700 p-3 border min-h-[80px]"
                required
              />
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Phụ trách</label>
                <input
                  type="text"
                  placeholder="Người phụ trách"
                  value={assignee}
                  onChange={(e) => setAssignee(e.target.value)}
                  className="block w-full rounded-xl border-gray-300 dark:border-gray-600 shadow-sm focus:border-primary-500 focus:ring-primary-500 sm:text-sm dark:bg-gray-700 p-2.5 border"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Deadline</label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="block w-full rounded-xl border-gray-300 dark:border-gray-600 shadow-sm focus:border-primary-500 focus:ring-primary-500 sm:text-sm dark:bg-gray-700 p-2.5 border"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Trạng thái</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="block w-full rounded-xl border-gray-300 dark:border-gray-600 shadow-sm focus:border-primary-500 focus:ring-primary-500 sm:text-sm dark:bg-gray-700 p-2.5 border"
                >
                  <option value="Chưa làm">Chưa làm</option>
                  <option value="Đang làm">Đang làm</option>
                  <option value="Đã xong">Đã xong</option>
                </select>
              </div>
            </div>
            
            <div className="flex justify-end space-x-3 pt-4">
              <button 
                type="button" 
                onClick={() => { setIsAdding(false); setEditingId(null); }} 
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-xl shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-gray-300 dark:border-gray-600 dark:hover:bg-gray-600"
              >
                Cancel
              </button>
              <button 
                type="submit" 
                className="px-4 py-2 text-sm font-medium text-white bg-primary-600 border border-transparent rounded-xl shadow-sm hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile View (Cards) */}
      <div className="block sm:hidden p-4 space-y-4">
        {tasks.map((task) => (
          <div key={task.id} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-4">
            <div className="flex justify-between items-start mb-2">
              <h3 className="text-sm font-medium text-gray-900 dark:text-white">{task.title}</h3>
              <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(task.status)}`}>
                <StatusIcon status={task.status} />
                {task.status}
              </span>
            </div>
            <div className="flex justify-between items-center text-sm text-gray-500 dark:text-gray-400 mt-3">
              <div className="flex flex-col space-y-1">
                <span className="flex items-center"><span className="font-medium mr-1">Phụ trách:</span> {task.assignee}</span>
                <span className="flex items-center"><span className="font-medium mr-1">Deadline:</span> {formatDate(task.deadline)}</span>
              </div>
              <div className="flex space-x-2">
                <button onClick={() => handleEdit(task)} className="p-2 text-primary-600 bg-primary-50 rounded-lg hover:bg-primary-100 dark:text-primary-400 dark:bg-primary-900/30 dark:hover:bg-primary-900/50">
                  <Edit2 className="w-4 h-4" />
                </button>
                <button onClick={() => setDeleteConfirm(task.id)} className="p-2 text-red-600 bg-red-50 rounded-lg hover:bg-red-100 dark:text-red-400 dark:bg-red-900/30 dark:hover:bg-red-900/50">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
        {tasks.length === 0 && (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400">
            Chưa có công việc nào.
          </div>
        )}
      </div>

      {/* Desktop/Tablet View (Table) */}
      <div className="hidden sm:block overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-800/50">
            <tr>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-primary-600 dark:text-primary-400 uppercase tracking-wider w-2/5">Công việc</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-primary-600 dark:text-primary-400 uppercase tracking-wider w-1/5">Phụ trách</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-primary-600 dark:text-primary-400 uppercase tracking-wider w-1/5">Deadline</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-primary-600 dark:text-primary-400 uppercase tracking-wider">Trạng thái</th>
              <th scope="col" className="relative px-6 py-3"><span className="sr-only">Thao tác</span></th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
            {tasks.map((task) => (
              <tr key={task.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                <td className="px-6 py-4">
                  <div className="text-sm font-medium text-gray-900 dark:text-white">
                    {task.title}
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="text-sm text-gray-500 dark:text-gray-400">{task.assignee}</div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="text-sm text-gray-500 dark:text-gray-400">{formatDate(task.deadline)}</div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(task.status)}`}>
                    <StatusIcon status={task.status} />
                    {task.status}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                  <div className="flex justify-end space-x-2">
                    <button onClick={() => handleEdit(task)} className="p-1.5 text-primary-600 bg-primary-50 rounded-lg hover:bg-primary-100 dark:text-primary-400 dark:bg-primary-900/30 dark:hover:bg-primary-900/50" title="Edit">
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button onClick={() => setDeleteConfirm(task.id)} className="p-1.5 text-red-600 bg-red-50 rounded-lg hover:bg-red-100 dark:text-red-400 dark:bg-red-900/30 dark:hover:bg-red-900/50" title="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {tasks.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                  Chưa có công việc nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Xác nhận xoá</h3>
              <p className="text-gray-500 dark:text-gray-400 mb-6">
                Bạn có chắc muốn xoá công việc này?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setDeleteConfirm(null)}
                  className="flex-1 px-4 py-2.5 rounded-xl font-medium text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                >
                  Hủy
                </button>
                <button
                  onClick={() => handleDelete(deleteConfirm)}
                  className="flex-1 px-4 py-2.5 rounded-xl font-medium text-white bg-red-600 hover:bg-red-700 transition-colors shadow-sm"
                >
                  Xoá
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
