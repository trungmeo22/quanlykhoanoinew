import React, { useState, useMemo } from 'react';
import { Plus, Search, Edit2, Trash2, ChevronLeft, AlertCircle, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { format, parseISO, addHours, subDays, startOfDay } from 'date-fns';
import { useHolter } from '../context/HolterContext';
import { HolterRecord, HolterStatus } from '../types';
import { checkCollision } from '../utils/holterUtils';
import { db } from '../firebase';
import { collection, addDoc, doc, setDoc, deleteDoc } from 'firebase/firestore';

const STATUS_COLORS = {
  'Chưa lắp': 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
  'Đang lắp': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  'Đã tháo': 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  'Khác': 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
};

const STATUS_ICONS = {
  'Chưa lắp': Clock,
  'Đang lắp': ActivityIcon,
  'Đã tháo': CheckCircle2,
  'Khác': AlertCircle,
};

function ActivityIcon(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  );
}

export default function HolterHAManagement({ onBack }: { onBack: () => void }) {
  const { haRecords: records, setHaRecords: setRecords } = useHolter();
  const [searchQuery, setSearchQuery] = useState('');
  const [daThaoDaysLimit, setDaThaoDaysLimit] = useState(5);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [collisionRecords, setCollisionRecords] = useState<HolterRecord[]>([]);

  const [formData, setFormData] = useState<Partial<HolterRecord>>({
    status: 'Chưa lắp',
    scheduledDate: format(new Date(), "yyyy-MM-dd'T'HH:mm")
  });

  const handleAddClick = () => {
    setEditingId(null);
    setFormData({
      patientName: '',
      roomOrDept: '',
      status: 'Chưa lắp',
      scheduledDate: format(new Date(), "yyyy-MM-dd'T'HH:mm")
    });
    setIsFormOpen(true);
  };

  const handleEditClick = (record: HolterRecord) => {
    setEditingId(record.id);
    setFormData({
      ...record,
      scheduledDate: format(parseISO(record.scheduledDate), "yyyy-MM-dd'T'HH:mm")
    });
    setIsFormOpen(true);
  };

  const handleDeleteClick = (id: string) => {
    setDeleteConfirmId(id);
  };

  const confirmDelete = async () => {
    if (deleteConfirmId) {
      try {
        await deleteDoc(doc(db, 'holter_records', deleteConfirmId));
        setDeleteConfirmId(null);
      } catch (error) {
        console.error("Error deleting holter record:", error);
      }
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formData.status === 'Chưa lắp' || formData.status === 'Đang lắp') {
      const collisions = checkCollision(formData, records, 1, editingId);
      if (collisions.length > 0) {
        setCollisionRecords(collisions);
        return;
      }
    }
    
    const isoDate = new Date(formData.scheduledDate as string).toISOString();
    
    try {
      if (editingId) {
        await setDoc(doc(db, 'holter_records', editingId), { ...formData, scheduledDate: isoDate, type: 'HA' }, { merge: true });
      } else {
        await addDoc(collection(db, 'holter_records'), {
          ...formData,
          scheduledDate: isoDate,
          type: 'HA'
        });
      }
      setIsFormOpen(false);
    } catch (error: any) {
      console.error("Error saving holter record:", error);
      alert("Lỗi lưu dữ liệu lên Firebase: " + error.message);
    }
  };

  const filteredData = useMemo(() => {
    const query = searchQuery.toLowerCase();
    
    return records.filter(r => {
      if (!query.trim()) {
        return true;
      }
      
      return r.patientName.toLowerCase().includes(query) ||
             r.roomOrDept.toLowerCase().includes(query) ||
             r.status.toLowerCase().includes(query);
    });
  }, [records, searchQuery]);

  const groupedData = useMemo(() => {
    const now = new Date();
    const cutoffDate = subDays(startOfDay(now), daThaoDaysLimit);

    const daThaoAll = filteredData.filter(r => r.status === 'Đã tháo');
    const daThaoFiltered = daThaoAll.filter(r => new Date(r.scheduledDate) >= cutoffDate);
    const hasMoreDaThao = daThaoAll.length > daThaoFiltered.length;

    const sortDesc = (a: HolterRecord, b: HolterRecord) => 
      new Date(b.scheduledDate).getTime() - new Date(a.scheduledDate).getTime();
    
    const sortAsc = (a: HolterRecord, b: HolterRecord) => 
      new Date(a.scheduledDate).getTime() - new Date(b.scheduledDate).getTime();

    return {
      'Chưa lắp': filteredData.filter(r => r.status === 'Chưa lắp').sort(sortAsc),
      'Đang lắp': filteredData.filter(r => r.status === 'Đang lắp').sort(sortAsc),
      'Đã tháo': daThaoFiltered.sort(sortDesc),
      'Khác': filteredData.filter(r => r.status === 'Khác').sort(sortDesc),
      hasMoreDaThao,
    };
  }, [filteredData, daThaoDaysLimit]);

  const renderGroup = (status: HolterStatus, items: HolterRecord[]) => {
    if (items.length === 0 && searchQuery) return null;

    const Icon = STATUS_ICONS[status];
    
    const styles = {
      'Chưa lắp': {
        header: 'bg-gray-100/80 text-gray-800 dark:bg-gray-800/80 dark:text-gray-200',
        border: 'border-gray-200 dark:border-gray-700',
        icon: 'text-gray-500 dark:text-gray-400'
      },
      'Đang lắp': {
        header: 'bg-blue-50/80 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300',
        border: 'border-blue-200 dark:border-blue-800/50',
        icon: 'text-blue-500 dark:text-blue-400'
      },
      'Đã tháo': {
        header: 'bg-green-50/80 text-green-800 dark:bg-green-900/20 dark:text-green-300',
        border: 'border-green-200 dark:border-green-800/50',
        icon: 'text-green-500 dark:text-green-400'
      },
      'Khác': {
        header: 'bg-orange-50/80 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300',
        border: 'border-orange-200 dark:border-orange-800/50',
        icon: 'text-orange-500 dark:text-orange-400'
      }
    }[status];

    return (
      <div key={status} className={`rounded-2xl border ${styles.border} overflow-hidden bg-white dark:bg-gray-800 shadow-sm`}>
        <div className={`px-5 py-3.5 ${styles.header} border-b ${styles.border} flex items-center justify-between`}>
          <h3 className="text-base font-bold flex items-center">
            <Icon className={`w-5 h-5 mr-2.5 ${styles.icon}`} />
            {status}
          </h3>
          <span className="px-2.5 py-0.5 rounded-full bg-white/60 dark:bg-gray-900/50 text-sm font-medium">
            {items.length}
          </span>
        </div>
        
        {items.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-gray-500 dark:text-gray-400 text-sm">Không có dữ liệu</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-700/50">
            {items.map((item, index) => (
              <div 
                key={item.id} 
                className={`flex items-center justify-between p-4 transition-colors ${
                  index % 2 === 0 ? 'bg-white dark:bg-gray-800' : 'bg-gray-50/50 dark:bg-gray-800/50'
                } hover:bg-gray-100 dark:hover:bg-gray-700`}
              >
                <div className="flex-1 min-w-0 pr-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
                    <span className="font-medium text-gray-900 dark:text-white text-base truncate">{item.patientName}</span>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="hidden sm:inline text-gray-300 dark:text-gray-600">•</span>
                      <span className="text-gray-600 dark:text-gray-400 truncate">{item.roomOrDept}</span>
                      <span className="hidden sm:inline text-gray-300 dark:text-gray-600">•</span>
                      <span className="text-gray-500 dark:text-gray-400 flex items-center whitespace-nowrap">
                        <Clock className="w-3.5 h-3.5 mr-1.5" />
                        {format(parseISO(item.scheduledDate), 'HH:mm dd/MM')}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
                  <button 
                    onClick={() => handleEditClick(item)}
                    className="p-2 text-blue-600 hover:bg-blue-100 dark:text-blue-400 dark:hover:bg-blue-900/50 rounded-lg transition-colors"
                    title="Sửa"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => handleDeleteClick(item.id)}
                    className="p-2 text-red-600 hover:bg-red-100 dark:text-red-400 dark:hover:bg-red-900/50 rounded-lg transition-colors"
                    title="Xoá"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button 
            onClick={onBack}
            className="p-2 -ml-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Quản lý Holter HA</h1>
        </div>
        <button
          onClick={handleAddClick}
          className="flex items-center justify-center px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-medium transition-colors shadow-sm"
        >
          <Plus className="w-5 h-5 mr-2" />
          Add
        </button>
      </div>

      {/* Search */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-gray-400" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="block w-full pl-11 pr-4 py-3.5 border border-gray-200 dark:border-gray-700 rounded-xl leading-5 bg-gray-50 dark:bg-gray-900 placeholder-gray-500 focus:outline-none focus:bg-white dark:focus:bg-gray-800 focus:ring-2 focus:ring-primary-500 focus:border-transparent sm:text-sm transition-all dark:text-white"
            placeholder="Tìm kiếm theo tên, khoa/phòng, tình trạng..."
          />
        </div>
      </div>

      {/* Lists */}
      <div className="space-y-8">
        {renderGroup('Chưa lắp', groupedData['Chưa lắp'])}
        {renderGroup('Đang lắp', groupedData['Đang lắp'])}
        <div>
          {renderGroup('Đã tháo', groupedData['Đã tháo'])}
          {groupedData.hasMoreDaThao && (
            <div className="mt-4 text-center">
              <button 
                onClick={() => setDaThaoDaysLimit(prev => prev + 5)}
                className="px-4 py-2 text-sm font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors"
              >
                Xem thêm 5 ngày cũ hơn
              </button>
            </div>
          )}
        </div>
        {renderGroup('Khác', groupedData['Khác'])}
      </div>

      {/* Form Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-gray-700">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                {editingId ? 'Sửa dữ liệu Holter' : 'Thêm dữ liệu Holter'}
              </h2>
              <button 
                onClick={() => setIsFormOpen(false)}
                className="p-2 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1">
              <form id="holter-form" onSubmit={handleSave} className="space-y-5">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Tên bệnh nhân *</label>
                  <input
                    type="text"
                    required
                    value={formData.patientName || ''}
                    onChange={e => setFormData({...formData, patientName: e.target.value})}
                    className="w-full px-4 py-3.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white text-base"
                    placeholder="Nhập tên bệnh nhân"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Khoa / Phòng *</label>
                  <input
                    type="text"
                    required
                    value={formData.roomOrDept || ''}
                    onChange={e => setFormData({...formData, roomOrDept: e.target.value})}
                    className="w-full px-4 py-3.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white text-base"
                    placeholder="VD: Phòng 301, Khoa Nội"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Tình trạng *</label>
                  <select
                    required
                    value={formData.status || 'Chưa lắp'}
                    onChange={e => setFormData({...formData, status: e.target.value as HolterStatus})}
                    className="w-full px-4 py-3.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white text-base"
                  >
                    <option value="Chưa lắp">Chưa lắp</option>
                    <option value="Đang lắp">Đang lắp</option>
                    <option value="Đã tháo">Đã tháo</option>
                    <option value="Khác">Khác</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Ngày lắp dự kiến *</label>
                  <input
                    type="datetime-local"
                    required
                    value={formData.scheduledDate || ''}
                    onChange={e => setFormData({...formData, scheduledDate: e.target.value})}
                    className="w-full px-4 py-3.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white text-base"
                  />
                </div>
              </form>
            </div>
            
            <div className="p-6 border-t border-gray-100 dark:border-gray-700 flex gap-4 bg-gray-50 dark:bg-gray-800/50">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="flex-1 px-6 py-3.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-xl font-bold hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors text-base"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="holter-form"
                className="flex-1 px-6 py-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold transition-colors text-base shadow-sm"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collision Modal */}
      {collisionRecords.length > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6">
              <div className="w-16 h-16 bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2 text-center">Cảnh báo trùng lịch</h3>
              <p className="text-gray-500 dark:text-gray-400 mb-4 text-center">
                Thời gian này đã có bệnh nhân đăng ký Holter. Vui lòng chọn thời gian khác.
              </p>
              <div className="space-y-2">
                {collisionRecords.map(r => (
                  <div key={r.id} className="p-3 bg-gray-50 dark:bg-gray-900 rounded-lg text-sm">
                    <p className="font-medium text-gray-900 dark:text-white">{r.patientName}</p>
                    <p className="text-gray-500 dark:text-gray-400">
                      {format(parseISO(r.scheduledDate), 'HH:mm dd/MM/yyyy')} - {format(addHours(parseISO(r.scheduledDate), 24), 'HH:mm dd/MM/yyyy')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
            <div className="p-5 bg-gray-50 dark:bg-gray-800/50 flex gap-3">
              <button
                onClick={() => setCollisionRecords([])}
                className="flex-1 px-4 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold transition-colors shadow-sm"
              >
                Đã hiểu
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
              <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Xác nhận xoá</h3>
              <p className="text-gray-500 dark:text-gray-400">Bạn có chắc muốn xoá dữ liệu Holter này không?</p>
            </div>
            <div className="p-5 bg-gray-50 dark:bg-gray-800/50 flex gap-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 px-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-xl font-bold hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Hủy
              </button>
              <button
                onClick={confirmDelete}
                className="flex-1 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-sm"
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
