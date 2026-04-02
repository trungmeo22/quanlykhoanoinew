import React, { useState, useEffect } from 'react';
import { ArrowLeft, Plus, Search, User, Edit2, Trash2, ChevronRight, Filter } from 'lucide-react';
import BloodGlucoseDetail from './BloodGlucoseDetail';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, setDoc, query, orderBy, where } from 'firebase/firestore';
import { format } from 'date-fns';

export interface BGPatient {
  id: string;
  name: string;
  room: string;
  doctor: string;
  createdAt?: string;
}

interface BGRecord {
  patientId: string;
  time: string;
  date: string;
  testResult?: number | '';
  insulinType?: string;
  dose?: number | '';
  note?: string;
}

interface BloodGlucoseManagementProps {
  onBack: () => void;
}

export default function BloodGlucoseManagement({ onBack }: BloodGlucoseManagementProps) {
  const [patients, setPatients] = useState<BGPatient[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingPatient, setEditingPatient] = useState<BGPatient | null>(null);
  const [selectedPatient, setSelectedPatient] = useState<BGPatient | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [timeFilter, setTimeFilter] = useState<string>('all');
  const [recordsToday, setRecordsToday] = useState<BGRecord[]>([]);

  // Form states
  const [name, setName] = useState('');
  const [room, setRoom] = useState('');
  const [doctor, setDoctor] = useState('');

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'bg_patients'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setPatients(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as BGPatient)));
    }, (error) => {
      console.error("Error fetching bg_patients:", error);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!auth.currentUser) return;
    const today = format(new Date(), 'yyyy-MM-dd');
    const q = query(collection(db, 'bg_records'), where('date', '==', today));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setRecordsToday(snapshot.docs.map(doc => doc.data() as BGRecord));
    }, (error) => {
      console.error("Error fetching bg_records:", error);
    });

    return () => unsubscribe();
  }, []);

  const filteredPatients = patients.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.room.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.doctor.toLowerCase().includes(searchTerm.toLowerCase());
      
    if (!matchesSearch) return false;
    
    if (timeFilter === 'all') return true;
    
    const patientRecords = recordsToday.filter(r => r.patientId === p.id);
    
    if (timeFilter === 'other') {
      return patientRecords.some(r => !['06:00', '11:00', '17:00', '21:00'].includes(r.time));
    }
    
    return patientRecords.some(r => r.time === timeFilter);
  });

  const getPatientRecordsForFilter = (patientId: string) => {
    const patientRecords = recordsToday.filter(r => r.patientId === patientId);
    if (timeFilter === 'all') return [];
    if (timeFilter === 'other') {
      return patientRecords.filter(r => !['06:00', '11:00', '17:00', '21:00'].includes(r.time));
    }
    return patientRecords.filter(r => r.time === timeFilter);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingPatient) {
        const updatedPatient = { ...editingPatient, name, room, doctor };
        await setDoc(doc(db, 'bg_patients', editingPatient.id), updatedPatient);
      } else {
        const newPatient: BGPatient = {
          id: Date.now().toString(),
          name,
          room,
          doctor,
          createdAt: new Date().toISOString()
        };
        await addDoc(collection(db, 'bg_patients'), newPatient);
      }
      resetForm();
    } catch (error) {
      console.error("Error saving patient:", error);
    }
  };

  const handleEdit = (patient: BGPatient, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingPatient(patient);
    setName(patient.name);
    setRoom(patient.room);
    setDoctor(patient.doctor);
    setShowAddForm(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'bg_patients', id));
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting patient:", error);
    }
  };

  const resetForm = () => {
    setName('');
    setRoom('');
    setDoctor('');
    setShowAddForm(false);
    setEditingPatient(null);
  };

  if (selectedPatient) {
    return (
      <BloodGlucoseDetail 
        patient={selectedPatient} 
        onBack={() => setSelectedPatient(null)} 
      />
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button 
            onClick={onBack}
            className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors"
          >
            <ArrowLeft className="w-6 h-6 text-gray-600 dark:text-gray-300" />
          </button>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white -ml-[14px] pl-0">Báo đường huyết</h1>
        </div>
        <button
          onClick={() => setShowAddForm(true)}
          className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors shadow-sm"
        >
          <Plus className="w-5 h-5 mr-2" />
          <span className="hidden sm:inline">Add Patient</span>
          <span className="sm:hidden">Add</span>
        </button>
      </div>

      {showAddForm && (
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
            {editingPatient ? 'Sửa thông tin bệnh nhân' : 'Thêm bệnh nhân mới'}
          </h2>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tên bệnh nhân</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="Nhập tên bệnh nhân"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Phòng</label>
                <input
                  type="text"
                  required
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="Nhập phòng"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Bác sĩ điều trị</label>
                <input
                  type="text"
                  required
                  value={doctor}
                  onChange={(e) => setDoctor(e.target.value)}
                  className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  placeholder="Nhập tên bác sĩ"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={resetForm}
                className="px-6 py-2 rounded-xl border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2 rounded-xl bg-blue-600 text-white hover:bg-blue-700 transition-colors font-medium shadow-sm"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="space-y-4">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Tìm kiếm bệnh nhân, phòng, bác sĩ..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-[5px] rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all shadow-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-4 h-4 text-gray-500 dark:text-gray-400 mr-1" />
          <span className="text-sm font-medium text-gray-700 dark:text-gray-300 mr-2">Lọc theo giờ:</span>
          {[
            { id: 'all', label: 'Tất cả' },
            { id: '06:00', label: '6 giờ' },
            { id: '11:00', label: '11 giờ' },
            { id: '17:00', label: '17 giờ' },
            { id: '21:00', label: '21 giờ' },
            { id: 'other', label: 'Khác' }
          ].map(filter => (
            <button
              key={filter.id}
              onClick={() => setTimeFilter(filter.id)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                timeFilter === filter.id
                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-400 border border-blue-200 dark:border-blue-800'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {filteredPatients.length === 0 ? (
        <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
          <User className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
          <p className="text-gray-500 dark:text-gray-400">Không tìm thấy bệnh nhân nào</p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead className="bg-gray-50 dark:bg-gray-900/50">
                <tr>
                  <th className="px-3 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300">Tên bệnh nhân</th>
                  <th className="px-3 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300">Phòng</th>
                  <th className="px-3 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300">Bác sĩ điều trị</th>
                  {timeFilter !== 'all' && (
                    <>
                      <th className="px-3 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300">Giờ</th>
                      <th className="px-3 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300">Đường huyết</th>
                      <th className="px-3 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300">Insulin</th>
                      <th className="px-3 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300">Liều (UI)</th>
                      <th className="px-3 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300">Ghi chú</th>
                    </>
                  )}
                  <th className="px-3 py-2.5 text-sm font-semibold text-gray-600 dark:text-gray-300 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                {filteredPatients.map(patient => {
                  const records = getPatientRecordsForFilter(patient.id);
                  const record = records[0]; // Display the first matching record
                  return (
                  <tr 
                    key={patient.id} 
                    onClick={() => setSelectedPatient(patient)}
                    className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors cursor-pointer group"
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-gray-900 dark:text-white text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {patient.name}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-sm text-gray-700 dark:text-gray-300">{patient.room}</td>
                    <td className="px-3 py-2.5 text-sm text-gray-700 dark:text-gray-300">{patient.doctor}</td>
                    {timeFilter !== 'all' && (
                      <>
                        <td className="px-3 py-2.5 text-sm text-gray-700 dark:text-gray-300">{record?.time || '-'}</td>
                        <td className="px-3 py-2.5 text-sm text-gray-900 dark:text-white font-bold">{record?.testResult || '-'}</td>
                        <td className="px-3 py-2.5 text-sm text-gray-700 dark:text-gray-300">{record?.insulinType || '-'}</td>
                        <td className="px-3 py-2.5 text-sm text-gray-700 dark:text-gray-300">{record?.dose || '-'}</td>
                        <td className="px-3 py-2.5 text-sm text-gray-700 dark:text-gray-300 max-w-[150px] truncate" title={record?.note}>{record?.note || '-'}</td>
                      </>
                    )}
                    <td className="px-3 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button 
                          onClick={(e) => handleEdit(patient, e)}
                          className="p-1.5 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30 rounded-lg transition-colors"
                          title="Sửa"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteConfirm(patient.id);
                          }}
                          className="p-1.5 text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                          title="Xoá"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <ChevronRight className="w-4 h-4 text-gray-400 group-hover:text-blue-500 transition-colors ml-1" />
                      </div>
                    </td>
                  </tr>
                )})}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredPatients.map(patient => {
              const records = getPatientRecordsForFilter(patient.id);
              const record = records[0];
              return (
              <div 
                key={patient.id} 
                onClick={() => setSelectedPatient(patient)}
                className="bg-white dark:bg-gray-800 px-4 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 active:scale-[0.98] transition-transform cursor-pointer py-[5px] -mt-[10px]"
              >
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <div className="font-bold text-gray-900 dark:text-white text-lg mb-1">{patient.name}</div>
                    <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-400">
                      <span className="bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded-md">{patient.room}</span>
                      <span>•</span>
                      <span>{patient.doctor}</span>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-gray-400 py-0 ml-0 my-[15px]" />
                </div>
                
                {timeFilter !== 'all' && record && (
                  <div className="mb-3 pt-3 border-t border-gray-100 dark:border-gray-700 grid grid-cols-2 gap-2 text-sm">
                    <div><span className="text-gray-500 dark:text-gray-400">Giờ:</span> <span className="font-medium text-gray-900 dark:text-white">{record.time}</span></div>
                    <div><span className="text-gray-500 dark:text-gray-400">Đường huyết:</span> <span className="font-bold text-red-600 dark:text-red-400">{record.testResult || '-'}</span></div>
                    <div><span className="text-gray-500 dark:text-gray-400">Insulin:</span> <span className="text-gray-900 dark:text-white">{record.insulinType || '-'}</span></div>
                    <div><span className="text-gray-500 dark:text-gray-400">Liều:</span> <span className="text-gray-900 dark:text-white">{record.dose ? `${record.dose} UI` : '-'}</span></div>
                    {record.note && <div className="col-span-2"><span className="text-gray-500 dark:text-gray-400">Ghi chú:</span> <span className="text-gray-900 dark:text-white">{record.note}</span></div>}
                  </div>
                )}

                <div className="flex justify-end gap-2 border-t border-gray-100 dark:border-gray-700 pt-[5px]">
                  <button 
                    onClick={(e) => handleEdit(patient, e)}
                    className="px-4 py-2 text-sm font-medium text-blue-600 bg-blue-50 dark:text-blue-400 dark:bg-blue-900/30 rounded-xl transition-colors flex items-center"
                  >
                    <Edit2 className="w-4 h-4 mr-2" />
                    Edit
                  </button>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      setDeleteConfirm(patient.id);
                    }}
                    className="px-4 py-2 text-sm font-medium text-red-600 bg-red-50 dark:text-red-400 dark:bg-red-900/30 rounded-xl transition-colors flex items-center"
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
                  </button>
                </div>
              </div>
            )})}
          </div>
        </>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 w-full max-w-sm shadow-xl">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">Xác nhận xoá</h3>
            <p className="text-gray-600 dark:text-gray-400 mb-6">
              Bạn có chắc chắn muốn xoá bệnh nhân này? Mọi dữ liệu đường huyết của bệnh nhân cũng sẽ bị xoá.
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
    </div>
  );
}
