import React, { useEffect, useState } from 'react';
import { collection, addDoc, getDocs, query, where } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { initialDutyReports } from '../data/initialDutyReports';

export default function DataImporter() {
  const [status, setStatus] = useState<'idle' | 'importing' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (auth.currentUser && status === 'idle') {
      runImport();
    }
  }, [auth.currentUser]);

  const runImport = async () => {
    if (!auth.currentUser || status !== 'idle') return;

    // Check if we already ran this in this session to avoid loops
    if (sessionStorage.getItem('initial_import_done')) {
      setStatus('done');
      setMessage('Dữ liệu đã được import trong phiên làm việc này.');
      return;
    }

    setStatus('importing');
    setMessage('Đang kiểm tra dữ liệu hiện có...');

    try {
      let importedCount = 0;
      let dailyImportedCount = 0;

      // Import Detailed Duty Reports
      for (const report of initialDutyReports) {
        const q = query(collection(db, 'duty_reports'), where('date', '==', report.date));
        const querySnapshot = await getDocs(q);
        
        if (querySnapshot.empty) {
          await addDoc(collection(db, 'duty_reports'), report);
          importedCount++;
        }

        // Also import into daily_duty_reports for Productivity Dashboard
        const dq = query(collection(db, 'daily_duty_reports'), where('date', '==', report.date));
        const dSnapshot = await getDocs(dq);
        if (dSnapshot.empty) {
          await addDoc(collection(db, 'daily_duty_reports'), {
            date: report.date,
            patientIn: parseInt(report.stats.in) || 0,
            patientOut: parseInt(report.stats.out) || 0,
            patientRemaining: parseInt(report.stats.remaining) || 0
          });
          dailyImportedCount++;
        }
      }
      sessionStorage.setItem('initial_import_done', 'true');
      setStatus('done');
      setMessage(`Đã import ${importedCount} báo cáo chi tiết và ${dailyImportedCount} báo cáo năng suất.`);
    } catch (error) {
      console.error('Import error:', error);
      setStatus('error');
      setMessage('Có lỗi xảy ra khi import dữ liệu.');
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-[9999] bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-700 max-w-xs">
      <h3 className="text-sm font-bold mb-2">Data Importer</h3>
      <p className="text-xs mb-3 text-gray-500">{message || 'Sẵn sàng import 9 báo cáo trực.'}</p>
      {status === 'idle' && (
        <button 
          onClick={runImport}
          className="w-full py-2 bg-primary-600 text-white text-xs font-bold rounded-xl hover:bg-primary-700 transition-colors"
        >
          Bắt đầu Import
        </button>
      )}
      {status === 'importing' && (
        <div className="flex items-center justify-center py-2">
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600"></div>
        </div>
      )}
      {status === 'done' && (
        <button 
          onClick={() => setStatus('idle')}
          className="w-full py-2 bg-green-600 text-white text-xs font-bold rounded-xl"
        >
          Xong
        </button>
      )}
    </div>
  );
}
