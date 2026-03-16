import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { 
  Plus, ArrowLeft, Save, Trash2, Edit2, 
  Search, Calendar, User, Hash, Activity, 
  HeartPulse, Thermometer, Droplet, AlertCircle,
  ChevronRight, ChevronDown, UserPlus, X, Clock
} from 'lucide-react';
import { db } from '../firebase';
import { 
  collection, addDoc, onSnapshot, query, 
  orderBy, doc, deleteDoc, setDoc, where, writeBatch
} from 'firebase/firestore';
import { format, parseISO, startOfDay } from 'date-fns';
import { DailyVitalSign } from '../types';
import { useNavigation } from '../context/NavigationContext';

interface DailyVitalSignsManagementProps {
  onBack: () => void;
}

interface VitalSignForm {
  id?: string;
  patientName: string;
  room: string;
  pulse: string;
  bloodPressure: string;
  temperature: string;
  spo2: string;
  note: string;
}

export default function DailyVitalSignsManagement({ onBack }: DailyVitalSignsManagementProps) {
  const { registerSaveDraft, unregisterSaveDraft } = useNavigation();
  const [records, setRecords] = useState<DailyVitalSign[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editingSession, setEditingSession] = useState<{ date: string, time: string } | null>(null);
  const [sessionTime, setSessionTime] = useState(format(new Date(), 'HH:mm'));
  const [sessionDate, setSessionDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [formDataList, setFormDataList] = useState<VitalSignForm[]>([
    { patientName: '', room: '', pulse: '', bloodPressure: '', temperature: '', spo2: '', note: '' }
  ]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Load draft on mount
  useEffect(() => {
    const draft = localStorage.getItem('draft_dhst_ngay');
    if (draft) {
      try {
        const { formDataList: draftList, sessionTime: draftTime, sessionDate: draftDate } = JSON.parse(draft);
        setFormDataList(draftList);
        setSessionTime(draftTime);
        setSessionDate(draftDate);
        setShowForm(true);
      } catch (e) {
        console.error("Failed to parse draft", e);
      }
    }
  }, []);

  const saveDraft = useCallback(async () => {
    const draftData = {
      formDataList,
      sessionTime,
      sessionDate
    };
    localStorage.setItem('draft_dhst_ngay', JSON.stringify(draftData));
  }, [formDataList, sessionTime, sessionDate]);

  const isDirty = useCallback(() => {
    if (!showForm) return false;
    return formDataList.some(f => f.patientName || f.room || f.pulse || f.bloodPressure || f.temperature || f.spo2 || f.note);
  }, [formDataList, showForm]);

  useEffect(() => {
    registerSaveDraft('dhst-ngay', saveDraft, isDirty);
    return () => unregisterSaveDraft('dhst-ngay');
  }, [registerSaveDraft, unregisterSaveDraft, saveDraft, isDirty]);

  useEffect(() => {
    const q = query(collection(db, 'daily_vital_signs'), orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setRecords(snapshot.docs.map(d => ({ ...d.data(), id: d.id } as DailyVitalSign)));
    });
    return () => unsubscribe();
  }, []);

  const groupedRecords = useMemo(() => {
    const filtered = records.filter(r => 
      r.patientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.room.toLowerCase().includes(searchTerm.toLowerCase())
    );

    // Group by date, then by time
    const groups: { [date: string]: { [time: string]: DailyVitalSign[] } } = {};
    filtered.forEach(r => {
      if (!groups[r.date]) groups[r.date] = {};
      if (!groups[r.date][r.time]) groups[r.date][r.time] = [];
      groups[r.date][r.time].push(r);
    });

    // Sort dates desc, then times desc
    const sortedDates = Object.keys(groups).sort((a, b) => b.localeCompare(a));
    
    return sortedDates.map(date => ({
      date,
      sessions: Object.keys(groups[date]).sort((a, b) => b.localeCompare(a)).map(time => ({
        time,
        records: groups[date][time].sort((a, b) => a.room.localeCompare(b.room))
      }))
    }));
  }, [records, searchTerm]);

  const handleAddPatient = () => {
    setFormDataList([...formDataList, { patientName: '', room: '', pulse: '', bloodPressure: '', temperature: '', spo2: '', note: '' }]);
  };

  const handleRemovePatient = (index: number) => {
    if (formDataList.length > 1) {
      setFormDataList(formDataList.filter((_, i) => i !== index));
    }
  };

  const handleInputChange = (index: number, field: keyof VitalSignForm, value: string) => {
    const newList = [...formDataList];
    newList[index][field] = value;
    setFormDataList(newList);
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);

    try {
      const batch = writeBatch(db);
      const now = new Date();
      // Use sessionDate and sessionTime to construct timestamp for sorting
      const [hours, minutes] = sessionTime.split(':');
      const timestampDate = parseISO(sessionDate);
      timestampDate.setHours(parseInt(hours), parseInt(minutes));
      const timestampStr = timestampDate.toISOString();

      for (const data of formDataList) {
        if (!data.patientName || !data.room) continue;

        const recordData = {
          patientName: data.patientName,
          room: data.room,
          pulse: data.pulse,
          bloodPressure: data.bloodPressure,
          temperature: data.temperature,
          spo2: data.spo2,
          note: data.note,
          time: sessionTime,
          date: sessionDate,
          timestamp: timestampStr
        };

        if (data.id) {
          batch.set(doc(db, 'daily_vital_signs', data.id), recordData, { merge: true });
        } else {
          const newDocRef = doc(collection(db, 'daily_vital_signs'));
          batch.set(newDocRef, recordData);
        }
      }

      await batch.commit();
      localStorage.removeItem('draft_dhst_ngay');

      setShowForm(false);
      setEditingSession(null);
      setFormDataList([{ patientName: '', room: '', pulse: '', bloodPressure: '', temperature: '', spo2: '', note: '' }]);
      setSessionTime(format(new Date(), 'HH:mm'));
      setSessionDate(format(new Date(), 'yyyy-MM-dd'));
    } catch (error) {
      console.error("Error saving vital signs:", error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSession = (date: string, time: string, sessionRecords: DailyVitalSign[]) => {
    setEditingSession({ date, time });
    setSessionDate(date);
    setSessionTime(time);
    setFormDataList(sessionRecords.map(r => ({
      id: r.id,
      patientName: r.patientName,
      room: r.room,
      pulse: r.pulse,
      bloodPressure: r.bloodPressure,
      temperature: r.temperature,
      spo2: r.spo2,
      note: r.note
    })));
    setShowForm(true);
  };

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deletingSessionIds, setDeletingSessionIds] = useState<string[] | null>(null);

  const handleDeleteRecord = async (id: string) => {
    setDeletingId(id);
  };

  const handleDeleteSession = (records: DailyVitalSign[]) => {
    setDeletingSessionIds(records.map(r => r.id));
  };

  const confirmDelete = async () => {
    if (deletingId) {
      try {
        await deleteDoc(doc(db, 'daily_vital_signs', deletingId));
        setDeletingId(null);
      } catch (error) {
        console.error("Error deleting record:", error);
      }
    } else if (deletingSessionIds) {
      try {
        const batch = writeBatch(db);
        deletingSessionIds.forEach(id => {
          batch.delete(doc(db, 'daily_vital_signs', id));
        });
        await batch.commit();
        setDeletingSessionIds(null);
      } catch (error) {
        console.error("Error deleting session:", error);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pb-20">
      {/* Delete Confirmation Modal */}
      {(deletingId || deletingSessionIds) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">Xác nhận xoá</h3>
            <p className="text-gray-500 dark:text-gray-400 mb-6">
              {deletingSessionIds 
                ? `Bạn có chắc chắn muốn xoá toàn bộ lượt đo này (${deletingSessionIds.length} bệnh nhân)?` 
                : 'Bạn có chắc chắn muốn xoá lượt đo này?'} 
              Hành động này không thể hoàn tác.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => { setDeletingId(null); setDeletingSessionIds(null); }}
                className="flex-1 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl font-bold hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
              >
                Huỷ
              </button>
              <button
                onClick={confirmDelete}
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
            <h1 className="ml-2 text-lg font-bold text-gray-900 dark:text-white">Báo DHST hàng ngày</h1>
          </div>
          {!showForm && (
            <button 
              onClick={() => {
                setShowForm(true);
                setSessionTime(format(new Date(), 'HH:mm'));
                setSessionDate(format(new Date(), 'yyyy-MM-dd'));
                setFormDataList([{ patientName: '', room: '', pulse: '', bloodPressure: '', temperature: '', spo2: '', note: '' }]);
              }}
              className="p-2 bg-primary-600 text-white rounded-full shadow-lg hover:bg-primary-700 transition-colors"
            >
              <Plus className="w-6 h-6" />
            </button>
          )}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-2 py-4">
        {showForm ? (
          <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-300">
            <div className="flex items-center justify-between px-2">
              <h2 className="text-base font-bold text-gray-700 dark:text-gray-300">
                {editingSession ? 'Sửa lượt đo' : 'Thêm lượt đo mới'}
              </h2>
              <button onClick={() => { setShowForm(false); setEditingSession(null); }} className="text-gray-400">
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Session Info */}
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700 grid grid-cols-2 gap-4">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Ngày đo</label>
                <input
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Giờ đo</label>
                <input
                  type="time"
                  value={sessionTime}
                  onChange={(e) => setSessionTime(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                />
              </div>
            </div>

            {formDataList.map((form, index) => (
              <div key={index} className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700 relative">
                {formDataList.length > 1 && (
                  <button 
                    onClick={() => handleRemovePatient(index)}
                    className="absolute top-2 right-2 p-1 text-gray-400 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Tên bệnh nhân</label>
                    <input
                      type="text"
                      value={form.patientName}
                      onChange={(e) => handleInputChange(index, 'patientName', e.target.value)}
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                      placeholder="Nguyễn Văn A"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Phòng</label>
                    <input
                      type="text"
                      value={form.room}
                      onChange={(e) => handleInputChange(index, 'room', e.target.value)}
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                      placeholder="P302"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Mạch (l/p)</label>
                    <input
                      type="text"
                      value={form.pulse}
                      onChange={(e) => handleInputChange(index, 'pulse', e.target.value)}
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                      placeholder="80"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Huyết áp (mmHg)</label>
                    <input
                      type="text"
                      value={form.bloodPressure}
                      onChange={(e) => handleInputChange(index, 'bloodPressure', e.target.value)}
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                      placeholder="120/80"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Nhiệt độ (°C)</label>
                    <input
                      type="text"
                      value={form.temperature}
                      onChange={(e) => handleInputChange(index, 'temperature', e.target.value)}
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                      placeholder="37.0"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">SpO2 (%)</label>
                    <input
                      type="text"
                      value={form.spo2}
                      onChange={(e) => handleInputChange(index, 'spo2', e.target.value)}
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                      placeholder="98"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-gray-400 uppercase mb-1">Chú thích</label>
                  <input
                    type="text"
                    value={form.note}
                    onChange={(e) => handleInputChange(index, 'note', e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-900 border-none rounded-lg text-sm focus:ring-2 focus:ring-primary-500"
                    placeholder="Ghi chú thêm..."
                  />
                </div>
              </div>
            ))}

            <button 
              onClick={handleAddPatient}
              className="w-full py-3 border-2 border-dashed border-gray-300 dark:border-gray-700 rounded-xl text-gray-500 dark:text-gray-400 font-medium flex items-center justify-center hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              <UserPlus className="w-5 h-5 mr-2" />
              Thêm bệnh nhân tiếp theo
            </button>

            <button 
              onClick={handleSave}
              disabled={isSaving}
              className="w-full py-4 bg-primary-600 text-white rounded-xl font-bold shadow-lg hover:bg-primary-700 transition-colors flex items-center justify-center disabled:opacity-50"
            >
              <Save className="w-5 h-5 mr-2" />
              {isSaving ? 'Đang lưu...' : 'Lưu dữ liệu'}
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Tìm tên BN hoặc phòng..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm focus:ring-2 focus:ring-primary-500 shadow-sm"
              />
            </div>

            {/* List */}
            <div className="space-y-8">
              {groupedRecords.length === 0 ? (
                <div className="text-center py-12 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
                  <Activity className="w-12 h-12 text-gray-200 dark:text-gray-700 mx-auto mb-3" />
                  <p className="text-gray-500 dark:text-gray-400">Chưa có dữ liệu đo DHST</p>
                </div>
              ) : (
                groupedRecords.map(({ date, sessions }) => (
                  <div key={date} className="space-y-4">
                    <div className="flex items-center px-2 py-1">
                      <Calendar className="w-3 h-3 text-primary-500 mr-1.5" />
                      <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                        {format(parseISO(date), 'dd/MM/yyyy')}
                      </span>
                    </div>
                    
                    {sessions.map(({ time, records: sessionRecords }) => (
                      <div key={time} className="space-y-1">
                        <div className="flex items-center justify-between px-2 py-1">
                          <div className="flex items-center text-primary-600 dark:text-primary-400">
                            <Clock className="w-3 h-3 mr-1" />
                            <span className="text-xs font-bold">{time}</span>
                          </div>
                          <div className="flex items-center gap-3 text-[16px]">
                            <button 
                              onClick={() => handleEditSession(date, time, sessionRecords)}
                              className="h-[15px] text-left leading-[16px] text-[15px] pl-0 ml-0 font-bold text-primary-600 hover:underline flex items-center"
                            >
                              <Edit2 className="w-2.5 h-2.5 mr-1" />
                              Sửa
                            </button>
                            <button 
                              onClick={() => handleDeleteSession(sessionRecords)}
                              className="text-[14px] font-bold text-red-600 hover:underline flex items-center"
                            >
                              <Trash2 className="w-2.5 h-2.5 mr-1" />
                              Xoá lượt
                            </button>
                          </div>
                        </div>
                        <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 divide-y divide-gray-50 dark:divide-gray-700/50 overflow-hidden">
                          {sessionRecords.map((record) => (
                            <div key={record.id} className="p-2 relative group">
                              <div className="flex justify-between items-start mb-1.5 pr-8">
                                <div className="flex items-baseline gap-1.5 min-w-0">
                                  <span className="text-[13px] font-bold text-gray-900 dark:text-white truncate">
                                    {record.patientName}
                                  </span>
                                  <span className="text-[10px] font-medium text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-900/30 px-1 rounded whitespace-nowrap">
                                    {record.room}
                                  </span>
                                </div>
                              </div>
                              
                              <button 
                                onClick={() => handleDeleteRecord(record.id)}
                                className="absolute top-1 right-1 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded transition-colors"
                                title="Xoá dữ liệu"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>

                              <div className="grid grid-cols-4 gap-1">
                                <div className="flex flex-col items-center justify-center py-1 px-0.5 bg-[#faf6f6] dark:bg-gray-800/50 rounded">
                                  <p className="text-[9px] text-gray-500 dark:text-gray-400 flex items-center mb-0.5">
                                    <Activity className="w-2.5 h-2.5 mr-0.5 text-rose-500" /> Mạch
                                  </p>
                                  <div className="text-[12px] font-semibold text-gray-900 dark:text-white text-center leading-none">
                                    {record.pulse || '--'}
                                  </div>
                                </div>
                                <div className="flex flex-col items-center justify-center py-1 px-0.5 bg-[#faf6f6] dark:bg-gray-800/50 rounded">
                                  <p className="text-[9px] text-gray-500 dark:text-gray-400 flex items-center mb-0.5">
                                    <HeartPulse className="w-2.5 h-2.5 mr-0.5 text-blue-500" /> HA
                                  </p>
                                  <div className="text-[12px] font-semibold text-gray-900 dark:text-white text-center leading-none">
                                    {record.bloodPressure || '--'}
                                  </div>
                                </div>
                                <div className="flex flex-col items-center justify-center py-1 px-0.5 bg-[#faf6f6] dark:bg-gray-800/50 rounded">
                                  <p className="text-[9px] text-gray-500 dark:text-gray-400 flex items-center mb-0.5">
                                    <Thermometer className="w-2.5 h-2.5 mr-0.5 text-amber-500" /> N.Độ
                                  </p>
                                  <div className="text-[12px] font-semibold text-gray-900 dark:text-white text-center leading-none">
                                    {record.temperature || '--'}
                                  </div>
                                </div>
                                <div className="flex flex-col items-center justify-center py-1 px-0.5 bg-[#faf6f6] dark:bg-gray-800/50 rounded">
                                  <p className="text-[9px] text-gray-500 dark:text-gray-400 flex items-center mb-0.5">
                                    <Droplet className="w-2.5 h-2.5 mr-0.5 text-cyan-500" /> SpO2
                                  </p>
                                  <div className="text-[12px] font-semibold text-gray-900 dark:text-white text-center leading-none">
                                    {record.spo2 ? `${record.spo2}%` : '--'}
                                  </div>
                                </div>
                              </div>
                              {record.note && (
                                <p className="text-[10px] text-gray-500 italic mt-1 truncate">
                                  Ghi chú: {record.note}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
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
