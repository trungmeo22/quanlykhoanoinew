import React, { useState, useEffect } from 'react';
import { Plus, Search, Edit2, Trash2, Activity, ArrowLeft, Calendar as CalendarIcon } from 'lucide-react';
import { format, parseISO, subDays, startOfDay } from 'date-fns';
import { collection, onSnapshot, doc, setDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
import { db, auth } from '../firebase';

interface NewVitalSignRecord {
  id: string;
  patientName: string;
  room: string;
  datetime: string; // ISO string or YYYY-MM-DDTHH:mm
  bloodPressure: string;
  pulse: number | '';
  temperature: number | '';
  spO2: number | '';
  note: string;
}

interface NewVitalSignsManagementProps {
  onBack: () => void;
}

export default function NewVitalSignsManagement({ onBack }: NewVitalSignsManagementProps) {
  const [records, setRecords] = useState<NewVitalSignRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingRecord, setEditingRecord] = useState<NewVitalSignRecord | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Form states
  const [patientName, setPatientName] = useState('');
  const [room, setRoom] = useState('');
  const [datetime, setDatetime] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [bloodPressure, setBloodPressure] = useState('');
  const [pulse, setPulse] = useState<number | ''>('');
  const [temperature, setTemperature] = useState<number | ''>('');
  const [spO2, setSpO2] = useState<number | ''>('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!auth.currentUser) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'new_vs_records'), orderBy('datetime', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const recordsData: NewVitalSignRecord[] = [];
      snapshot.forEach((doc) => {
        recordsData.push(doc.data() as NewVitalSignRecord);
      });
      setRecords(recordsData);
      setLoading(false);
    }, (error) => {
      console.error("Error fetching new VS records:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const filteredRecords = records.filter(r => {
    if (!searchTerm.trim()) {
      const recordDate = startOfDay(parseISO(r.datetime));
      const sevenDaysAgo = startOfDay(subDays(new Date(), 7));
      return recordDate >= sevenDaysAgo;
    }
    
    return r.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
           r.room.toLowerCase().includes(searchTerm.toLowerCase());
  });

  // Group by date for timeline view
  const groupedRecords = filteredRecords.reduce((acc, record) => {
    const date = record.datetime.split('T')[0];
    if (!acc[date]) {
      acc[date] = [];
    }
    acc[date].push(record);
    return acc;
  }, {} as Record<string, NewVitalSignRecord[]>);

  const sortedDates = Object.keys(groupedRecords).sort((a, b) => b.localeCompare(a));
  sortedDates.forEach(d => {
    groupedRecords[d].sort((a, b) => b.datetime.localeCompare(a.datetime));
  });

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;

    try {
      if (editingRecord) {
        const updatedRecord: NewVitalSignRecord = {
          ...editingRecord,
          patientName,
          room,
          datetime,
          bloodPressure,
          pulse,
          temperature,
          spO2,
          note
        };
        await setDoc(doc(db, 'new_vs_records', editingRecord.id), updatedRecord);
      } else {
        const newRecord: NewVitalSignRecord = {
          id: Date.now().toString(),
          patientName,
          room,
          datetime,
          bloodPressure,
          pulse,
          temperature,
          spO2,
          note
        };
        await setDoc(doc(db, 'new_vs_records', newRecord.id), newRecord);
      }
      setShowAddModal(false);
      resetForm();
    } catch (error) {
      console.error("Error saving new VS record:", error);
    }
  };

  const handleEditRecord = (record: NewVitalSignRecord) => {
    setEditingRecord(record);
    setPatientName(record.patientName);
    setRoom(record.room);
    setDatetime(record.datetime);
    setBloodPressure(record.bloodPressure);
    setPulse(record.pulse);
    setTemperature(record.temperature);
    setSpO2(record.spO2);
    setNote(record.note || '');
    setShowAddModal(true);
  };

  const handleDeleteRecord = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await deleteDoc(doc(db, 'new_vs_records', id));
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting new VS record:", error);
    }
  };

  const resetForm = () => {
    setShowAddModal(false);
    setEditingRecord(null);
    setPatientName('');
    setRoom('');
    setDatetime(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
    setBloodPressure('');
    setPulse('');
    setTemperature('');
    setSpO2('');
    setNote('');
  };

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
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center">
              <Activity className="w-8 h-8 mr-3 text-amber-500" />
              Báo DHST mới
            </h1>
            <p className="text-gray-500 dark:text-gray-400 mt-1">
              Danh sách bệnh nhân đang theo dõi DHST
            </p>
          </div>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowAddModal(true);
          }}
          className="flex items-center justify-center px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors shadow-sm"
        >
          <Plus className="w-5 h-5 mr-2" />
          Add Patient
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="p-4 border-b border-gray-100 dark:border-gray-700 h-[50px] pt-[13px]">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Tìm kiếm bệnh nhân, phòng..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all h-[30px] ml-0 -mt-[8px] pt-[8px]"
            />
          </div>
        </div>

        {/* Data View */}
        <div className="space-y-6 md:p-0 pb-6">
          {sortedDates.length === 0 ? (
            <div className="text-center py-12">
              <Activity className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
              <p className="text-gray-500 dark:text-gray-400">Không tìm thấy dữ liệu</p>
            </div>
          ) : (
            sortedDates.map(d => (
              <div key={d} className="md:border-b md:border-gray-100 md:dark:border-gray-700 md:last:border-0">
                
                {/* Mobile Date Header */}
                <div className="block md:hidden mb-4 px-4 pt-[3px] pb-[3px]">
                  <span className="inline-block px-3 py-1.5 bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 text-sm font-bold rounded-md uppercase tracking-wide">
                    Ngày {format(parseISO(d), 'dd/MM/yyyy')}
                  </span>
                </div>

                {/* Desktop Date Header */}
                <div className="hidden md:flex bg-gray-50 dark:bg-gray-900/50 px-4 md:px-6 py-3 border-b border-gray-100 dark:border-gray-700 rounded-t-xl md:rounded-none">
                  <h2 className="text-sm font-bold text-gray-900 dark:text-white flex items-center">
                    <CalendarIcon className="w-4 h-4 mr-2 text-blue-500" />
                    Ngày {format(parseISO(d), 'dd/MM/yyyy')}
                  </h2>
                </div>
                
                {/* Mobile View (Cards) */}
                <div className="block md:hidden px-4 space-y-4 -mt-[15px] pt-0">
                  {groupedRecords[d].map((record) => {
                    const time = format(parseISO(record.datetime), 'HH:mm');
                    return (
                      <div key={record.id} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm relative flex">
                        {/* Left purple border */}
                        <div className="w-1.5 bg-purple-500 rounded-l-xl flex-shrink-0"></div>
                        
                        <div className="p-4 flex-1 pt-[10px] h-[185.688px]">
                          {/* Header: Time | Room & Actions */}
                          <div className="flex justify-between items-center mb-0 ml-0 -mt-[10px] text-[11px] leading-[19px]">
                            <div className="flex items-center">
                              <span className="text-2xl font-bold text-gray-900 dark:text-white">{time}</span>
                              <div className="w-px h-6 bg-gray-300 dark:bg-gray-600 mx-3"></div>
                              <span className="text-2xl font-bold text-red-600 dark:text-red-400">{record.room}</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <button 
                                onClick={() => handleEditRecord(record)}
                                className="text-gray-400 hover:text-blue-600 transition-colors"
                              >
                                <Edit2 className="w-5 h-5" />
                              </button>
                              <button 
                                onClick={() => setDeleteConfirm(record.id)}
                                className="text-gray-400 hover:text-red-600 transition-colors"
                              >
                                <Trash2 className="w-5 h-5" />
                              </button>
                            </div>
                          </div>

                          {/* Patient Name */}
                          <div className="mb-4">
                            <span className="text-[18px] font-bold text-gray-800 dark:text-gray-100">
                              {record.patientName}
                            </span>
                          </div>

                          {/* Vitals Grid */}
                          <div className="grid grid-cols-4 gap-2 mb-3">
                            {/* HA */}
                            <div className="bg-red-50 dark:bg-red-900/20 rounded-lg p-2 text-center flex flex-col justify-center">
                              <span className="text-[11px] font-medium text-red-400 dark:text-red-300 uppercase mb-1">HA</span>
                              <span className="font-bold text-red-600 dark:text-red-400 text-sm sm:text-base leading-none">{record.bloodPressure || '-'}</span>
                            </div>
                            {/* MẠCH */}
                            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-2 text-center flex flex-col justify-center">
                              <span className="text-[11px] font-medium text-blue-400 dark:text-blue-300 uppercase mb-1">Mạch</span>
                              <span className="font-bold text-blue-600 dark:text-blue-400 text-sm sm:text-base leading-none">{record.pulse || '-'}</span>
                            </div>
                            {/* T° */}
                            <div className="bg-amber-50 dark:bg-amber-900/20 rounded-lg p-2 text-center flex flex-col justify-center">
                              <span className="text-[11px] font-medium text-amber-500 dark:text-amber-400 uppercase mb-1">T°</span>
                              <span className="font-bold text-amber-600 dark:text-amber-500 text-sm sm:text-base leading-none">{record.temperature || '-'}</span>
                            </div>
                            {/* SPO2 */}
                            <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-lg p-2 text-center flex flex-col justify-center">
                              <span className="text-[11px] font-medium text-emerald-400 dark:text-emerald-300 uppercase mb-1">SpO2</span>
                              <span className="font-bold text-emerald-600 dark:text-emerald-400 text-sm sm:text-base leading-none">{record.spO2 || '-'}</span>
                            </div>
                          </div>

                          {/* Note */}
                          <div className="border border-red-100 dark:border-red-900/30 rounded-md p-2.5 bg-white dark:bg-gray-800 text-[12px]">
                            <span className="text-sm italic text-gray-500 dark:text-gray-400">
                              Chú thích: {record.note || 'Không có'}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Tablet/PC View (Table) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[800px]">
                    <thead className="bg-gray-50/50 dark:bg-gray-800/50 border-b border-gray-100 dark:border-gray-700">
                      <tr>
                        <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Bệnh nhân</th>
                        <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300 w-24">Giờ</th>
                        <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">HA</th>
                        <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Mạch</th>
                        <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Nhiệt độ</th>
                        <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">SpO2</th>
                        <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Chú thích</th>
                        <th className="px-6 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300 text-right w-24">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                      {groupedRecords[d].map((record) => {
                        const time = format(parseISO(record.datetime), 'HH:mm');
                        return (
                          <tr key={record.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                            <td className="px-6 py-3">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-gray-900 dark:text-white">{record.patientName}</span>
                                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300">
                                  {record.room}
                                </span>
                              </div>
                            </td>
                            <td className="px-6 py-3">
                              <span className="font-bold text-amber-600 dark:text-amber-400">{time}</span>
                            </td>
                            <td className="px-6 py-3">
                              <span className="font-medium text-gray-900 dark:text-white">{record.bloodPressure || '-'}</span>
                            </td>
                            <td className="px-6 py-3">
                              <span className="font-medium text-gray-900 dark:text-white">{record.pulse || '-'}</span>
                            </td>
                            <td className="px-6 py-3">
                              <span className="font-medium text-gray-900 dark:text-white">{record.temperature || '-'}</span>
                            </td>
                            <td className="px-6 py-3">
                              <span className="font-medium text-gray-900 dark:text-white">{record.spO2 || '-'}</span>
                            </td>
                            <td className="px-6 py-3">
                              <span className="text-gray-700 dark:text-gray-300 text-sm line-clamp-2">{record.note || '-'}</span>
                            </td>
                            <td className="px-6 py-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <button 
                                  onClick={() => handleEditRecord(record)}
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
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 w-full max-w-lg shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
              {editingRecord ? 'Sửa dữ liệu DHST' : 'Thêm bệnh nhân mới'}
            </h3>
            <form onSubmit={handleSaveRecord} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tên bệnh nhân</label>
                  <input
                    type="text"
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="Nhập tên bệnh nhân"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Phòng</label>
                  <input
                    type="text"
                    required
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: P.101"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Thời điểm</label>
                <input
                  type="datetime-local"
                  required
                  value={datetime}
                  onChange={(e) => setDatetime(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                />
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
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mạch</label>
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
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nhiệt độ</label>
                  <input
                    type="number"
                    step="0.1"
                    value={temperature}
                    onChange={(e) => setTemperature(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 37.2"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">SpO2</label>
                  <input
                    type="number"
                    value={spO2}
                    onChange={(e) => setSpO2(e.target.value ? Number(e.target.value) : '')}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    placeholder="VD: 98"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Chú thích</label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all resize-none"
                  placeholder="Ghi chú thêm..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 mt-6 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={resetForm}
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
                onClick={() => handleDeleteRecord(deleteConfirm)}
                className="px-4 py-2 rounded-xl bg-red-600 text-white hover:bg-red-700 transition-colors font-medium shadow-sm"
              >
                Xoá
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
