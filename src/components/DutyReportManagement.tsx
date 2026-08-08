import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowLeft, Plus, Search, Edit2, Trash2, Save, X, AlertCircle, FileDown, User, Calendar, PlusCircle, Clock } from 'lucide-react';
import { format, parseISO, subDays, isAfter, addDays } from 'date-fns';
import html2pdf from 'html2pdf.js';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, setDoc, query, orderBy, getDocs } from 'firebase/firestore';
import { DutyReport, TransferPatient, ProgressPatient, NewPatient, PatientEvent } from '../types';
import { useNavigation } from '../context/NavigationContext';

interface DutyReportManagementProps {
  onBack: () => void;
}

const DEFAULT_OTHER_ISSUES = "An ninh trật tự ổn định, tài sản khoa phòng đầy đủ";

export default function DutyReportManagement({ onBack }: DutyReportManagementProps) {
  const { registerSaveDraft, unregisterSaveDraft } = useNavigation();
  const [reports, setReports] = useState<DutyReport[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const pdfRef = useRef<HTMLDivElement>(null);
  const [reportToPrint, setReportToPrint] = useState<DutyReport | null>(null);
  const [viewReportData, setViewReportData] = useState<DutyReport | null>(null);

  // Form State
  const [formData, setFormData] = useState<Partial<DutyReport>>({
    date: format(new Date(), 'yyyy-MM-dd'),
    doctor: '',
    nurses: '',
    stats: { old: '', in: '', out: '', transferDept: '', transferHosp: '', remaining: '' },
    transferPatients: [],
    progressPatients: [],
    newPatients: [],
    otherIssues: DEFAULT_OTHER_ISSUES,
    signature: ''
  });

  // Load draft on mount
  useEffect(() => {
    const draft = localStorage.getItem('draft_baocaotruc');
    if (draft) {
      try {
        const draftData = JSON.parse(draft);
        setFormData(draftData);
        setShowForm(true);
      } catch (e) {
        console.error("Failed to parse draft", e);
      }
    }
  }, []);

  const saveDraft = useCallback(async () => {
    localStorage.setItem('draft_baocaotruc', JSON.stringify(formData));
  }, [formData]);

  const isDirty = useCallback(() => {
    if (!showForm) return false;
    return !!(formData.doctor || formData.nurses || formData.transferPatients?.length || formData.progressPatients?.length || formData.newPatients?.length);
  }, [formData, showForm]);

  useEffect(() => {
    registerSaveDraft('baocaotruc', saveDraft, isDirty);
    return () => unregisterSaveDraft('baocaotruc');
  }, [registerSaveDraft, unregisterSaveDraft, saveDraft, isDirty]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const q = query(collection(db, 'duty_reports'), orderBy('createdAt', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setReports(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as DutyReport)));
    }, (error) => {
      console.error("Error fetching duty_reports:", error);
    });

    return () => unsubscribe();
  }, []);

  const [isAutoGenerating, setIsAutoGenerating] = useState(false);

  const handleAutoGenerateReport = async (selectedDateStr: string) => {
    if (isAutoGenerating) return;
    setIsAutoGenerating(true);
    try {
      const selectedDate = parseISO(selectedDateStr);
      const prevDate = subDays(selectedDate, 1);
      const prevDateStr = format(prevDate, 'yyyy-MM-dd');
      const nextDate = addDays(selectedDate, 1);
      const nextDateStr = format(nextDate, 'yyyy-MM-dd');

      // Find previous day's report
      const prevReport = reports.find(r => r.date === prevDateStr);
      const oldVal = prevReport?.stats?.remaining || '';

      // Fetch from new_vs_records (Báo DHST mới)
      const startRange = `${selectedDateStr}T07:00`;
      const endRange = `${nextDateStr}T07:00`;

      const vsSnapshot = await getDocs(collection(db, 'new_vs_records'));
      const vsRecords: { patientName: string; room: string; id: string; datetime: string }[] = [];
      vsSnapshot.forEach(doc => {
        const d = doc.data();
        if (d.datetime && d.datetime >= startRange && d.datetime < endRange) {
          vsRecords.push({
            patientName: d.patientName || '',
            room: d.room || '',
            id: d.id || doc.id,
            datetime: d.datetime
          });
        }
      });

      // De-duplicate patients
      const seen = new Set<string>();
      const uniquePatients: NewPatient[] = [];
      vsRecords.forEach(rec => {
        const cleanName = (rec.patientName || '').trim();
        const cleanRoom = (rec.room || '').trim();
        if (!cleanName) return;
        const key = `${cleanName.toLowerCase()}_${cleanRoom.toLowerCase()}`;
        if (!seen.has(key)) {
          seen.add(key);
          uniquePatients.push({
            id: rec.id || Date.now().toString() + Math.random().toString(),
            name: cleanName,
            age: '',
            room: cleanRoom,
            diagnosis: ''
          });
        }
      });

      const newValCount = uniquePatients.length;
      const oldNum = parseInt(oldVal) || 0;
      const remainingVal = (oldNum + newValCount).toString();

      // Keep ID if we are currently in edit mode
      const currentId = formData.id;

      setFormData({
        id: currentId,
        date: selectedDateStr,
        doctor: 'Bs',
        nurses: '',
        stats: {
          old: oldVal,
          in: newValCount.toString(),
          out: '',
          transferDept: '',
          transferHosp: '',
          remaining: ''
        },
        transferPatients: [],
        progressPatients: [],
        newPatients: uniquePatients,
        otherIssues: DEFAULT_OTHER_ISSUES,
        signature: ''
      });

      setShowForm(true);
    } catch (err) {
      console.error("Error auto-generating report:", err);
      alert("Có lỗi xảy ra khi tự động tạo báo cáo trực");
    } finally {
      setIsAutoGenerating(false);
    }
  };

  // Effect to trigger PDF generation after state update
  useEffect(() => {
    if (reportToPrint && pdfRef.current) {
      generatePDF();
    }
  }, [reportToPrint]);

  const handleSave = async () => {
    if (!formData.date || !formData.doctor) {
      alert('Vui lòng nhập ngày báo cáo và bác sĩ trực');
      return;
    }

    const newReport: DutyReport = {
      id: formData.id || Date.now().toString(),
      date: formData.date || format(new Date(), 'yyyy-MM-dd'),
      doctor: formData.doctor || '',
      nurses: formData.nurses || '',
      stats: formData.stats || { old: '', in: '', out: '', transferDept: '', transferHosp: '', remaining: '' },
      transferPatients: formData.transferPatients || [],
      progressPatients: formData.progressPatients || [],
      newPatients: formData.newPatients || [],
      otherIssues: formData.otherIssues || DEFAULT_OTHER_ISSUES,
      signature: formData.signature || '',
      createdAt: formData.createdAt || new Date().toISOString()
    };

    try {
      if (formData.id) {
        await setDoc(doc(db, 'duty_reports', formData.id), newReport);
      } else {
        await addDoc(collection(db, 'duty_reports'), newReport);
      }
      
      localStorage.removeItem('draft_baocaotruc');
      setShowForm(false);
      resetForm();
    } catch (error) {
      console.error("Error saving duty report:", error);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'duty_reports', id));
      setDeleteConfirm(null);
    } catch (error) {
      console.error("Error deleting duty report:", error);
    }
  };

  const resetForm = () => {
    setFormData({
      date: format(new Date(), 'yyyy-MM-dd'),
      doctor: '',
      nurses: '',
      stats: { old: '', in: '', out: '', transferDept: '', transferHosp: '', remaining: '' },
      transferPatients: [],
      progressPatients: [],
      newPatients: [],
      otherIssues: DEFAULT_OTHER_ISSUES,
      signature: ''
    });
  };

  const handleDownloadPDF = (report: DutyReport) => {
    setReportToPrint(report);
  };

  const generatePDF = async () => {
    if (!pdfRef.current || !reportToPrint) return;
    
    setIsGeneratingPDF(true);
    
    const element = pdfRef.current;
    
    const opt = {
      margin:       [15, 15, 15, 15] as [number, number, number, number],
      filename:     `Bao_Cao_Truc_${format(parseISO(reportToPrint.date), 'dd_MM_yyyy')}.pdf`,
      image:        { type: 'jpeg' as const, quality: 0.98 },
      html2canvas:  { 
        scale: 2, 
        useCORS: true,
        logging: false,
        letterRendering: true,
        scrollY: 0,
        onclone: (clonedDoc: Document) => {
          const styles = clonedDoc.querySelectorAll('style, link[rel="stylesheet"]');
          styles.forEach(style => {
            if (!style.textContent?.includes('.pdf-content')) {
              style.remove();
            }
          });
        }
      },
      jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' as const },
      pagebreak:    { mode: ['css', 'legacy'] }
    };

    try {
      await html2pdf().set(opt).from(element).save();
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Có lỗi xảy ra khi tạo PDF');
    } finally {
      setIsGeneratingPDF(false);
      setReportToPrint(null);
    }
  };

  // Filter records (default last 3 days if no search)
  const threeDaysAgo = subDays(new Date(), 3);
  
  const filteredRecords = reports.filter(record => {
    const formattedDate = format(parseISO(record.date), 'dd/MM/yyyy');
    const matchesSearch = 
      record.doctor.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.nurses.toLowerCase().includes(searchTerm.toLowerCase()) ||
      formattedDate.includes(searchTerm) ||
      record.date.includes(searchTerm);

    if (searchTerm) return matchesSearch;
    
    // If no search, show last 3 days
    return isAfter(parseISO(record.date), threeDaysAgo) || record.date === format(new Date(), 'yyyy-MM-dd');
  }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  // Helper functions for form arrays
  const addTransferPatient = () => {
    setFormData(prev => ({
      ...prev,
      transferPatients: [...(prev.transferPatients || []), { id: Date.now().toString(), name: '', age: '', room: '', diagnosis: '', transferTo: '' }]
    }));
  };

  const updateTransferPatient = (id: string, field: keyof TransferPatient, value: string) => {
    setFormData(prev => ({
      ...prev,
      transferPatients: prev.transferPatients?.map(p => p.id === id ? { ...p, [field]: value } : p)
    }));
  };

  const removeTransferPatient = (id: string) => {
    setFormData(prev => ({
      ...prev,
      transferPatients: prev.transferPatients?.filter(p => p.id !== id)
    }));
  };

  const addProgressPatient = () => {
    setFormData(prev => ({
      ...prev,
      progressPatients: [...(prev.progressPatients || []), { id: Date.now().toString(), name: '', room: '', events: [] }]
    }));
  };

  const updateProgressPatient = (id: string, field: keyof ProgressPatient, value: string) => {
    setFormData(prev => ({
      ...prev,
      progressPatients: prev.progressPatients?.map(p => p.id === id ? { ...p, [field]: value } : p)
    }));
  };

  const removeProgressPatient = (id: string) => {
    setFormData(prev => ({
      ...prev,
      progressPatients: prev.progressPatients?.filter(p => p.id !== id)
    }));
  };

  const addEvent = (patientId: string) => {
    setFormData(prev => ({
      ...prev,
      progressPatients: prev.progressPatients?.map(p => {
        if (p.id === patientId) {
          return { ...p, events: [...p.events, { id: Date.now().toString(), time: '', description: '' }] };
        }
        return p;
      })
    }));
  };

  const updateEvent = (patientId: string, eventId: string, field: keyof PatientEvent, value: string) => {
    setFormData(prev => ({
      ...prev,
      progressPatients: prev.progressPatients?.map(p => {
        if (p.id === patientId) {
          return { ...p, events: p.events.map(e => e.id === eventId ? { ...e, [field]: value } : e) };
        }
        return p;
      })
    }));
  };

  const removeEvent = (patientId: string, eventId: string) => {
    setFormData(prev => ({
      ...prev,
      progressPatients: prev.progressPatients?.map(p => {
        if (p.id === patientId) {
          return { ...p, events: p.events.filter(e => e.id !== eventId) };
        }
        return p;
      })
    }));
  };

  const addNewPatient = () => {
    setFormData(prev => ({
      ...prev,
      newPatients: [...(prev.newPatients || []), { id: Date.now().toString(), name: '', age: '', room: '', diagnosis: '' }]
    }));
  };

  const updateNewPatient = (id: string, field: keyof NewPatient, value: string) => {
    setFormData(prev => ({
      ...prev,
      newPatients: prev.newPatients?.map(p => p.id === id ? { ...p, [field]: value } : p)
    }));
  };

  const removeNewPatient = (id: string) => {
    setFormData(prev => ({
      ...prev,
      newPatients: prev.newPatients?.filter(p => p.id !== id)
    }));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const form = e.currentTarget;
    const focusableElements = Array.from(
      form.querySelectorAll('input:not([disabled]), textarea:not([disabled]), button.add-row-btn')
    ) as HTMLElement[];

    const index = focusableElements.indexOf(target);
    if (index === -1) return;

    if (e.key === 'Enter') {
      // Allow multi-line input in textareas and default click behavior on buttons
      if (target.tagName.toLowerCase() === 'textarea' || target.tagName.toLowerCase() === 'button') {
        return;
      }
      
      e.preventDefault();

      if (index > -1 && index < focusableElements.length - 1) {
        const nextElement = focusableElements[index + 1];
        
        if (nextElement.classList.contains('add-row-btn')) {
          nextElement.click();
          // Wait for React to render the new fields, then focus the first new input
          setTimeout(() => {
            const updatedElements = Array.from(
              form.querySelectorAll('input:not([disabled]), textarea:not([disabled]), button.add-row-btn')
            ) as HTMLElement[];
            if (updatedElements[index + 1]) {
              updatedElements[index + 1].focus();
            }
          }, 50);
        } else {
          nextElement.focus();
        }
      }
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      if (target.tagName.toLowerCase() !== 'input' && target.tagName.toLowerCase() !== 'textarea') return;
      
      const inputTarget = target as HTMLInputElement | HTMLTextAreaElement;
      
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        let shouldMove = false;
        try {
          if (e.key === 'ArrowLeft' && (inputTarget.selectionStart === 0 || inputTarget.selectionStart === null)) {
            shouldMove = true;
          } else if (e.key === 'ArrowRight' && (inputTarget.selectionEnd === inputTarget.value.length || inputTarget.selectionEnd === null)) {
            shouldMove = true;
          }
        } catch (err) {
          // For input types that don't support selectionStart (like number, date)
          if (inputTarget.value === '') {
            shouldMove = true;
          } else {
            shouldMove = false;
          }
        }

        if (shouldMove) {
          e.preventDefault();
          if (e.key === 'ArrowLeft' && index > 0) {
            const prevEl = focusableElements[index - 1];
            if (!prevEl.classList.contains('add-row-btn')) prevEl.focus();
          } else if (e.key === 'ArrowRight' && index < focusableElements.length - 1) {
            const nextEl = focusableElements[index + 1];
            if (!nextEl.classList.contains('add-row-btn')) nextEl.focus();
          }
        }
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const rect = target.getBoundingClientRect();
        const targetCenter = rect.left + rect.width / 2;

        let bestMatch: HTMLElement | null = null;
        let minDistance = Infinity;

        const navElements = focusableElements.filter(el => 
          el.tagName.toLowerCase() === 'input' || el.tagName.toLowerCase() === 'textarea'
        );

        navElements.forEach(el => {
          if (el === target) return;
          const elRect = el.getBoundingClientRect();
          
          const isAbove = e.key === 'ArrowUp' && elRect.bottom <= rect.top + 10;
          const isBelow = e.key === 'ArrowDown' && elRect.top >= rect.bottom - 10;

          if (isAbove || isBelow) {
            const elCenter = elRect.left + elRect.width / 2;
            const verticalDist = e.key === 'ArrowUp' 
              ? Math.max(0, rect.top - elRect.bottom) 
              : Math.max(0, elRect.top - rect.bottom);
            const horizontalDist = Math.abs(targetCenter - elCenter);
            
            // Weight vertical distance heavily to prefer the immediate next/prev row
            const distance = verticalDist * 100 + horizontalDist;

            if (distance < minDistance) {
              minDistance = distance;
              bestMatch = el;
            }
          }
        });

        if (bestMatch) {
          (bestMatch as HTMLElement).focus();
        }
      }
    }
  };

  const renderForm = () => (
    <div 
      className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden"
      onKeyDown={handleKeyDown}
    >
      <div className="p-4 md:p-6 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-800/50">
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">
          {formData.id ? 'Sửa báo cáo trực' : 'Thêm báo cáo trực'}
        </h2>
        <button 
          onClick={() => { setShowForm(false); resetForm(); }}
          className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 rounded-full hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 md:p-6 space-y-8 max-h-[70vh] overflow-y-auto">
        {/* I. THÀNH PHẦN TRỰC */}
        <section>
          <h3 className="text-lg font-bold text-primary-600 dark:text-primary-400 mb-4 flex items-center">
            <span className="bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-300 w-8 h-8 rounded-lg flex items-center justify-center mr-3">I</span>
            THÀNH PHẦN TRỰC
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ngày báo cáo *</label>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({...formData, date: e.target.value})}
                  className="flex-1 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                />
                <button
                  type="button"
                  disabled={isAutoGenerating}
                  onClick={() => handleAutoGenerateReport(formData.date || format(new Date(), 'yyyy-MM-dd'))}
                  className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white rounded-xl text-sm font-bold flex items-center gap-1 transition-colors shadow-sm whitespace-nowrap active:scale-95 shrink-0"
                  title="Tự động điền dữ liệu"
                >
                  <Clock className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Tự điền</span>
                </button>
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Bác sĩ trực *</label>
              <input
                type="text"
                value={formData.doctor}
                onChange={(e) => setFormData({...formData, doctor: e.target.value})}
                placeholder="VD: BS Nam"
                className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Điều dưỡng trực</label>
              <input
                type="text"
                value={formData.nurses}
                onChange={(e) => setFormData({...formData, nurses: e.target.value})}
                placeholder="VD: Hoa + Linh"
                className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
              />
            </div>
          </div>
        </section>

        {/* II. TÌNH HÌNH KHOA */}
        <section>
          <h3 className="text-lg font-bold text-primary-600 dark:text-primary-400 mb-4 flex items-center">
            <span className="bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-300 w-8 h-8 rounded-lg flex items-center justify-center mr-3">II</span>
            TÌNH HÌNH KHOA
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
            {['old', 'in', 'out', 'transferDept', 'transferHosp', 'remaining'].map((field, idx) => {
              const labels = ['Cũ', 'Vào', 'Ra', 'Chuyển khoa', 'Chuyển viện', 'Còn'];
              return (
                <div key={field}>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{labels[idx]}</label>
                  <input
                    type="number"
                    value={formData.stats?.[field as keyof typeof formData.stats] || ''}
                    onChange={(e) => setFormData({
                      ...formData, 
                      stats: { ...formData.stats!, [field]: e.target.value }
                    })}
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
                  />
                </div>
              );
            })}
          </div>
        </section>

        {/* III. BỆNH CHUYỂN */}
        <section>
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-bold text-primary-600 dark:text-primary-400 flex items-center">
              <span className="bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-300 w-8 h-8 rounded-lg flex items-center justify-center mr-3">III</span>
              BỆNH CHUYỂN
            </h3>
          </div>
          
          <div className="space-y-4">
            {formData.transferPatients?.map((patient, index) => (
              <div key={patient.id} className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700 relative">
                <button 
                  onClick={() => removeTransferPatient(patient.id)}
                  className="absolute top-2 right-2 p-1.5 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pr-8">
                  <div className="md:col-span-4">
                    <input type="text" placeholder="Tên bệnh nhân" value={patient.name} onChange={(e) => updateTransferPatient(patient.id, 'name', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                  </div>
                  <div className="md:col-span-2">
                    <input type="text" placeholder="Tuổi" value={patient.age} onChange={(e) => updateTransferPatient(patient.id, 'age', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                  </div>
                  <div className="md:col-span-2">
                    <input type="text" placeholder="Phòng" value={patient.room} onChange={(e) => updateTransferPatient(patient.id, 'room', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                  </div>
                  <div className="md:col-span-4">
                    <textarea 
                      rows={1}
                      placeholder="Chẩn đoán" 
                      value={patient.diagnosis} 
                      onChange={(e) => updateTransferPatient(patient.id, 'diagnosis', e.target.value)} 
                      onFocus={(e) => {
                        e.target.style.height = 'auto';
                        e.target.style.height = e.target.scrollHeight + 2 + 'px';
                      }}
                      onBlur={(e) => {
                        e.target.style.height = '38px';
                        e.target.scrollTop = 0;
                      }}
                      onInput={(e) => {
                        const target = e.target as HTMLTextAreaElement;
                        target.style.height = 'auto';
                        target.style.height = target.scrollHeight + 2 + 'px';
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm resize-none overflow-hidden transition-all duration-200" 
                      style={{ minHeight: '38px', height: '38px' }}
                    />
                  </div>
                  <div className="md:col-span-12">
                    <input type="text" placeholder="Chuyển đến" value={patient.transferTo} onChange={(e) => updateTransferPatient(patient.id, 'transferTo', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                  </div>
                </div>
              </div>
            ))}
            {formData.transferPatients?.length === 0 && (
              <p className="text-sm text-gray-500 dark:text-gray-400 italic">Chưa có bệnh nhân chuyển</p>
            )}
            <button onClick={addTransferPatient} className="add-row-btn mt-2 flex items-center justify-center w-full text-sm font-medium text-primary-600 hover:text-primary-700 bg-primary-50 hover:bg-primary-100 dark:bg-primary-900/30 dark:text-primary-400 px-4 py-3 rounded-xl border border-dashed border-primary-200 dark:border-primary-800 transition-colors">
              <PlusCircle className="w-5 h-5 mr-2" /> Thêm bệnh nhân chuyển
            </button>
          </div>
        </section>

        {/* IV. BỆNH DIỄN BIẾN */}
        <section>
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-bold text-primary-600 dark:text-primary-400 flex items-center">
              <span className="bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-300 w-8 h-8 rounded-lg flex items-center justify-center mr-3">IV</span>
              BỆNH DIỄN BIẾN
            </h3>
          </div>
          
          <div className="space-y-4">
            {formData.progressPatients?.map((patient) => (
              <div key={patient.id} className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700 relative">
                <button 
                  onClick={() => removeProgressPatient(patient.id)}
                  className="absolute top-2 right-2 p-1.5 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pr-8 mb-3">
                  <input type="text" placeholder="Tên bệnh nhân" value={patient.name} onChange={(e) => updateProgressPatient(patient.id, 'name', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                  <input type="text" placeholder="Phòng" value={patient.room} onChange={(e) => updateProgressPatient(patient.id, 'room', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                </div>
                
                {/* Events */}
                <div className="pl-4 border-l-2 border-primary-200 dark:border-primary-800 space-y-2">
                  {patient.events.map(event => (
                    <div key={event.id} className="flex gap-2 items-start">
                      <input type="text" placeholder="Giờ (VD: 14:00)" value={event.time} onChange={(e) => updateEvent(patient.id, event.id, 'time', e.target.value)} className="w-24 px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                      <textarea 
                        rows={1}
                        placeholder="Diễn biến (VD: sốt 38 độ => xử trí)" 
                        value={event.description} 
                        onChange={(e) => updateEvent(patient.id, event.id, 'description', e.target.value)} 
                        onFocus={(e) => {
                          e.target.style.height = 'auto';
                          e.target.style.height = e.target.scrollHeight + 2 + 'px';
                        }}
                        onBlur={(e) => {
                          e.target.style.height = '34px';
                          e.target.scrollTop = 0;
                        }}
                        onInput={(e) => {
                          const target = e.target as HTMLTextAreaElement;
                          target.style.height = 'auto';
                          target.style.height = target.scrollHeight + 2 + 'px';
                        }}
                        className="flex-1 px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm resize-none overflow-hidden transition-all duration-200" 
                        style={{ minHeight: '34px', height: '34px' }}
                      />
                      <button onClick={() => removeEvent(patient.id, event.id)} className="p-1.5 text-red-400 hover:text-red-600">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <button onClick={() => addEvent(patient.id)} className="add-row-btn text-sm text-primary-600 hover:text-primary-700 dark:text-primary-400 flex items-center mt-2">
                    <Plus className="w-4 h-4 mr-1" /> Thêm diễn biến
                  </button>
                </div>
              </div>
            ))}
            {formData.progressPatients?.length === 0 && (
              <p className="text-sm text-gray-500 dark:text-gray-400 italic">Chưa có bệnh diễn biến</p>
            )}
            <button onClick={addProgressPatient} className="add-row-btn mt-2 flex items-center justify-center w-full text-sm font-medium text-primary-600 hover:text-primary-700 bg-primary-50 hover:bg-primary-100 dark:bg-primary-900/30 dark:text-primary-400 px-4 py-3 rounded-xl border border-dashed border-primary-200 dark:border-primary-800 transition-colors">
              <PlusCircle className="w-5 h-5 mr-2" /> Thêm bệnh diễn biến
            </button>
          </div>
        </section>

        {/* V. BỆNH MỚI */}
        <section>
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-bold text-primary-600 dark:text-primary-400 flex items-center">
              <span className="bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-300 w-8 h-8 rounded-lg flex items-center justify-center mr-3">V</span>
              BỆNH MỚI
            </h3>
          </div>
          
          <div className="space-y-4">
            {formData.newPatients?.map((patient) => (
              <div key={patient.id} className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700 relative">
                <button 
                  onClick={() => removeNewPatient(patient.id)}
                  className="absolute top-2 right-2 p-1.5 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pr-8">
                  <div className="md:col-span-4">
                    <input type="text" placeholder="Tên bệnh nhân" value={patient.name} onChange={(e) => updateNewPatient(patient.id, 'name', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                  </div>
                  <div className="md:col-span-2">
                    <input type="text" placeholder="Tuổi" value={patient.age} onChange={(e) => updateNewPatient(patient.id, 'age', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                  </div>
                  <div className="md:col-span-2">
                    <input type="text" placeholder="Phòng" value={patient.room} onChange={(e) => updateNewPatient(patient.id, 'room', e.target.value)} className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm" />
                  </div>
                  <div className="md:col-span-4">
                    <textarea 
                      rows={1}
                      placeholder="Chẩn đoán" 
                      value={patient.diagnosis} 
                      onChange={(e) => updateNewPatient(patient.id, 'diagnosis', e.target.value)} 
                      onFocus={(e) => {
                        e.target.style.height = 'auto';
                        e.target.style.height = e.target.scrollHeight + 2 + 'px';
                      }}
                      onBlur={(e) => {
                        e.target.style.height = '38px';
                        e.target.scrollTop = 0;
                      }}
                      onInput={(e) => {
                        const target = e.target as HTMLTextAreaElement;
                        target.style.height = 'auto';
                        target.style.height = target.scrollHeight + 2 + 'px';
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm resize-none overflow-hidden transition-all duration-200" 
                      style={{ minHeight: '38px', height: '38px' }}
                    />
                  </div>
                </div>
              </div>
            ))}
            {formData.newPatients?.length === 0 && (
              <p className="text-sm text-gray-500 dark:text-gray-400 italic">Chưa có bệnh mới</p>
            )}
            <button onClick={addNewPatient} className="add-row-btn mt-2 flex items-center justify-center w-full text-sm font-medium text-primary-600 hover:text-primary-700 bg-primary-50 hover:bg-primary-100 dark:bg-primary-900/30 dark:text-primary-400 px-4 py-3 rounded-xl border border-dashed border-primary-200 dark:border-primary-800 transition-colors">
              <PlusCircle className="w-5 h-5 mr-2" /> Thêm bệnh mới
            </button>
          </div>
        </section>

        {/* VI. CÁC VẤN ĐỀ KHÁC */}
        <section>
          <h3 className="text-lg font-bold text-primary-600 dark:text-primary-400 mb-4 flex items-center">
            <span className="bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-300 w-8 h-8 rounded-lg flex items-center justify-center mr-3">VI</span>
            CÁC VẤN ĐỀ KHÁC
          </h3>
          <textarea
            value={formData.otherIssues}
            onChange={(e) => setFormData({...formData, otherIssues: e.target.value})}
            rows={3}
            className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
          />
        </section>

        {/* VII. BÁC SĨ TRỰC KÝ TÊN */}
        <section>
          <h3 className="text-lg font-bold text-primary-600 dark:text-primary-400 mb-4 flex items-center">
            <span className="bg-primary-100 dark:bg-primary-900/50 text-primary-700 dark:text-primary-300 w-8 h-8 rounded-lg flex items-center justify-center mr-3">VII</span>
            BÁC SĨ TRỰC KÝ TÊN
          </h3>
          <input
            type="text"
            value={formData.signature}
            onChange={(e) => setFormData({...formData, signature: e.target.value})}
            placeholder="Tên bác sĩ ký báo cáo..."
            className="w-full md:w-1/2 px-4 py-2 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 outline-none"
          />
        </section>
      </div>

      <div className="p-4 md:p-6 border-t border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 flex justify-end gap-3">
        <button
          onClick={() => { setShowForm(false); resetForm(); }}
          className="px-6 py-2.5 rounded-xl font-medium text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
        >
          Hủy
        </button>
        <button
          onClick={handleSave}
          className="px-6 py-2.5 rounded-xl font-medium bg-primary-600 text-white hover:bg-primary-700 transition-colors flex items-center shadow-sm"
        >
          <Save className="w-5 h-5 mr-2" />
          Lưu báo cáo
        </button>
      </div>
    </div>
  );

  const renderView = () => {
    if (!viewReportData) return null;
    
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-0 md:p-4 bg-black/50 backdrop-blur-sm">
        <div className="bg-white dark:bg-gray-800 w-full h-full md:h-auto md:max-h-[90vh] md:max-w-4xl md:rounded-2xl shadow-xl flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200">
          <div className="p-4 border-b border-gray-200 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-800/50 shrink-0">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white">
              Chi tiết báo cáo trực
            </h2>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setFormData(viewReportData);
                  setShowForm(true);
                  setViewReportData(null);
                }}
                className="p-2 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-900/30 rounded-xl transition-colors"
                title="Sửa"
              >
                <Edit2 className="w-5 h-5" />
              </button>
              <button
                onClick={() => handleDownloadPDF(viewReportData)}
                disabled={isGeneratingPDF}
                className="p-2 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-900/30 rounded-xl transition-colors"
                title="Tải PDF"
              >
                <FileDown className="w-5 h-5" />
              </button>
              <button 
                onClick={() => setViewReportData(null)}
                className="p-2 text-gray-500 hover:bg-gray-200 dark:text-gray-400 dark:hover:bg-gray-700 rounded-xl transition-colors ml-1"
                title="Đóng"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          <div className="p-4 md:p-8 overflow-y-auto flex-1">
            <div className="max-w-4xl mx-auto space-y-8 text-gray-800 dark:text-gray-200">
              <div className="text-center mb-8">
                <div className="font-bold text-base uppercase text-gray-900 dark:text-white">BỆNH VIỆN HỮU NGHỊ ĐA KHOA NGHỆ AN-GIAI ĐOẠN 2</div>
                <div className="font-bold text-base uppercase text-gray-900 dark:text-white">KHOA NỘI TỔNG HỢP</div>
                <h1 className="text-center font-bold text-2xl uppercase mt-8 mb-2 text-gray-900 dark:text-white">
                  BÁO CÁO TRỰC NGÀY {format(parseISO(viewReportData.date), 'dd/MM/yyyy')}
                </h1>
              </div>

              {/* I. Thành phần trực */}
              <div>
                <h3 className="font-bold uppercase text-lg mb-3 text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2">I. THÀNH PHẦN TRỰC</h3>
                <div className="pl-2 md:pl-8 space-y-2">
                  <p><span className="font-medium mr-2">Bác sĩ:</span> {viewReportData.doctor}</p>
                  <p><span className="font-medium mr-2">Điều dưỡng:</span> {viewReportData.nurses || '-'}</p>
                </div>
              </div>

              {/* II. Tình hình khoa */}
              <div>
                <h3 className="font-bold uppercase text-lg mb-4 text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2">II. TÌNH HÌNH KHOA</h3>
                <div className="pl-0 md:pl-8">
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                    <div className="bg-gray-50 dark:bg-gray-800/50 p-3 rounded-xl border border-gray-200 dark:border-gray-700 text-center">
                      <div className="text-sm text-gray-500 dark:text-gray-400 mb-1">Cũ</div>
                      <div className="font-bold text-lg text-gray-900 dark:text-white">{viewReportData.stats.old || '0'}</div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-800/50 p-3 rounded-xl border border-gray-200 dark:border-gray-700 text-center">
                      <div className="text-sm text-gray-500 dark:text-gray-400 mb-1">Vào</div>
                      <div className="font-bold text-lg text-gray-900 dark:text-white">{viewReportData.stats.in || '0'}</div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-800/50 p-3 rounded-xl border border-gray-200 dark:border-gray-700 text-center">
                      <div className="text-sm text-gray-500 dark:text-gray-400 mb-1">Ra</div>
                      <div className="font-bold text-lg text-gray-900 dark:text-white">{viewReportData.stats.out || '0'}</div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-800/50 p-3 rounded-xl border border-gray-200 dark:border-gray-700 text-center">
                      <div className="text-sm text-gray-500 dark:text-gray-400 mb-1">Chuyển khoa</div>
                      <div className="font-bold text-lg text-gray-900 dark:text-white">{viewReportData.stats.transferDept || '0'}</div>
                    </div>
                    <div className="bg-gray-50 dark:bg-gray-800/50 p-3 rounded-xl border border-gray-200 dark:border-gray-700 text-center">
                      <div className="text-sm text-gray-500 dark:text-gray-400 mb-1">Chuyển viện</div>
                      <div className="font-bold text-lg text-gray-900 dark:text-white">{viewReportData.stats.transferHosp || '0'}</div>
                    </div>
                    <div className="bg-primary-50 dark:bg-primary-900/20 p-3 rounded-xl border border-primary-200 dark:border-primary-800 text-center">
                      <div className="text-sm text-primary-600 dark:text-primary-400 mb-1 font-medium">Còn</div>
                      <div className="font-bold text-lg text-primary-700 dark:text-primary-300">{viewReportData.stats.remaining || '0'}</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* III. Bệnh chuyển */}
              {viewReportData.transferPatients.length > 0 && (
                <div>
                  <h3 className="font-bold uppercase text-lg mb-4 text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2">III. BỆNH CHUYỂN</h3>
                  <div className="pl-0 md:pl-8 space-y-4">
                    {viewReportData.transferPatients.map((p, i) => (
                      <div key={p.id} className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
                        <div className="flex flex-wrap gap-x-6 gap-y-2 mb-3">
                          <div className="font-bold uppercase text-gray-900 dark:text-white text-lg w-full sm:w-auto">{i + 1}. {p.name}</div>
                          <div className="text-gray-600 dark:text-gray-400 flex items-center"><span className="font-medium mr-1">Tuổi:</span> {p.age}</div>
                          <div className="text-gray-600 dark:text-gray-400 flex items-center"><span className="font-medium mr-1">Phòng:</span> {p.room}</div>
                        </div>
                        <div className="pl-0 sm:pl-6 space-y-2">
                          <p><span className="font-medium text-gray-700 dark:text-gray-300">Chẩn đoán:</span> {p.diagnosis}</p>
                          <p><span className="font-medium text-gray-700 dark:text-gray-300">Chuyển đến:</span> {p.transferTo}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* IV. Bệnh diễn biến */}
              {viewReportData.progressPatients.length > 0 && (
                <div>
                  <h3 className="font-bold uppercase text-lg mb-4 text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2">IV. BỆNH DIỄN BIẾN</h3>
                  <div className="pl-0 md:pl-8 space-y-4">
                    {viewReportData.progressPatients.map((p, i) => (
                      <div key={p.id} className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
                        <div className="flex flex-wrap gap-x-6 gap-y-2 mb-3">
                          <div className="font-bold uppercase text-gray-900 dark:text-white text-lg w-full sm:w-auto">{i + 1}. {p.name}</div>
                          <div className="text-gray-600 dark:text-gray-400 flex items-center"><span className="font-medium mr-1">Phòng:</span> {p.room}</div>
                        </div>
                        <div className="pl-0 sm:pl-6 space-y-3">
                          {p.events.map((e) => (
                            <div key={e.id} className="flex flex-col sm:flex-row sm:gap-3">
                              <span className="font-bold text-primary-600 dark:text-primary-400 whitespace-nowrap">{e.time}:</span>
                              <span className="text-gray-700 dark:text-gray-300">{e.description}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* V. Bệnh mới */}
              {viewReportData.newPatients.length > 0 && (
                <div>
                  <h3 className="font-bold uppercase text-lg mb-4 text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2">V. BỆNH MỚI</h3>
                  <div className="pl-0 md:pl-8 space-y-4">
                    {viewReportData.newPatients.map((p, i) => (
                      <div key={p.id} className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
                        <div className="flex flex-wrap gap-x-6 gap-y-2 mb-3">
                          <div className="font-bold uppercase text-gray-900 dark:text-white text-lg w-full sm:w-auto">{i + 1}. {p.name}</div>
                          <div className="text-gray-600 dark:text-gray-400 flex items-center"><span className="font-medium mr-1">Tuổi:</span> {p.age}</div>
                          <div className="text-gray-600 dark:text-gray-400 flex items-center"><span className="font-medium mr-1">Phòng:</span> {p.room}</div>
                        </div>
                        <div className="pl-0 sm:pl-6">
                          <p><span className="font-medium text-gray-700 dark:text-gray-300">Chẩn đoán:</span> {p.diagnosis}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* VI. Các vấn đề khác */}
              <div>
                <h3 className="font-bold uppercase text-lg mb-4 text-gray-900 dark:text-white border-b border-gray-200 dark:border-gray-700 pb-2">VI. CÁC VẤN ĐỀ KHÁC</h3>
                <div className="pl-2 md:pl-8">
                  <p className="whitespace-pre-wrap text-gray-700 dark:text-gray-300 leading-relaxed">{viewReportData.otherIssues}</p>
                </div>
              </div>

              {/* Signatures */}
              <div className="mt-16 flex justify-end">
                <div className="text-center w-64">
                  <div className="font-bold uppercase mb-20 text-gray-900 dark:text-white">BÁC SĨ TRỰC</div>
                  <div className="font-bold text-gray-900 dark:text-white text-lg">{viewReportData.signature || viewReportData.doctor}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 pb-20 md:pb-0">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center">
              <button 
                onClick={() => {
                  if (viewReportData) {
                    setViewReportData(null);
                  } else if (showForm) {
                    setShowForm(false);
                  } else {
                    onBack();
                  }
                }}
                className="mr-4 p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <h1 className="text-xl font-bold text-gray-900 dark:text-white">Báo cáo trực</h1>
            </div>
            {!showForm && !viewReportData && (
              <button
                disabled={isAutoGenerating}
                onClick={() => {
                  resetForm();
                  handleAutoGenerateReport(format(new Date(), 'yyyy-MM-dd'));
                }}
                className="flex items-center justify-center px-4 py-2 bg-primary-600 text-white rounded-xl hover:bg-primary-700 disabled:bg-primary-400 transition-colors shadow-sm h-[45px] font-semibold text-sm active:scale-95 gap-2"
              >
                <Plus className="w-5 h-5 shrink-0" />
                <span>Thêm báo cáo</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {showForm ? (
          renderForm()
        ) : (
          <>
            {/* Search */}
            <div className="mb-6">
              <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2">
                Tìm báo cáo theo ngày / người trực
              </label>
              <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Tìm kiếm..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-emerald-500 outline-none shadow-sm transition-all"
                />
              </div>
            </div>

            {/* List */}
            {filteredRecords.length === 0 ? (
              <div className="text-center py-16 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm">
                <FileDown className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
                <p className="text-gray-500 dark:text-gray-400">Không tìm thấy báo cáo trực nào</p>
                {!searchTerm && <p className="text-sm text-gray-400 mt-1">Mặc định hiển thị 3 ngày gần nhất</p>}
              </div>
            ) : (
              <div className="space-y-4">
                <h2 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-3">
                  Danh sách báo cáo {searchTerm ? '' : '(3 ngày gần nhất)'}
                </h2>
                {filteredRecords.map((record) => (
                  <div 
                    key={record.id} 
                    onClick={() => setViewReportData(record)}
                    className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex items-center p-4 relative cursor-pointer hover:border-primary-300 dark:hover:border-primary-700 transition-colors"
                  >
                    {/* Primary left border indicator */}
                    <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-primary-500"></div>
                    
                    <div className="flex-1 pl-3">
                      <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-1">
                        Ngày {format(parseISO(record.date), 'dd/MM/yyyy')}
                      </h3>
                      <div className="text-gray-600 dark:text-gray-400 text-sm space-y-0.5">
                        <p>BS trực: {record.doctor}</p>
                        <p>ĐD trực: {record.nurses || '-'}</p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-2 ml-4">
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadPDF(record);
                        }}
                        disabled={isGeneratingPDF}
                        className="w-10 h-10 flex items-center justify-center bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl transition-colors"
                        title="Tải PDF"
                      >
                        <FileDown className="w-5 h-5" />
                      </button>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          setFormData(record);
                          setShowForm(true);
                        }}
                        className="w-10 h-10 flex items-center justify-center bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-600 dark:text-gray-300 rounded-xl transition-colors"
                        title="Sửa"
                      >
                        <Edit2 className="w-5 h-5" />
                      </button>
                      <button 
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteConfirm(record.id);
                        }}
                        className="w-10 h-10 flex items-center justify-center bg-red-50 hover:bg-red-100 dark:bg-red-900/30 dark:hover:bg-red-900/50 text-red-500 rounded-xl transition-colors"
                        title="Xóa"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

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
                Bạn có chắc muốn xoá báo cáo này? Hành động này không thể hoàn tác.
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

      {/* View Report Modal */}
      {renderView()}

      {/* Hidden PDF Template */}
      <div style={{ visibility: 'hidden', position: 'absolute', left: '-9999px', top: '0' }}>
        <div ref={pdfRef} className="pdf-content" style={{ width: '170mm', minHeight: 'auto', fontFamily: '"Times New Roman", Times, serif', backgroundColor: '#ffffff', color: '#000000', padding: '0 0 20mm 0', boxSizing: 'border-box' }}>
          <style>{`
            .pdf-content {
              box-sizing: border-box !important;
              width: 100% !important;
              display: block !important;
            }
            .pdf-content * {
              box-sizing: border-box !important;
              color: #000000 !important;
              border-color: #000000 !important;
              background-color: transparent !important;
              box-shadow: none !important;
              text-shadow: none !important;
              font-family: "Times New Roman", Times, serif !important;
            }
            .pdf-content .report-section {
              page-break-inside: auto !important;
              display: block !important;
              width: 100% !important;
              margin-bottom: 20px !important;
            }
            .pdf-content .report-section > .font-bold.uppercase {
              page-break-after: avoid !important;
              display: block !important;
            }
            .pdf-content h1, .pdf-content h3, .pdf-content .font-bold.uppercase {
              page-break-after: avoid !important;
            }
            .pdf-content table {
              page-break-inside: auto !important;
              width: 100% !important;
              border-collapse: collapse !important;
              table-layout: fixed !important;
              margin-bottom: 15px !important;
            }
            .pdf-content tr {
              page-break-inside: avoid !important;
            }
            .pdf-content .patient-item {
              page-break-inside: avoid !important;
            }
            .pdf-content .signature-section {
              page-break-inside: avoid !important;
              margin-top: 60px !important;
              padding-bottom: 40px !important;
              text-align: center !important;
              width: 100% !important;
              display: block !important;
            }
            .pdf-content .bg-white { background-color: #ffffff !important; }
            .pdf-content th, .pdf-content td {
              border: 1px solid #000000 !important;
              padding: 6px 4px !important;
              text-align: left !important;
              vertical-align: middle !important;
              font-size: 13px !important;
              word-wrap: break-word !important;
              overflow-wrap: break-word !important;
            }
            .pdf-content th {
              font-weight: bold !important;
              background-color: #f2f2f2 !important;
              text-align: center !important;
            }
            .pdf-content .text-center { text-align: center !important; }
            .pdf-content .font-bold { font-weight: bold !important; }
            .pdf-content .uppercase { text-transform: uppercase !important; }
            .pdf-content .mb-1 { margin-bottom: 2px !important; }
            .pdf-content .mb-2 { margin-bottom: 4px !important; }
            .pdf-content .mb-4 { margin-bottom: 8px !important; }
            .pdf-content .mb-6 { margin-bottom: 12px !important; }
            .pdf-content .mt-12 { margin-top: 48px !important; }
            .pdf-content .pl-4 { padding-left: 16px !important; }
            .pdf-content .pl-8 { padding-left: 32px !important; }
            .pdf-content .flex { display: flex !important; }
            .pdf-content .flex-1 { flex: 1 !important; }
            .pdf-content .w-full { width: 100% !important; }
            .pdf-content .w-6 { width: 24px !important; }
            .pdf-content .w-32 { width: 128px !important; }
            .pdf-content .w-48 { width: 192px !important; }
            .pdf-content .text-base { font-size: 14px !important; }
            .pdf-content .text-xl { font-size: 18px !important; }
            .pdf-content .text-2xl { font-size: 22px !important; }
            .pdf-content .leading-relaxed { line-height: 1.4 !important; }
          `}</style>
          {reportToPrint && (
            <>
              <div className="mb-6">
                <div className="font-bold text-base uppercase">BỆNH VIỆN HỮU NGHỊ ĐA KHOA NGHỆ AN-GIAI ĐOẠN 2</div>
                <div className="font-bold text-base uppercase">KHOA NỘI TỔNG HỢP</div>
              </div>

              <h1 className="text-center font-bold text-2xl uppercase mb-6">
                BÁO CÁO TRỰC NGÀY {format(parseISO(reportToPrint.date), 'dd/MM/yyyy')}
              </h1>

              <div className="space-y-2 text-[14px] leading-relaxed">
                {/* I */}
                <div className="report-section">
                  <div className="font-bold uppercase">I. THÀNH PHẦN TRỰC</div>
                  <div className="pl-8">
                    <div>Bác sĩ: <span className="ml-2">{reportToPrint.doctor}</span></div>
                    <div>Điều dưỡng: <span className="ml-2">{reportToPrint.nurses}</span></div>
                  </div>
                </div>

                {/* II */}
                <div className="report-section">
                  <div className="font-bold uppercase mb-4">II. TÌNH HÌNH KHOA</div>
                  <table>
                    <colgroup>
                      <col style={{ width: '16.6%' }} />
                      <col style={{ width: '16.6%' }} />
                      <col style={{ width: '16.6%' }} />
                      <col style={{ width: '16.6%' }} />
                      <col style={{ width: '16.6%' }} />
                      <col style={{ width: '16.6%' }} />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Cũ</th>
                        <th>Vào</th>
                        <th>Ra</th>
                        <th>Chuyển khoa</th>
                        <th>Chuyển viện</th>
                        <th>Còn</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="text-center">{reportToPrint.stats.old}</td>
                        <td className="text-center">{reportToPrint.stats.in}</td>
                        <td className="text-center">{reportToPrint.stats.out}</td>
                        <td className="text-center">{reportToPrint.stats.transferDept}</td>
                        <td className="text-center">{reportToPrint.stats.transferHosp}</td>
                        <td className="text-center">{reportToPrint.stats.remaining}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* III */}
                {reportToPrint.transferPatients.length > 0 && (
                  <div className="report-section">
                    <div className="font-bold uppercase mb-2">III. BỆNH CHUYỂN</div>
                    <table>
                      <colgroup>
                        <col style={{ width: '40px' }} />
                        <col style={{ width: '180px' }} />
                        <col style={{ width: '50px' }} />
                        <col style={{ width: '70px' }} />
                        <col />
                        <col style={{ width: '130px' }} />
                      </colgroup>
                      <thead>
                        <tr>
                          <th>STT</th>
                          <th>Họ tên</th>
                          <th>Tuổi</th>
                          <th>Phòng</th>
                          <th>Chẩn đoán</th>
                          <th>Chuyển đến</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportToPrint.transferPatients.map((p, i) => (
                          <tr key={p.id} className="patient-item">
                            <td className="text-center">{i + 1}</td>
                            <td className="uppercase font-bold">{p.name}</td>
                            <td className="text-center">{p.age}</td>
                            <td className="text-center">{p.room}</td>
                            <td>{p.diagnosis}</td>
                            <td>{p.transferTo}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* IV */}
                {reportToPrint.progressPatients.length > 0 && (
                  <div className="report-section">
                    <div className="font-bold uppercase mb-2">IV. BỆNH DIỄN BIẾN</div>
                    <table>
                      <colgroup>
                        <col style={{ width: '40px' }} />
                        <col style={{ width: '180px' }} />
                        <col style={{ width: '70px' }} />
                        <col />
                      </colgroup>
                      <thead>
                        <tr>
                          <th>STT</th>
                          <th>Họ tên</th>
                          <th>Phòng</th>
                          <th>Diễn biến</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportToPrint.progressPatients.map((p, i) => (
                          <tr key={p.id} className="patient-item">
                            <td className="text-center">{i + 1}</td>
                            <td className="uppercase font-bold">{p.name}</td>
                            <td className="text-center">{p.room}</td>
                            <td>
                              {p.events.map((e) => (
                                <div key={e.id} className="mb-1">
                                  <span className="font-bold">{e.time}:</span> {e.description}
                                </div>
                              ))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* V */}
                {reportToPrint.newPatients.length > 0 && (
                  <div className="report-section">
                    <div className="font-bold uppercase mb-2">V. BỆNH MỚI</div>
                    <table>
                      <colgroup>
                        <col style={{ width: '40px' }} />
                        <col style={{ width: '180px' }} />
                        <col style={{ width: '50px' }} />
                        <col style={{ width: '70px' }} />
                        <col />
                      </colgroup>
                      <thead>
                        <tr>
                          <th>STT</th>
                          <th>Họ tên</th>
                          <th>Tuổi</th>
                          <th>Phòng</th>
                          <th>Chẩn đoán</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportToPrint.newPatients.map((p, i) => (
                          <tr key={p.id} className="patient-item">
                            <td className="text-center">{i + 1}</td>
                            <td className="uppercase font-bold">{p.name}</td>
                            <td className="text-center">{p.age}</td>
                            <td className="text-center">{p.room}</td>
                            <td>{p.diagnosis}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* VI */}
                <div className="report-section">
                  <div className="font-bold uppercase">VI. CÁC VẤN ĐỀ KHÁC:</div>
                  <div className="pl-8 whitespace-pre-wrap">{reportToPrint.otherIssues}</div>
                </div>

                {/* VII */}
                <div className="signature-section">
                  <div className="font-bold uppercase">BÁC SĨ TRỰC KÝ TÊN</div>
                  <div style={{ height: '20px' }}></div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
