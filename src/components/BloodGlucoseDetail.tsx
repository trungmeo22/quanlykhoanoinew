import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Edit2, Trash2, Calendar as CalendarIcon, Clock, Activity } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { BGPatient } from './BloodGlucoseManagement';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, setDoc, query, where, orderBy } from 'firebase/firestore';

interface BGRecord {
  id: string;
  patientId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  testResult?: number | '';
  insulinType?: string;
  dose?: number | '';
  note?: string;
  createdAt?: string;
}

interface BloodGlucoseDetailProps {
  patient: BGPatient;
  onBack: () => void;
}

const TIME_SLOTS = ['06:00', '11:00', '17:00', '21:00'];

export default function BloodGlucoseDetail({ patient, onBack }: BloodGlucoseDetailProps) {
  const [records, setRecords] = useState<BGRecord[]>([]);

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<BGRecord | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Add Form States
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [selectedTimes, setSelectedTimes] = useState<string[]>([]);
  const [customTime, setCustomTime] = useState('');
  const [formData, setFormData] = useState<Record<string, { testResult: number | ''; insulinType: string; dose: number | ''; note: string }>>({});

  // Edit Form States
  const [editTime, setEditTime] = useState('');
  const [editTestResult, setEditTestResult] = useState<number | ''>('');
  const [editInsulinType, setEditInsulinType] = useState('');
  const [editDose, setEditDose] = useState<number | ''>('');
  const [editNote, setEditNote] = useState('');

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'bg_records'), where('patientId', '==', patient.id));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setRecords(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as BGRecord)));
    }, (error) => {
      console.error("Error fetching bg_records:", error);
    });

    return () => unsubscribe();
  }, [patient.id]);

  const toggleTimeSlot = (time: string) => {
    if (selectedTimes.includes(time)) {
      setSelectedTimes(selectedTimes.filter(t => t !== time));
      const newFormData = { ...formData };
      delete newFormData[time];
      setFormData(newFormData);
    } else {
      setSelectedTimes([...selectedTimes, time]);
      setFormData({
        ...formData,
        [time]: { testResult: '', insulinType: '', dose: '', note: '' }
      });
    }
  };

  const handleAddCustomTime = () => {
    if (customTime && !selectedTimes.includes(customTime)) {
      setSelectedTimes([...selectedTimes, customTime]);
      setFormData({
        ...formData,
        [customTime]: { testResult: '', insulinType: '', dose: '', note: '' }
      });
      setCustomTime('');
    }
  };

  const handleFormDataChange = (time: string, field: string, value: any) => {
    setFormData({
      ...formData,
      [time]: {
        ...formData[time],
        [field]: value
      }
    });
  };

  const handleSaveNewDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedTimes.length === 0) return;

    const newRecords: BGRecord[] = selectedTimes.map(time => ({
      id: Date.now().toString() + Math.random().toString(),
      patientId: patient.id,
      date: selectedDate,
      time,
      testResult: formData[time].testResult,
      insulinType: formData[time].insulinType,
      dose: formData[time].dose,
      note: formData[time].note,
      createdAt: new Date().toISOString()
    }));

    try {
      await Promise.all(newRecords.map(async (record) => {
        await addDoc(collection(db, 'bg_records'), record);
      }));
      resetAddForm();
    } catch (error) {
      console.error("Error saving new day records:", error);
    }
  };

  const handleEditClick = (record: BGRecord) => {
    setEditingRecord(record);
    setEditTime(record.time);
    setEditTestResult(record.testResult ?? '');
    setEditInsulinType(record.insulinType || '');
    setEditDose(record.dose ?? '');
    setEditNote(record.note || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord) return;

    const updatedRecord = { ...editingRecord, time: editTime, testResult: editTestResult, insulinType: editInsulinType, dose: editDose, note: editNote };
    try {
      await setDoc(doc(db, 'bg_records', editingRecord.id), updatedRecord);
      setEditingRecord(null);
    } catch (error) {
      console.error("Error saving edit:", error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'bg_records', id));
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting record:", error);
    }
  };

  const resetAddForm = () => {
    setShowAddForm(false);
    setSelectedDate(format(new Date(), 'yyyy-MM-dd'));
    setSelectedTimes([]);
    setFormData({});
    setCustomTime('');
  };

  // Group records by date
  const groupedRecords = records.reduce((acc, record) => {
    if (!acc[record.date]) {
      acc[record.date] = [];
    }
    acc[record.date].push(record);
    return acc;
  }, {} as Record<string, BGRecord[]>);

  // Sort dates descending, and times ascending within each date
  const sortedDates = Object.keys(groupedRecords).sort((a, b) => b.localeCompare(a));
  sortedDates.forEach(date => {
    groupedRecords[date].sort((a, b) => a.time.localeCompare(b.time));
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <button 
            onClick={onBack}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors flex-shrink-0"
          >
            <ArrowLeft className="w-6 h-6 text-gray-600 dark:text-gray-300" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{patient.name}</h1>
            <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400 mt-1">
              <span>{patient.room}</span>
              <span>•</span>
              <span>{patient.doctor}</span>
            </div>
          </div>
        </div>
        <button
          onClick={() => setShowAddForm(true)}
          className="flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors shadow-sm"
        >
          <Plus className="w-5 h-5 mr-2" />
          Thêm lượt test đường mới
        </button>
      </div>

      {showAddForm && (
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Thêm lượt test đường mới</h2>
          <form onSubmit={handleSaveNewDay} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ngày theo dõi</label>
              <input
                type="date"
                required
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full sm:w-auto px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Chọn các mốc giờ</label>
              <div className="flex flex-wrap gap-2 mb-3">
                {TIME_SLOTS.map(time => (
                  <button
                    key={time}
                    type="button"
                    onClick={() => toggleTimeSlot(time)}
                    className={`px-4 py-2 rounded-xl border font-medium transition-colors ${
                      selectedTimes.includes(time)
                        ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-900/30 dark:border-blue-800 dark:text-blue-400'
                        : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50 dark:bg-gray-800 dark:border-gray-700 dark:text-gray-300 dark:hover:bg-gray-700'
                    }`}
                  >
                    {time}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 max-w-xs">
                <input
                  type="time"
                  value={customTime}
                  onChange={(e) => setCustomTime(e.target.value)}
                  className="flex-1 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTime}
                  disabled={!customTime}
                  className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-50 font-medium"
                >
                  Thêm giờ
                </button>
              </div>
            </div>

            {selectedTimes.length > 0 && (
              <div className="space-y-4 border-t border-gray-100 dark:border-gray-700 pt-4">
                <h3 className="font-medium text-gray-900 dark:text-white">Nhập kết quả cho các mốc giờ:</h3>
                {selectedTimes.sort().map(time => (
                  <div key={time} className="p-4 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-700">
                    <div className="font-bold text-blue-600 dark:text-blue-400 mb-3 flex items-center">
                      <Clock className="w-4 h-4 mr-2" />
                      {time}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Kết quả test (mmol/L)</label>
                        <input
                          type="number"
                          step="0.1"
                          value={formData[time]?.testResult ?? ''}
                          onChange={(e) => handleFormDataChange(time, 'testResult', e.target.value ? Number(e.target.value) : '')}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm"
                          placeholder="VD: 8.2"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Loại Insulin</label>
                        <input
                          type="text"
                          value={formData[time]?.insulinType ?? ''}
                          onChange={(e) => handleFormDataChange(time, 'insulinType', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm"
                          placeholder="VD: Actrapid"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Liều lượng (UI)</label>
                        <input
                          type="number"
                          value={formData[time]?.dose ?? ''}
                          onChange={(e) => handleFormDataChange(time, 'dose', e.target.value ? Number(e.target.value) : '')}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm"
                          placeholder="VD: 4"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Chú thích</label>
                        <input
                          type="text"
                          value={formData[time]?.note ?? ''}
                          onChange={(e) => handleFormDataChange(time, 'note', e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all text-sm"
                          placeholder="VD: Trước ăn sáng, sau ăn trưa..."
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-700">
              <button
                type="button"
                onClick={resetAddForm}
                className="px-6 py-2 rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={selectedTimes.length === 0}
                className="px-6 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors font-medium shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Form Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 w-full max-w-md shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Sửa kết quả ({editingRecord.time})</h3>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Giờ</label>
                <input
                  type="time"
                  required
                  value={editTime}
                  onChange={(e) => setEditTime(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Kết quả test (mmol/L)</label>
                <input
                  type="number"
                  step="0.1"
                  value={editTestResult}
                  onChange={(e) => setEditTestResult(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Loại Insulin</label>
                <input
                  type="text"
                  value={editInsulinType}
                  onChange={(e) => setEditInsulinType(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Liều lượng (UI)</label>
                <input
                  type="number"
                  value={editDose}
                  onChange={(e) => setEditDose(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Chú thích</label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="VD: Trước ăn sáng, sau ăn trưa..."
                />
              </div>
              <div className="flex justify-end gap-3 pt-4 mt-6 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors font-medium"
                >
                  Huỷ
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors font-medium shadow-sm"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">Xác nhận xoá</h3>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Bạn có chắc muốn xoá dữ liệu này?
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors font-medium"
              >
                Huỷ
              </button>
              <button
                onClick={() => handleDelete(deleteConfirm)}
                className="px-4 py-2 rounded-xl bg-red-600 text-white hover:bg-red-700 transition-colors font-medium shadow-sm"
              >
                Xoá
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table View */}
      <div className="space-y-8">
        {sortedDates.length === 0 ? (
          <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
            <Activity className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
            <p className="text-gray-500 dark:text-gray-400">Chưa có dữ liệu đường huyết</p>
          </div>
        ) : (
          sortedDates.map(date => (
            <div key={date} className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
              <div className="bg-gray-50 dark:bg-gray-900/50 px-6 py-4 border-b border-gray-100 dark:border-gray-700">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                  <CalendarIcon className="w-5 h-5 mr-2 text-blue-500" />
                  Ngày {format(parseISO(date), 'dd/MM/yyyy')}
                </h2>
              </div>
              {/* Mobile View (Compact Table) */}
              <div className="block md:hidden p-2">
                <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm">
                  <table className="w-full text-xs sm:text-sm text-left">
                    <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 border-b border-gray-200 dark:border-gray-700">
                      <tr>
                        <th className="px-2 py-2.5 font-semibold w-14">Giờ</th>
                        <th className="px-1 py-2.5 font-semibold text-center">KQ</th>
                        <th className="px-1 py-2.5 font-semibold text-center">Insulin</th>
                        <th className="px-1 py-2.5 font-semibold text-center">Liều</th>
                        <th className="px-2 py-2.5 font-semibold text-right w-[72px]"></th>
                      </tr>
                    </thead>
                      {groupedRecords[date].map((record) => (
                        <tbody key={record.id} className="border-b border-gray-100 dark:border-gray-700 last:border-0">
                          <tr className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                            <td className="px-2 py-2.5 font-bold text-blue-600 dark:text-blue-400 text-sm">{record.time}</td>
                            <td className="px-1 py-2.5 text-center font-medium text-gray-900 dark:text-white text-sm">
                              {record.testResult ? record.testResult : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-1 py-2.5 text-center font-medium text-gray-900 dark:text-white text-sm">
                              {record.insulinType ? record.insulinType : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-1 py-2.5 text-center font-medium text-gray-900 dark:text-white text-sm">
                              {record.dose ? record.dose : <span className="text-gray-400">-</span>}
                            </td>
                            <td className="px-2 py-2.5 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button 
                                  onClick={() => handleEditClick(record)}
                                  className="p-2 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button 
                                  onClick={() => setDeleteConfirm(record.id)}
                                  className="p-2 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                          {record.note && (
                            <tr className="bg-gray-50/50 dark:bg-gray-800/30">
                              <td colSpan={5} className="px-2 py-2 text-xs text-gray-600 dark:text-gray-400 border-t-0">
                                <span className="font-medium text-gray-700 dark:text-gray-300">Chú thích:</span> {record.note}
                              </td>
                            </tr>
                          )}
                        </tbody>
                      ))}
                  </table>
                </div>
              </div>

              {/* Tablet/PC View (Table) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead className="bg-gray-50/50 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-700">
                    <tr>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300 w-24">Giờ</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Kết quả (mmol/L)</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Loại Insulin</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Liều lượng (UI)</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Chú thích</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300 text-right w-24">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {groupedRecords[date].map((record) => (
                      <tr key={record.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                        <td className="px-6 py-3">
                          <span className="font-bold text-blue-600 dark:text-blue-400">{record.time}</span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="font-medium text-gray-900 dark:text-white">
                            {record.testResult ? record.testResult : <span className="text-gray-400 italic font-normal">chưa test</span>}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="font-medium text-gray-900 dark:text-white">
                            {record.insulinType ? record.insulinType : <span className="text-gray-400 italic font-normal">chưa nhập</span>}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="font-medium text-gray-900 dark:text-white">
                            {record.dose ? record.dose : <span className="text-gray-400 italic font-normal">chưa nhập</span>}
                          </span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="font-medium text-gray-900 dark:text-white">
                            {record.note ? record.note : <span className="text-gray-400 italic font-normal">-</span>}
                          </span>
                        </td>
                        <td className="px-6 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button 
                              onClick={() => handleEditClick(record)}
                              className="p-1.5 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                              title="Sửa"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => setDeleteConfirm(record.id)}
                              className="p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                              title="Xoá"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
