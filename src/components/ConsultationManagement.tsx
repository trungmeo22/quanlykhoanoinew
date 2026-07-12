import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Search, Edit2, Trash2, Calendar, User, Building2, UserCircle, FileText, X, ChevronLeft, AlertCircle } from 'lucide-react';
import { format, subDays, isWithinInterval, parseISO, startOfDay, endOfDay } from 'date-fns';
import { useSettings } from '../context/SettingsContext';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, setDoc, query, orderBy } from 'firebase/firestore';

interface Consultation {
  id: string;
  patientName: string;
  age: number;
  department: string;
  doctor: string;
  diagnosis: string;
  plan: string;
  date: string;
  customData?: Record<string, any>;
  createdAt?: string;
}

export default function ConsultationManagement({ onBack }: { onBack: () => void }) {
  const { departments, functionFields } = useSettings();
  const customFields = functionFields['hoichan'] || [];

  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');

  // Form states
  const [formData, setFormData] = useState<Partial<Consultation>>({
    date: new Date().toISOString().split('T')[0],
    customData: {}
  });

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'consultations'), orderBy('date', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setConsultations(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Consultation)));
    }, (error) => {
      console.error("Error fetching consultations:", error);
    });

    return () => unsubscribe();
  }, []);

  const handleAddClick = () => {
    setEditingId(null);
    setFormData({
      date: new Date().toISOString().split('T')[0],
      patientName: '',
      age: undefined,
      department: '',
      doctor: '',
      diagnosis: '',
      plan: '',
      customData: {}
    });
    setIsFormOpen(true);
  };

  const handleEditClick = (consultation: Consultation) => {
    setEditingId(consultation.id);
    setFormData({
      ...consultation,
      customData: consultation.customData || {}
    });
    setIsFormOpen(true);
  };

  const handleDeleteClick = (id: string) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    if (deleteConfirmId) {
      try {
        await deleteDoc(doc(db, 'consultations', deleteConfirmId));
        setDeleteConfirmId(null);
      } catch (error) {
        console.error("Error deleting consultation:", error);
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        const updatedConsultation = { ...formData } as Consultation;
        await setDoc(doc(db, 'consultations', editingId), updatedConsultation);
      } else {
        const newConsultation = {
          ...formData,
          createdAt: new Date().toISOString()
        } as Consultation;
        await addDoc(collection(db, 'consultations'), newConsultation);
      }
      setIsFormOpen(false);
    } catch (error) {
      console.error("Error saving consultation:", error);
    }
  };

  const handleCustomDataChange = (fieldId: string, value: any) => {
    setFormData(prev => ({
      ...prev,
      customData: {
        ...(prev.customData || {}),
        [fieldId]: value
      }
    }));
  };

  const filteredData = useMemo(() => {
    let result = consultations;

    if (!searchQuery.trim()) {
      // Show only last 7 days when not searching
      const sevenDaysAgo = startOfDay(subDays(new Date(), 7));
      result = result.filter(c => parseISO(c.date) >= sevenDaysAgo);
    } else {
      const query = searchQuery.toLowerCase();
      result = result.filter(c => 
        c.patientName.toLowerCase().includes(query) ||
        c.department.toLowerCase().includes(query) ||
        c.doctor.toLowerCase().includes(query) ||
        (c.diagnosis && c.diagnosis.toLowerCase().includes(query))
      );
    }

    // Group by date
    const grouped = result.reduce((acc, curr) => {
      if (!acc[curr.date]) {
        acc[curr.date] = [];
      }
      acc[curr.date].push(curr);
      return acc;
    }, {} as Record<string, Consultation[]>);

    // Sort dates descending
    return Object.keys(grouped).sort((a, b) => new Date(b).getTime() - new Date(a).getTime()).map(date => ({
      date,
      items: grouped[date]
    }));
  }, [consultations, searchQuery]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button 
            onClick={onBack}
            className="p-2 -ml-2 text-white bg-[#25ac3a] hover:bg-[#25ac3a]/90 rounded-full transition-colors"
            style={{ backgroundColor: '#25ac3a' }}
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-[22px] font-bold text-[#25ac3a]">Danh sách hội chẩn</h1>
        </div>
        <button
          onClick={handleAddClick}
          className="flex items-center justify-center px-6 py-3 bg-[#25ac3a] hover:bg-[#25ac3a]/90 text-white rounded-xl font-medium transition-colors shadow-sm"
        >
          <Plus className="w-5 h-5 mr-2" />
          Thêm mới
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-gray-400" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="block w-full pl-10 pr-3 py-3 border border-gray-200 dark:border-gray-700 rounded-xl leading-5 bg-gray-50 dark:bg-gray-900 placeholder-gray-500 focus:outline-none focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-primary-500 focus:border-transparent sm:text-sm transition-all text-[#9dd9a8]"
            style={{ color: '#9dd9a8' }}
            placeholder="Tìm kiếm theo tên bệnh nhân, khoa, bác sĩ, chẩn đoán..."
          />
        </div>
      </div>

      {/* List */}
      <div className="space-y-8">
        {filteredData.length === 0 ? (
          <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
            <p className="text-gray-500 dark:text-gray-400">Không tìm thấy dữ liệu hội chẩn.</p>
          </div>
        ) : (
          filteredData.map((group) => (
            <div key={group.date} className="space-y-3">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                <Calendar className="w-5 h-5 mr-2 text-primary-500" />
                Ngày {format(parseISO(group.date), 'dd/MM/yyyy')}
              </h3>
              
              {/* Desktop Table */}
              <div className="hidden md:block bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-gray-50 dark:bg-gray-900/50">
                    <tr>
                      <th className="px-4 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Bệnh nhân</th>
                      <th className="px-4 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Chẩn đoán</th>
                      <th className="px-4 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Khoa mời</th>
                      <th className="px-4 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">Bác sĩ HC</th>
                      {customFields.map(field => (
                        <th key={field.id} className="px-4 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300">{field.name}</th>
                      ))}
                      <th className="px-4 py-3 text-sm font-semibold text-gray-600 dark:text-gray-300 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                    {group.items.map(item => (
                      <tr key={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900 dark:text-white">{item.patientName}</div>
                          <div className="text-sm text-gray-500 dark:text-gray-400">{item.age} tuổi</div>
                        </td>
                        <td className="px-4 py-3 text-gray-700 dark:text-gray-300 max-w-xs truncate" title={item.diagnosis}>{item.diagnosis || '-'}</td>
                        <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{item.department}</td>
                        <td className="px-4 py-3 text-gray-700 dark:text-gray-300">{item.doctor}</td>
                        {customFields.map(field => (
                          <td key={field.id} className="px-4 py-3 text-gray-700 dark:text-gray-300 max-w-xs truncate" title={item.customData?.[field.id]}>
                            {item.customData?.[field.id] || '-'}
                          </td>
                        ))}
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button 
                              onClick={() => handleEditClick(item)}
                              className="p-2 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handleDeleteClick(item.id)}
                              className="p-2 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 rounded-lg transition-colors"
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

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {group.items.map(item => (
                  <div key={item.id} className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
                    <div className="flex justify-between items-start mb-3">
                      <div>
                        <div className="font-bold text-gray-900 dark:text-white text-lg">{item.patientName}</div>
                        <div className="text-sm text-gray-500 dark:text-gray-400">{item.age} tuổi</div>
                      </div>
                      <div className="flex gap-2">
                        <button 
                          onClick={() => handleEditClick(item)}
                          className="p-2.5 text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-900/30 rounded-xl transition-colors"
                        >
                          <Edit2 className="w-5 h-5" />
                        </button>
                        <button 
                          onClick={() => handleDeleteClick(item.id)}
                          className="p-2.5 text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-900/30 rounded-xl transition-colors"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-2 text-sm">
                      {item.diagnosis && (
                        <div className="flex items-start text-gray-700 dark:text-gray-300">
                          <FileText className="w-4 h-4 mr-2 mt-0.5 text-gray-400 flex-shrink-0" />
                          <span className="line-clamp-2">{item.diagnosis}</span>
                        </div>
                      )}
                      <div className="flex items-center text-gray-700 dark:text-gray-300">
                        <Building2 className="w-4 h-4 mr-2 text-gray-400" />
                        {item.department}
                      </div>
                      <div className="flex items-center text-gray-700 dark:text-gray-300">
                        <UserCircle className="w-4 h-4 mr-2 text-gray-400" />
                        {item.doctor}
                      </div>
                      {customFields.map(field => item.customData?.[field.id] && (
                        <div key={field.id} className="flex items-start text-gray-700 dark:text-gray-300">
                          <span className="font-medium mr-1">{field.name}:</span>
                          <span className="line-clamp-2">{item.customData[field.id]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Form Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-5 border-b border-gray-100 dark:border-gray-700">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                {editingId ? 'Sửa hội chẩn' : 'Thêm hội chẩn mới'}
              </h2>
              <button 
                onClick={() => setIsFormOpen(false)}
                className="p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-5 overflow-y-auto flex-1">
              <form id="consultation-form" onSubmit={handleSave} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tên bệnh nhân *</label>
                  <input
                    type="text"
                    required
                    value={formData.patientName || ''}
                    onChange={e => setFormData({...formData, patientName: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tuổi *</label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={formData.age || ''}
                      onChange={e => setFormData({...formData, age: parseInt(e.target.value)})}
                      className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ngày hội chẩn *</label>
                    <input
                      type="date"
                      required
                      value={formData.date || ''}
                      onChange={e => setFormData({...formData, date: e.target.value})}
                      className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Khoa mời hội chẩn *</label>
                  <select
                    required
                    value={formData.department || ''}
                    onChange={e => setFormData({...formData, department: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
                  >
                    <option value="">Chọn khoa...</option>
                    {departments.map(d => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Bác sĩ hội chẩn *</label>
                  <input
                    type="text"
                    required
                    value={formData.doctor || ''}
                    onChange={e => setFormData({...formData, doctor: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Chẩn đoán sau hội chẩn</label>
                  <textarea
                    rows={2}
                    value={formData.diagnosis || ''}
                    onChange={e => setFormData({...formData, diagnosis: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white resize-none"
                    placeholder="Nhập chẩn đoán..."
                  ></textarea>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Hướng xử lý</label>
                  <textarea
                    rows={3}
                    value={formData.plan || ''}
                    onChange={e => setFormData({...formData, plan: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white resize-none"
                  ></textarea>
                </div>

                {customFields.length > 0 && (
                  <div className="pt-4 border-t border-gray-100 dark:border-gray-700 space-y-4">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">Thông tin bổ sung</h3>
                    {customFields.map(field => (
                      <div key={field.id}>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                          {field.name} {field.required && '*'}
                        </label>
                        {field.type === 'textarea' ? (
                          <textarea
                            required={field.required}
                            value={formData.customData?.[field.id] || ''}
                            onChange={e => handleCustomDataChange(field.id, e.target.value)}
                            rows={3}
                            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white resize-none"
                          />
                        ) : (
                          <input
                            type={field.type}
                            required={field.required}
                            value={formData.customData?.[field.id] || ''}
                            onChange={e => handleCustomDataChange(field.id, field.type === 'number' ? Number(e.target.value) : e.target.value)}
                            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </form>
            </div>
            
            <div className="p-5 border-t border-gray-100 dark:border-gray-700 flex gap-3 bg-gray-50 dark:bg-gray-800/50">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="flex-1 px-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-xl font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="consultation-form"
                className="flex-1 px-4 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-medium transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 text-center">
              <div className="w-16 h-16 bg-[#d7ffe0] dark:bg-green-900/30 text-[#25ac3a] rounded-full flex items-center justify-center mx-auto mb-4">
                <div className="flex items-center justify-center">
                  <div style={{ color: '#25ac3a' }} className="flex items-center justify-center">
                    <AlertCircle className="w-8 h-8" />
                  </div>
                  <div className="absolute opacity-0 pointer-events-none">
                    <span style={{ backgroundColor: '#f9ddec', color: '#cd1515' }}>Xoá</span>
                    <span>-</span>
                    <span style={{ color: '#25ac3a' }}>Xác nhận</span>
                  </div>
                </div>
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Xác nhận xoá</h3>
              <p className="text-gray-500 dark:text-gray-400">Bạn có chắc muốn xoá hội chẩn này không? Hành động này không thể hoàn tác.</p>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-gray-800/50 flex gap-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 px-4 py-3 text-[#25ac3a] bg-[#cceed0] hover:bg-[#cceed0]/80 rounded-xl font-medium transition-colors"
                style={{ color: '#25ac3a', backgroundColor: '#cceed0' }}
              >
                Hủy
              </button>
              <button
                onClick={confirmDelete}
                className="flex-1 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-medium transition-colors"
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
