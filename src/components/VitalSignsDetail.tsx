import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Edit2, Trash2, Calendar as CalendarIcon, Activity } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { collection, onSnapshot, doc, setDoc, deleteDoc, query, where, orderBy } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { VSPatient } from './VitalSignsManagement';

interface VitalSignRecord {
  id: string;
  patientId: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  bloodPressure: string;
  pulse: number | '';
  spO2: number | '';
  temperature: number | '';
  note: string;
}

interface VitalSignsDetailProps {
  patient: VSPatient;
  onBack: () => void;
}

export default function VitalSignsDetail({ patient, onBack }: VitalSignsDetailProps) {
  const [records, setRecords] = useState<VitalSignRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<VitalSignRecord | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Add Form States
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [time, setTime] = useState(format(new Date(), 'HH:mm'));
  const [bloodPressure, setBloodPressure] = useState('');
  const [pulse, setPulse] = useState<number | ''>('');
  const [spO2, setSpO2] = useState<number | ''>('');
  const [temperature, setTemperature] = useState<number | ''>('');
  const [note, setNote] = useState('');

  // Edit Form States
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editBloodPressure, setEditBloodPressure] = useState('');
  const [editPulse, setEditPulse] = useState<number | ''>('');
  const [editSpO2, setEditSpO2] = useState<number | ''>('');
  const [editTemperature, setEditTemperature] = useState<number | ''>('');
  const [editNote, setEditNote] = useState('');

  useEffect(() => {
    if (!auth.currentUser) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'vs_records'),
      where('patientId', '==', patient.id)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const recordsData: VitalSignRecord[] = [];
      snapshot.forEach((doc) => {
        recordsData.push(doc.data() as VitalSignRecord);
      });
      setRecords(recordsData);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching VS records:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [patient.id]);

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;

    try {
      const newRecord: VitalSignRecord = {
        id: Date.now().toString(),
        patientId: patient.id,
        date,
        time,
        bloodPressure,
        pulse,
        spO2,
        temperature,
        note
      };

      await setDoc(doc(db, 'vs_records', newRecord.id), newRecord);
      resetForm();
    } catch (error) {
      console.error("Error saving VS record:", error);
    }
  };

  const handleEditClick = (record: VitalSignRecord) => {
    setEditingRecord(record);
    setEditDate(record.date);
    setEditTime(record.time);
    setEditBloodPressure(record.bloodPressure);
    setEditPulse(record.pulse);
    setEditSpO2(record.spO2);
    setEditTemperature(record.temperature);
    setEditNote(record.note || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRecord || !auth.currentUser) return;

    try {
      const updatedRecord: VitalSignRecord = {
        ...editingRecord,
        date: editDate,
        time: editTime,
        bloodPressure: editBloodPressure,
        pulse: editPulse,
        spO2: editSpO2,
        temperature: editTemperature,
        note: editNote
      };
      await setDoc(doc(db, 'vs_records', editingRecord.id), updatedRecord);
      setEditingRecord(null);
    } catch (error) {
      console.error("Error updating VS record:", error);
    }
  };

  const handleDelete = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'vs_records', id));
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting VS record:", error);
    }
  };

  const resetForm = () => {
    setShowAddForm(false);
    setEditingRecord(null);
    setDate(format(new Date(), 'yyyy-MM-dd'));
    setTime(format(new Date(), 'HH:mm'));
    setBloodPressure('');
    setPulse('');
    setSpO2('');
    setTemperature('');
    setNote('');
  };

  // Group records by date
  const groupedRecords = records.reduce((acc, record) => {
    if (!acc[record.date]) {
      acc[record.date] = [];
    }
    acc[record.date].push(record);
    return acc;
  }, {} as Record<string, VitalSignRecord[]>);

  // Sort dates descending, and times ascending within each date
  const sortedDates = Object.keys(groupedRecords).sort((a, b) => b.localeCompare(a));
  sortedDates.forEach(d => {
    groupedRecords[d].sort((a, b) => a.time.localeCompare(b.time));
  });

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Đang tải dữ liệu...</div>;
  }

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
          onClick={() => {
            resetForm();
            setShowAddForm(true);
          }}
          className="flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors shadow-sm"
        >
          <Plus className="w-5 h-5 mr-2" />
          Thêm lượt đo DHST mới
        </button>
      </div>

      {/* Add Form Modal */}
      {showAddForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
              Thêm dữ liệu DHST mới
            </h3>
            <form onSubmit={handleSaveNew} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ngày đo</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Thời điểm đo</label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Huyết áp</label>
                  <input
                    type="text"
                    value={bloodPressure}
                    onChange={(e) => setBloodPressure(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 120/80"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mạch (lần/phút)</label>
                  <input
                    type="number"
                    value={pulse}
                    onChange={(e) => setPulse(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 80"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">SpO2 (%)</label>
                  <input
                    type="number"
                    value={spO2}
                    onChange={(e) => setSpO2(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 98"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nhiệt độ (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={temperature}
                    onChange={(e) => setTemperature(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 37.2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Chú thích</label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-none"
                  placeholder="Ghi chú thêm..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 mt-6 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors font-medium shadow-sm"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Form Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
              Sửa dữ liệu DHST
            </h3>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ngày đo</label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Thời điểm đo</label>
                  <input
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Huyết áp</label>
                  <input
                    type="text"
                    value={editBloodPressure}
                    onChange={(e) => setEditBloodPressure(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 120/80"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mạch (lần/phút)</label>
                  <input
                    type="number"
                    value={editPulse}
                    onChange={(e) => setEditPulse(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 80"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">SpO2 (%)</label>
                  <input
                    type="number"
                    value={editSpO2}
                    onChange={(e) => setEditSpO2(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 98"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nhiệt độ (°C)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editTemperature}
                    onChange={(e) => setEditTemperature(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 37.2"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Chú thích</label>
                <textarea
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  rows={2}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-none"
                  placeholder="Ghi chú thêm..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 mt-6 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors font-medium shadow-sm"
                >
                  Save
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
              Bạn có chắc muốn xoá dữ liệu DHST này?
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

      {/* Data View */}
      <div className="space-y-8">
        {sortedDates.length === 0 ? (
          <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
            <Activity className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
            <p className="text-gray-500 dark:text-gray-400">Chưa có dữ liệu DHST</p>
          </div>
        ) : (
          sortedDates.map(d => (
            <div key={d} className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
              <div className="bg-gray-50 dark:bg-gray-900/50 px-6 py-4 border-b border-gray-100 dark:border-gray-700">
                <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                  <CalendarIcon className="w-5 h-5 mr-2 text-blue-500" />
                  Ngày {format(parseISO(d), 'dd/MM/yyyy')}
                </h2>
              </div>
              
              {/* Mobile View (Compact Table) */}
              <div className="block md:hidden p-2">
                <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 shadow-sm">
                  <table className="w-full text-xs sm:text-sm text-left">
                    <thead className="bg-gray-50 dark:bg-gray-900/50 text-gray-600 dark:text-gray-300 border-b border-gray-200 dark:border-gray-700">
                      <tr>
                        <th className="px-2 py-2.5 font-semibold w-14">Giờ</th>
                        <th className="px-1 py-2.5 font-semibold text-center">HA</th>
                        <th className="px-1 py-2.5 font-semibold text-center">Mạch</th>
                        <th className="px-1 py-2.5 font-semibold text-center">SpO2</th>
                        <th className="px-1 py-2.5 font-semibold text-center">Nhiệt</th>
                        <th className="px-2 py-2.5 font-semibold text-right w-[72px]"></th>
                      </tr>
                    </thead>
                      {groupedRecords[d].map((record) => (
                        <tbody key={record.id} className="border-b border-gray-100 dark:border-gray-700 last:border-0">
                          <tr className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                            <td className="px-2 py-2.5 font-bold text-blue-600 dark:text-blue-400 text-sm">{record.time}</td>
                            <td className="px-1 py-2.5 text-center font-medium text-gray-900 dark:text-white text-sm">{record.bloodPressure || '-'}</td>
                            <td className="px-1 py-2.5 text-center font-medium text-gray-900 dark:text-white text-sm">{record.pulse || '-'}</td>
                            <td className="px-1 py-2.5 text-center font-medium text-gray-900 dark:text-white text-sm">{record.spO2 || '-'}</td>
                            <td className="px-1 py-2.5 text-center font-medium text-gray-900 dark:text-white text-sm">{record.temperature || '-'}</td>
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
                              <td colSpan={6} className="px-2 py-2 text-xs text-gray-600 dark:text-gray-400 border-t-0">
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
                <table className="w-full text-left border-collapse min-w-[800px]">
                  <thead className="bg-gray-50/50 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-700">
                    <tr>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300 w-24">Giờ</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Huyết áp</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Mạch</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">SpO2</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Nhiệt độ</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Chú thích</th>
                      <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300 text-right w-24">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {groupedRecords[d].map((record) => (
                      <tr key={record.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                        <td className="px-6 py-3">
                          <span className="font-bold text-blue-600 dark:text-blue-400">{record.time}</span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="font-medium text-gray-900 dark:text-white">{record.bloodPressure || '-'}</span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="font-medium text-gray-900 dark:text-white">{record.pulse || '-'}</span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="font-medium text-gray-900 dark:text-white">{record.spO2 || '-'}</span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="font-medium text-gray-900 dark:text-white">{record.temperature || '-'}</span>
                        </td>
                        <td className="px-6 py-3">
                          <span className="text-gray-700 dark:text-gray-300">{record.note || '-'}</span>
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
