import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Search, Edit2, Trash2, Activity, Save, X, AlertCircle, Phone, User, Calendar, FileText } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, setDoc, query, orderBy } from 'firebase/firestore';

export type TestStatus = 'Chưa trả' | 'Đã trả';

export interface DelayedTestRecord {
  id: string;
  patientName: string;
  phone: string;
  testType: string;
  returnDate: string;
  doctor: string;
  status: TestStatus;
  createdAt: string;
}

interface DelayedTestResultManagementProps {
  onBack: () => void;
}

export default function DelayedTestResultManagement({ onBack }: DelayedTestResultManagementProps) {
  const [records, setRecords] = useState<DelayedTestRecord[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState<Partial<DelayedTestRecord>>({
    patientName: '',
    phone: '',
    testType: '',
    returnDate: format(new Date(), 'yyyy-MM-dd'),
    doctor: '',
    status: 'Chưa trả'
  });

  // Edit State
  const [editingRecord, setEditingRecord] = useState<DelayedTestRecord | null>(null);

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'delayed_test_records'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setRecords(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as DelayedTestRecord)));
    }, (error) => {
      console.error("Error fetching delayed_test_records:", error);
    });

    return () => unsubscribe();
  }, []);

  const handleSave = async () => {
    if (!formData.patientName?.trim()) {
      alert('Vui lòng nhập tên bệnh nhân');
      return;
    }

    const newRecord: DelayedTestRecord = {
      id: Date.now().toString(),
      patientName: formData.patientName || '',
      phone: formData.phone || '',
      testType: formData.testType || '',
      returnDate: formData.returnDate || format(new Date(), 'yyyy-MM-dd'),
      doctor: formData.doctor || '',
      status: formData.status as TestStatus || 'Chưa trả',
      createdAt: new Date().toISOString()
    };

    try {
      await addDoc(collection(db, 'delayed_test_records'), newRecord);
      setShowAddModal(false);
      resetForm();
    } catch (error) {
      console.error("Error adding record:", error);
    }
  };

  const handleEditSave = async () => {
    if (!editingRecord || !editingRecord.patientName.trim()) {
      alert('Vui lòng nhập tên bệnh nhân');
      return;
    }

    try {
      await setDoc(doc(db, 'delayed_test_records', editingRecord.id), editingRecord);
      setShowEditModal(false);
      setEditingRecord(null);
    } catch (error) {
      console.error("Error updating record:", error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'delayed_test_records', id));
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting record:", error);
    }
  };

  const resetForm = () => {
    setFormData({
      patientName: '',
      phone: '',
      testType: '',
      returnDate: format(new Date(), 'yyyy-MM-dd'),
      doctor: '',
      status: 'Chưa trả'
    });
  };

  // Filter records
  const filteredRecords = records.filter(record => {
    const matchesSearch = 
      record.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.phone.includes(searchTerm) ||
      record.doctor.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.testType.toLowerCase().includes(searchTerm.toLowerCase());

    return matchesSearch;
  });

  // Group by status
  const pendingRecords = filteredRecords.filter(r => r.status === 'Chưa trả');
  const completedRecords = filteredRecords.filter(r => r.status === 'Đã trả');

  const renderMobileCard = (record: DelayedTestRecord) => (
    <div key={record.id} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm p-4 relative overflow-hidden">
      {/* Status indicator line */}
      <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${record.status === 'Chưa trả' ? 'bg-amber-500' : 'bg-emerald-500'}`}></div>
      
      <div className="pl-2">
        <div className="flex justify-between items-start mb-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">{record.patientName}</h3>
            <div className="flex items-center text-sm text-gray-500 dark:text-gray-400 mt-1">
              <Phone className="w-3.5 h-3.5 mr-1.5" />
              {record.phone || 'Chưa có SĐT'}
            </div>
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

        <div className="grid grid-cols-2 gap-3 mb-3">
          <div className="bg-gray-50 dark:bg-gray-900/50 p-2.5 rounded-lg">
            <div className="flex items-center text-xs text-gray-500 dark:text-gray-400 mb-1">
              <User className="w-3.5 h-3.5 mr-1" /> BS Điều trị
            </div>
            <div className="font-medium text-gray-900 dark:text-white text-sm">{record.doctor || '-'}</div>
          </div>
          <div className="bg-gray-50 dark:bg-gray-900/50 p-2.5 rounded-lg">
            <div className="flex items-center text-xs text-gray-500 dark:text-gray-400 mb-1">
              <Calendar className="w-3.5 h-3.5 mr-1" /> Ngày hẹn
            </div>
            <div className="font-medium text-gray-900 dark:text-white text-sm">
              {record.returnDate ? format(parseISO(record.returnDate), 'dd/MM/yyyy') : '-'}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-gray-100 dark:border-gray-700">
          <div className="flex items-center text-sm">
            <FileText className="w-4 h-4 mr-1.5 text-gray-400" />
            <span className="text-gray-700 dark:text-gray-300 font-medium">{record.testType || 'Chưa phân loại'}</span>
          </div>
          <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
            record.status === 'Chưa trả' 
              ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400' 
              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400'
          }`}>
            {record.status}
          </span>
        </div>
      </div>
    </div>
  );

  const renderDesktopTable = (records: DelayedTestRecord[], status: TestStatus) => (
    <div className="hidden md:block overflow-x-auto bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm mb-6">
      <div className={`px-6 py-3 border-b border-gray-200 dark:border-gray-700 ${
        status === 'Chưa trả' ? 'bg-amber-50 dark:bg-amber-900/10' : 'bg-emerald-50 dark:bg-emerald-900/10'
      }`}>
        <h3 className={`font-bold ${status === 'Chưa trả' ? 'text-amber-700 dark:text-amber-500' : 'text-emerald-700 dark:text-emerald-500'}`}>
          {status} ({records.length})
        </h3>
      </div>
      {records.length === 0 ? (
        <div className="p-8 text-center text-gray-500 dark:text-gray-400">
          Không có dữ liệu
        </div>
      ) : (
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
              <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Bệnh nhân</th>
              <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Liên hệ</th>
              <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">BS Điều trị</th>
              <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Loại CLS</th>
              <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Ngày hẹn</th>
              <th className="py-3 px-6 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {records.map((record) => (
              <tr key={record.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                <td className="py-3 px-6">
                  <span className="font-bold text-gray-900 dark:text-white">{record.patientName}</span>
                </td>
                <td className="py-3 px-6">
                  <span className="text-gray-600 dark:text-gray-300">{record.phone || '-'}</span>
                </td>
                <td className="py-3 px-6">
                  <span className="text-gray-600 dark:text-gray-300">{record.doctor || '-'}</span>
                </td>
                <td className="py-3 px-6">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300">
                    {record.testType || '-'}
                  </span>
                </td>
                <td className="py-3 px-6">
                  <span className="text-gray-600 dark:text-gray-300">
                    {record.returnDate ? format(parseISO(record.returnDate), 'dd/MM/yyyy') : '-'}
                  </span>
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
      )}
    </div>
  );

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
              <h1 className="text-xl font-bold text-gray-900 dark:text-white">Báo CLS trả sau</h1>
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
        {/* Search */}
        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Tìm kiếm bệnh nhân, SĐT, bác sĩ..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none shadow-sm transition-all"
            />
          </div>
        </div>

        {/* Data View */}
        {records.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm">
            <FileText className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
            <p className="text-gray-500 dark:text-gray-400">Chưa có dữ liệu CLS trả sau</p>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Pending Section */}
            <div>
              <div className="flex items-center mb-4 md:hidden">
                <div className="w-2 h-2 rounded-full bg-amber-500 mr-2"></div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Chưa trả <span className="text-amber-600 dark:text-amber-500">({pendingRecords.length})</span>
                </h2>
              </div>
              
              {/* Mobile View */}
              <div className="block md:hidden space-y-4">
                {pendingRecords.length > 0 ? (
                  pendingRecords.map(renderMobileCard)
                ) : (
                  <div className="text-center py-8 text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                    Không có bệnh nhân nào
                  </div>
                )}
              </div>

              {/* Desktop View */}
              {renderDesktopTable(pendingRecords, 'Chưa trả')}
            </div>

            {/* Completed Section */}
            <div>
              <div className="flex items-center mb-4 md:hidden">
                <div className="w-2 h-2 rounded-full bg-emerald-500 mr-2"></div>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                  Đã trả <span className="text-emerald-600 dark:text-emerald-500">({completedRecords.length})</span>
                </h2>
              </div>
              
              {/* Mobile View */}
              <div className="block md:hidden space-y-4">
                {completedRecords.length > 0 ? (
                  completedRecords.map(renderMobileCard)
                ) : (
                  <div className="text-center py-8 text-gray-500 dark:text-gray-400 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
                    Không có bệnh nhân nào
                  </div>
                )}
              </div>

              {/* Desktop View */}
              {renderDesktopTable(completedRecords, 'Đã trả')}
            </div>
          </div>
        )}
      </div>

      {/* Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-700">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Thêm CLS trả sau</h3>
              <button 
                onClick={() => {
                  setShowAddModal(false);
                  resetForm();
                }}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-4 overflow-y-auto space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Tên bệnh nhân *
                </label>
                <input
                  type="text"
                  value={formData.patientName}
                  onChange={(e) => setFormData({...formData, patientName: e.target.value})}
                  placeholder="Nhập tên bệnh nhân..."
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({...formData, phone: e.target.value})}
                  placeholder="VD: 0901234567"
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Loại CLS
                </label>
                <input
                  type="text"
                  value={formData.testType}
                  onChange={(e) => setFormData({...formData, testType: e.target.value})}
                  placeholder="VD: CT, MRI, Giải phẫu bệnh..."
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Ngày hẹn trả
                  </label>
                  <input
                    type="date"
                    value={formData.returnDate}
                    onChange={(e) => setFormData({...formData, returnDate: e.target.value})}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Tình trạng
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({...formData, status: e.target.value as TestStatus})}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="Chưa trả">Chưa trả</option>
                    <option value="Đã trả">Đã trả</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Bác sĩ điều trị
                </label>
                <input
                  type="text"
                  value={formData.doctor}
                  onChange={(e) => setFormData({...formData, doctor: e.target.value})}
                  placeholder="Tên bác sĩ..."
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>
            </div>

            <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowAddModal(false);
                  resetForm();
                }}
                className="px-6 py-2 rounded-xl font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="px-6 py-2 rounded-xl font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors flex items-center shadow-sm"
              >
                <Save className="w-4 h-4 mr-2" />
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {showEditModal && editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-700">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Sửa thông tin</h3>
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
            
            <div className="p-4 overflow-y-auto space-y-4">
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
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  value={editingRecord.phone}
                  onChange={(e) => setEditingRecord({...editingRecord, phone: e.target.value})}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Loại CLS
                </label>
                <input
                  type="text"
                  value={editingRecord.testType}
                  onChange={(e) => setEditingRecord({...editingRecord, testType: e.target.value})}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Ngày hẹn trả
                  </label>
                  <input
                    type="date"
                    value={editingRecord.returnDate}
                    onChange={(e) => setEditingRecord({...editingRecord, returnDate: e.target.value})}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                    Tình trạng
                  </label>
                  <select
                    value={editingRecord.status}
                    onChange={(e) => setEditingRecord({...editingRecord, status: e.target.value as TestStatus})}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
                  >
                    <option value="Chưa trả">Chưa trả</option>
                    <option value="Đã trả">Đã trả</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Bác sĩ điều trị
                </label>
                <input
                  type="text"
                  value={editingRecord.doctor}
                  onChange={(e) => setEditingRecord({...editingRecord, doctor: e.target.value})}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none"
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
                Bạn có chắc muốn xoá dữ liệu này? Hành động này không thể hoàn tác.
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
