import React, { useState, useEffect } from 'react';
import { 
  Plus, ArrowLeft, Save, Trash2, Edit2, 
  Search, User, Home, Stethoscope, FileText, 
  AlertCircle, X, Calendar
} from 'lucide-react';
import { db } from '../firebase';
import { 
  collection, onSnapshot, query, 
  orderBy, doc, deleteDoc, setDoc
} from 'firebase/firestore';
import { CriticalPatient } from '../types';

interface CriticalPatientsManagementProps {
  onBack: () => void;
}

export default function CriticalPatientsManagement({ onBack }: CriticalPatientsManagementProps) {
  const [records, setRecords] = useState<CriticalPatient[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<CriticalPatient | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Form states
  const [patientName, setPatientName] = useState('');
  const [age, setAge] = useState('');
  const [room, setRoom] = useState('');
  const [doctor, setDoctor] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    const q = query(collection(db, 'critical_patients'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setRecords(snapshot.docs.map(d => ({ ...d.data(), id: d.id } as CriticalPatient)));
    });
    return () => unsubscribe();
  }, []);

  const resetForm = () => {
    setPatientName('');
    setAge('');
    setRoom('');
    setDoctor('');
    setDiagnosis('');
    setNote('');
    setEditingRecord(null);
  };

  const handleEdit = (record: CriticalPatient) => {
    setEditingRecord(record);
    setPatientName(record.patientName);
    setAge(record.age);
    setRoom(record.room);
    setDoctor(record.doctor);
    setDiagnosis(record.diagnosis);
    setNote(record.note);
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);

    try {
      const recordData = {
        patientName,
        age,
        room,
        doctor,
        diagnosis,
        note,
        createdAt: editingRecord ? editingRecord.createdAt : new Date().toISOString()
      };

      if (editingRecord) {
        await setDoc(doc(db, 'critical_patients', editingRecord.id), recordData);
      } else {
        const newDocRef = doc(collection(db, 'critical_patients'));
        await setDoc(newDocRef, recordData);
      }

      setShowForm(false);
      resetForm();
    } catch (error) {
      console.error("Error saving critical patient:", error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'critical_patients', id));
      setDeleteConfirmId(null);
    } catch (error) {
      console.error("Error deleting critical patient:", error);
    }
  };

  const filteredRecords = records.filter(r => 
    r.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.room.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.diagnosis.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pb-20">
      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">Xác nhận xoá</h3>
            <p className="text-gray-500 dark:text-gray-400 mb-6">
              Bạn có chắc chắn muốn xoá bệnh nhân này khỏi danh sách bệnh nặng?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl font-bold hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                Huỷ
              </button>
              <button
                onClick={() => handleDelete(deleteConfirmId)}
                className="flex-1 py-2.5 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-colors shadow-lg shadow-red-600/20"
              >
                Xoá
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="sticky top-0 z-30 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center">
            <button onClick={onBack} className="p-2 -ml-2 text-gray-500 hover:text-primary-600 transition-colors">
              <ArrowLeft className="w-6 h-6" />
            </button>
            <h1 className="ml-2 text-lg font-bold text-gray-900 dark:text-white">Danh sách bệnh nặng</h1>
          </div>
          {!showForm && (
            <button 
              onClick={() => {
                resetForm();
                setShowForm(true);
              }}
              className="flex items-center px-3 py-1.5 bg-red-600 text-white rounded-lg shadow-sm hover:bg-red-700 transition-colors text-sm font-bold"
            >
              <Plus className="w-4 h-4 mr-1" />
              Thêm mới
            </button>
          )}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-6">
        {showForm ? (
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-gray-700 animate-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                {editingRecord ? 'Sửa thông tin bệnh nhân' : 'Thêm bệnh nhân nặng'}
              </h2>
              <button onClick={() => { setShowForm(false); resetForm(); }} className="text-gray-400 hover:text-gray-600">
                <X className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tên bệnh nhân</label>
                  <input
                    type="text"
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    className="w-full px-4 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                    placeholder="Nguyễn Văn A"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tuổi</label>
                    <input
                      type="text"
                      required
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full px-4 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                      placeholder="72"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Phòng</label>
                    <input
                      type="text"
                      required
                      value={room}
                      onChange={(e) => setRoom(e.target.value)}
                      className="w-full px-4 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                      placeholder="P302"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Bác sĩ điều trị</label>
                <input
                  type="text"
                  required
                  value={doctor}
                  onChange={(e) => setDoctor(e.target.value)}
                  className="w-full px-4 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                  placeholder="BS Trung"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Chẩn đoán</label>
                <input
                  type="text"
                  required
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  className="w-full px-4 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none"
                  placeholder="Suy tim cấp"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ghi chú</label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full px-4 py-2 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-red-500 outline-none h-24 resize-none"
                  placeholder="SpO2 dao động, cần theo dõi sát..."
                />
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="w-full py-3.5 bg-red-600 text-white rounded-xl font-bold shadow-lg hover:bg-red-700 transition-all active:scale-95 disabled:opacity-50 flex items-center justify-center"
              >
                <Save className="w-5 h-5 mr-2" />
                {isSaving ? 'Đang lưu...' : 'Lưu thông tin'}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Tìm tên BN, phòng, chẩn đoán..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-12 pr-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-2xl shadow-sm focus:ring-2 focus:ring-red-500 outline-none transition-all"
              />
            </div>

            {/* List */}
            <div className="space-y-4">
              {filteredRecords.length === 0 ? (
                <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
                  <AlertCircle className="w-12 h-12 text-gray-200 dark:text-gray-700 mx-auto mb-3" />
                  <p className="text-gray-500 dark:text-gray-400">Chưa có bệnh nhân nặng cần theo dõi</p>
                </div>
              ) : (
                filteredRecords.map((record) => (
                  <div key={record.id} className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm border-l-4 border-l-red-600 border-gray-100 dark:border-gray-700 hover:shadow-md transition-all">
                    <div className="flex justify-between items-start mb-3">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center flex-wrap gap-2">
                          {record.patientName}
                          <span className="text-sm font-normal text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full">
                            {record.age} tuổi
                          </span>
                          <span className="text-sm font-bold text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-2 py-0.5 rounded-full">
                            {record.room}
                          </span>
                        </h3>
                      </div>
                      <div className="flex items-center gap-1 ml-2">
                        <button 
                          onClick={() => handleEdit(record)}
                          className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20 rounded-lg transition-colors"
                          title="Sửa"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={() => setDeleteConfirmId(record.id)}
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors"
                          title="Xoá"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 text-sm">
                      <div className="flex items-start gap-2">
                        <Stethoscope className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
                        <p className="text-gray-600 dark:text-gray-300">
                          <span className="font-medium">BS điều trị:</span> {record.doctor}
                        </p>
                      </div>
                      <div className="flex items-start gap-2">
                        <FileText className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />
                        <p className="text-gray-600 dark:text-gray-300">
                          <span className="font-medium">Chẩn đoán:</span> {record.diagnosis}
                        </p>
                      </div>
                      {record.note && (
                        <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-700">
                          <p className="text-gray-500 dark:text-gray-400 italic">
                            <span className="font-bold not-italic text-gray-700 dark:text-gray-300">Ghi chú:</span> {record.note}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
