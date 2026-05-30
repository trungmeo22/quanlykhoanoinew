import React, { useMemo } from 'react';
import { BarChart2 } from 'lucide-react';
import { useHolter } from '../context/HolterContext';
import { format, addHours, parseISO } from 'date-fns';
import { HolterRecord } from '../types';
import { useSettings } from '../context/SettingsContext';

export default function HolterTracking() {
  const { haRecords, ecgRecords } = useHolter();
  const { haMachines, ecgMachines } = useSettings();

  const calculateStats = (records: HolterRecord[], totalMachines: number) => {
    const relevantRecords = records.filter(r => r.status === 'Đang lắp' || r.status === 'Chưa lắp');
    const dangDeo = records.filter(r => r.status === 'Đang lắp').length;
    const dangCho = records.filter(r => r.status === 'Chưa lắp').length;
    
    const now = new Date();
    
    // Occupied machines:
    // 1. All machines currently worn (Đang lắp) regardless of schedule
    // 2. Scheduled machines whose time window is right now (Chưa lắp)
    const occupiedMachines = relevantRecords.filter(r => {
      if (r.status === 'Đang lắp') return true;
      const start = parseISO(r.scheduledDate);
      const end = addHours(start, 24);
      return now >= start && now < end;
    }).length;

    const mayTrong = Math.max(0, totalMachines - occupiedMachines);

    let khiNaoTrong = 'Sẵn sàng';
    
    if (mayTrong === 0) {
      const getEffectiveEnd = (r: HolterRecord) => {
        const start = parseISO(r.scheduledDate);
        const end = addHours(start, 24);
        if (r.status === 'Đang lắp' && end <= now) {
          return now; // If overdue, assume it's returned immediately
        }
        return end;
      };

      const isValidSlot = (S: Date) => {
        const E = addHours(S, 24);
        const checkPoints = new Set<number>();
        checkPoints.add(S.getTime());
        checkPoints.add(E.getTime());
        
        relevantRecords.forEach(r => {
          const rStart = parseISO(r.scheduledDate).getTime();
          const rEnd = getEffectiveEnd(r).getTime();
          if (rStart > S.getTime() && rStart < E.getTime()) checkPoints.add(rStart);
          if (rEnd > S.getTime() && rEnd < E.getTime()) checkPoints.add(rEnd);
        });

        for (const timeMs of Array.from(checkPoints)) {
          const t = new Date(timeMs);
          const activeCount = relevantRecords.filter(r => {
            const start = parseISO(r.scheduledDate);
            const end = getEffectiveEnd(r);
            return t >= start && t < end;
          }).length;
          
          if (activeCount >= totalMachines) return false;
        }
        return true;
      };

      const potentialStarts = relevantRecords
        .map(r => getEffectiveEnd(r))
        .filter(t => t >= now)
        .sort((a, b) => a.getTime() - b.getTime());

      let found = false;
      for (const S of [now, ...potentialStarts]) {
        if (isValidSlot(S)) {
          khiNaoTrong = format(S, 'HH:mm dd/MM/yyyy');
          found = true;
          break;
        }
      }
      if (!found) khiNaoTrong = 'Chưa xác định';
    }

    return { dangDeo, dangCho, mayTrong, khiNaoTrong };
  };

  const haStats = useMemo(() => calculateStats(haRecords, haMachines), [haRecords, haMachines]);
  const ecgStats = useMemo(() => calculateStats(ecgRecords, ecgMachines), [ecgRecords, ecgMachines]);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
      {/* Header */}
      <div className="p-3 flex items-center border-b border-gray-100 dark:border-gray-700">
        <BarChart2 className="w-5 h-5 text-primary-600 mr-2" />
        <h2 className="text-xl font-bold text-gray-900 dark:text-white">
          Tracking Holter
        </h2>
      </div>

      {/* Table */}
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 dark:border-gray-700">
              <th className="px-3 py-2 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase w-1/3 align-middle">
                Trạng<br/>thái
              </th>
              <th className="px-3 py-2 text-xs font-semibold text-primary-600 dark:text-primary-400 uppercase w-1/3 text-center align-middle">
                Holter<br/>Huyết áp
              </th>
              <th className="px-3 py-2 text-xs font-semibold text-primary-600 dark:text-primary-400 uppercase w-1/3 text-center align-middle">
                Holter ECG
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
            {/* Máy trống */}
            <tr className="bg-primary-50/30 dark:bg-primary-900/10">
              <td className="px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                Máy<br/>trống
              </td>
              <td className="px-3 py-2 text-center text-base font-bold text-gray-900 dark:text-white">
                {haStats.mayTrong}
              </td>
              <td className="px-3 py-2 text-center text-base font-bold text-gray-900 dark:text-white">
                {ecgStats.mayTrong}
              </td>
            </tr>
            
            {/* Đang đeo */}
            <tr>
              <td className="px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                Đang<br/>đeo
              </td>
              <td className="px-3 py-2 text-center text-sm text-gray-600 dark:text-gray-400">
                {haStats.dangDeo}
              </td>
              <td className="px-3 py-2 text-center text-sm text-gray-600 dark:text-gray-400">
                {ecgStats.dangDeo}
              </td>
            </tr>

            {/* Đang chờ */}
            <tr>
              <td className="px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                Đang<br/>chờ
              </td>
              <td className="px-3 py-2 text-center text-sm text-gray-600 dark:text-gray-400">
                {haStats.dangCho}
              </td>
              <td className="px-3 py-2 text-center text-sm text-gray-600 dark:text-gray-400">
                {ecgStats.dangCho}
              </td>
            </tr>

            {/* Khi nào trống */}
            <tr>
              <td className="px-3 py-2 text-sm font-medium text-gray-700 dark:text-gray-300">
                Khi nào<br/>trống
              </td>
              <td className="px-3 py-2 text-center text-sm font-semibold text-primary-600 dark:text-primary-400">
                {haStats.khiNaoTrong.includes(' ') ? (
                  <>
                    {haStats.khiNaoTrong.split(' ')[0]}<br/>
                    {haStats.khiNaoTrong.split(' ')[1]}
                  </>
                ) : (
                  <span className="text-primary-600 dark:text-primary-400">{haStats.khiNaoTrong}</span>
                )}
              </td>
              <td className="px-3 py-2 text-center text-sm font-semibold text-primary-600 dark:text-primary-400">
                {ecgStats.khiNaoTrong.includes(' ') ? (
                  <>
                    {ecgStats.khiNaoTrong.split(' ')[0]}<br/>
                    {ecgStats.khiNaoTrong.split(' ')[1]}
                  </>
                ) : (
                  <span className="text-primary-600 dark:text-primary-400">{ecgStats.khiNaoTrong}</span>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
