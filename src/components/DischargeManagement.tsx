import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Search, Calendar as CalendarIcon, Edit2, Trash2, Activity, Save, X, AlertCircle } from 'lucide-react';
import { format, parseISO, subDays, isAfter, startOfDay } from 'date-fns';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, setDoc, query, orderBy } from 'firebase/firestore';

interface DischargeRecord {
  id: string;
  patientName: string;
  room: string;
  note: string;
  date: string;
  createdAt: string;
}

interface NewDischargeRow {
  id: string;
  patientName: string;
  room: string;
  note: string;
}

interface DischargeManagementProps {
  onBack: () => void;
}

export default function DischargeManagement({ onBack }: DischargeManagementProps) {
  const [records, setRecords] = useState<DischargeRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Add Modal State
  const [newRows, setNewRows] = useState<NewDischargeRow[]>([
    { id: Date.now().toString(), patientName: '', room: '', note: '' }
  ]);
  const [addDate, setAddDate] = useState(format(new Date(), 'yyyy-MM-dd'));

  // Edit Modal State
  const [editingRecord, setEditingRecord] = useState<DischargeRecord | null>(null);

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'discharge_records'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setRecords(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as DischargeRecord)));
    }, (error) => {
      console.error("Error fetching discharge_records:", error);
    });

    return () => unsubscribe();
  }, []);

  const handleAddRow = () => {
    setNewRows([...newRows, { id: Date.now().toString(), patientName: '', room: '', note: '' }]);
  };

  const handleRemoveRow = (id: string) => {
    if (newRows.length > 1) {
      setNewRows(newRows.filter(row => row.id !== id));
    }
  };

  const handleRowChange = (id: string, field: keyof NewDischargeRow, value: string) => {
    setNewRows(newRows.map(row => row.id === id ? { ...row, [field]: value } : row));
  };

  const handleSaveAll = async () => {
    // Filter out empty rows
    const validRows = newRows.filter(row => row.patientName.trim() !== '');
    
    if (validRows.length === 0) {
      alert('Vui lòng nhập ít nhất một bệnh nhân');
      return;
    }

    const newRecords: DischargeRecord[] = validRows.map(row => ({
      id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
      patientName: row.patientName,
      room: row.room || '',
      note: row.note || '',
      date: addDate,
      createdAt: new Date().toISOString()
    }));

    try {
      await Promise.all(newRecords.map(async (record) => {
        await addDoc(collection(db, 'discharge_records'), record);
      }));
      setShowAddModal(false);
      setNewRows([{ id: Date.now().toString(), patientName: '', room: '', note: '' }]);
      setAddDate(format(new Date(), 'yyyy-MM-dd'));
    } catch (error) {
      console.error("Error adding discharge records:", error);
    }
  };

  const handleEditSave = async () => {
    if (!editingRecord || !editingRecord.patientName.trim()) {
      alert('Vui lòng nhập tên bệnh nhân');
      return;
    }

    try {
      await setDoc(doc(db, 'discharge_records', editingRecord.id), editingRecord);
      setShowEditModal(false);
      setEditingRecord(null);
    } catch (error) {
      console.error("Error updating discharge record:", error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'discharge_records', id));
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting discharge record:", error);
    }
  };

  // Filter records: last 7 days if no search, otherwise search all
  const filteredRecords = records.filter(record => {
    if (!searchTerm.trim()) {
      const sevenDaysAgo = startOfDay(subDays(new Date(), 7));
      const recordDate = startOfDay(parseISO(record.date));
      return isAfter(recordDate, sevenDaysAgo) || recordDate.getTime() === sevenDaysAgo.getTime();
    }
    
    return record.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.room.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.note.toLowerCase().includes(searchTerm.toLowerCase());
  });

  // Group by date
  const groupedRecords = filteredRecords.reduce((acc, record) => {
    if (!acc[record.date]) {
      acc[record.date] = [];
    }
    acc[record.date].push(record);
    return acc;
  }, {} as Record<string, DischargeRecord[]>);

  // Sort dates descending
  const sortedDates = Object.keys(groupedRecords).sort((a, b) => 
    new Date(b).getTime() - new Date(a).getTime()
  );

  // Sort records within each date by createdAt ascending (thứ tự nhập)
  sortedDates.forEach(date => {
    groupedRecords[date].sort((a, b) => 
      new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  });

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 pb-20 md:pb-0">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center">
              <button 
                onClick={onBack}
                className="mr-4 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-xl font-bold text-gray-900 dark:text-white">Báo ra viện</h1>
            </div>
            <button
              onClick={() => setShowAddModal(true)}
              className="flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors shadow-sm"
            >
              <Plus className="w-5 h-5 md:mr-2" />
              <span className="hidden md:inline">Add</span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          <div className="p-4 border-b border-gray-100 dark:border-gray-700">
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Tìm kiếm bệnh nhân, phòng..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
            </div>
          </div>

          {/* Data View */}
          <div className="space-y-6 md:p-0 pb-6">
            {sortedDates.length === 0 ? (
              <div className="text-center py-12">
                <Activity className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
                <p className="text-gray-500 dark:text-gray-400">Không tìm thấy dữ liệu báo ra viện trong 5 ngày gần nhất</p>
              </div>
            ) : (
              sortedDates.map(d => (
                <div key={d} className="md:border-b md:border-gray-100 md:dark:border-gray-700 md:last:border-0">
                  
                  {/* Date Header */}
                  <div className="bg-gray-50 dark:bg-gray-900/50 px-4 md:px-6 py-3 border-b border-gray-100 dark:border-gray-700 rounded-t-xl md:rounded-none">
                    <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center">
                      <CalendarIcon className="w-4 h-4 mr-2 text-blue-500" />
                      Ngày {format(parseISO(d), 'dd/MM/yyyy')} ({groupedRecords[d].length})
                    </h2>
                  </div>
                  
                  {/* Mobile View (Cards) */}
                  <div className="block md:hidden px-4 py-4 space-y-4">
                    {groupedRecords[d].map((record) => (
                      <div key={record.id} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-4 min-h-[110px] pt-[16px] -mt-[12px]">
                        <div className="flex justify-between items-start mb-[8px] -mt-[10px]">
                          <div>
                            <h3 className="text-lg font-bold text-gray-900 dark:text-white">{record.patientName}</h3>
                            <span className="inline-block mt-1 px-2 py-1 bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-xs font-medium rounded-md">
                              {record.room || 'Chưa xếp phòng'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button 
                              onClick={() => {
                                setEditingRecord(record);
                                setShowEditModal(true);
                              }}
                              className="p-1.5 text-gray-400 hover:text-blue-600 transition-colors bg-gray-50 dark:bg-gray-700 rounded-lg"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => setDeleteConfirm(record.id)}
                              className="p-1.5 text-gray-400 hover:text-red-600 transition-colors bg-gray-50 dark:bg-gray-700 rounded-lg"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        {record.note && (
                          <div className="mt-3 pt-3 border-t border-gray-100 dark:border-gray-700">
                            <p className="text-sm text-gray-600 dark:text-gray-300 -mt-[14px]">
                              <span className="font-medium text-gray-500 dark:text-gray-400">Chú thích: </span>
                              {record.note}
                            </p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Tablet/PC View (Table) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700">
                          <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Tên bệnh nhân</th>
                          <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Phòng</th>
                          <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Chú thích</th>
                          <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-right">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                        {groupedRecords[d].map((record) => (
                          <tr key={record.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                            <td className="py-3 px-6">
                              <span className="font-medium text-gray-900 dark:text-white">{record.patientName}</span>
                            </td>
                            <td className="py-3 px-6">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                                {record.room || '-'}
                              </span>
                            </td>
                            <td className="py-3 px-6">
                              <span className="text-sm text-gray-600 dark:text-gray-300">{record.note || '-'}</span>
                            </td>
                            <td className="py-3 px-6 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button 
                                  onClick={() => {
                                    setEditingRecord(record);
                                    setShowEditModal(true);
                                  }}
                                  className="p-1.5 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                                  title="Sửa"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button 
                                  onClick={() => setDeleteConfirm(record.id)}
                                  className="p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                                  title="Xóa"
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
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-700">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Thêm báo ra viện</h3>
              <button 
                onClick={() => setShowAddModal(false)}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Ngày ra viện
              </label>
              <input
                type="date"
                value={addDate}
                onChange={(e) => setAddDate(e.target.value)}
                className="w-full md:w-auto px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-4">
              {newRows.map((row, index) => (
                <div key={row.id} className="bg-gray-50 dark:bg-gray-900/50 p-4 rounded-xl border border-gray-200 dark:border-gray-700 relative">
                  <div className="absolute top-4 right-4">
                    {newRows.length > 1 && (
                      <button 
                        onClick={() => handleRemoveRow(row.id)}
                        className="p-1.5 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                        title="Xoá dòng này"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  
                  <h4 className="text-sm font-bold text-gray-500 dark:text-gray-400 mb-3 uppercase tracking-wider">
                    Bệnh nhân {index + 1}
                  </h4>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Tên bệnh nhân *
                      </label>
                      <input
                        type="text"
                        value={row.patientName}
                        onChange={(e) => handleRowChange(row.id, 'patientName', e.target.value)}
                        placeholder="Nhập tên..."
                        className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                        Phòng
                      </label>
                      <input
                        type="text"
                        value={row.room}
                        onChange={(e) => handleRowChange(row.id, 'room', e.target.value)}
                        placeholder="VD: 201"
                        className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                      Chú thích
                    </label>
                    <textarea
                      value={row.note}
                      onChange={(e) => handleRowChange(row.id, 'note', e.target.value)}
                      placeholder="Ghi chú thêm..."
                      rows={2}
                      className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                    />
                  </div>
                </div>
              ))}
              
              <button
                onClick={handleAddRow}
                className="w-full py-3 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-xl text-gray-500 dark:text-gray-400 font-medium hover:border-blue-500 hover:text-blue-500 dark:hover:border-blue-400 dark:hover:text-blue-400 transition-colors flex items-center justify-center"
              >
                <Plus className="w-5 h-5 mr-2" />
                Add Row
              </button>
            </div>

            <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex justify-end gap-3">
              <button
                onClick={() => setShowAddModal(false)}
                className="px-6 py-2 rounded-xl font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveAll}
                className="px-6 py-2 rounded-xl font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors flex items-center shadow-sm"
              >
                <Save className="w-4 h-4 mr-2" />
                Save All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-700">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Sửa báo ra viện</h3>
              <button 
                onClick={() => {
                  setShowEditModal(false);
                  setEditingRecord(null);
                }}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Ngày ra viện
                </label>
                <input
                  type="date"
                  value={editingRecord.date}
                  onChange={(e) => setEditingRecord({...editingRecord, date: e.target.value})}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Tên bệnh nhân *
                </label>
                <input
                  type="text"
                  value={editingRecord.patientName}
                  onChange={(e) => setEditingRecord({...editingRecord, patientName: e.target.value})}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Phòng
                </label>
                <input
                  type="text"
                  value={editingRecord.room}
                  onChange={(e) => setEditingRecord({...editingRecord, room: e.target.value})}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Chú thích
                </label>
                <textarea
                  value={editingRecord.note}
                  onChange={(e) => setEditingRecord({...editingRecord, note: e.target.value})}
                  rows={3}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                />
              </div>
            </div>

            <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowEditModal(false);
                  setEditingRecord(null);
                }}
                className="px-6 py-2 rounded-xl font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleEditSave}
                className="px-6 py-2 rounded-xl font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors shadow-sm"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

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
                Bạn có chắc muốn xoá báo ra viện này? Hành động này không thể hoàn tác.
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
