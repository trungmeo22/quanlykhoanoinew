import React, { useMemo } from 'react';
import { BarChart2 } from 'lucide-react';
import { useHolter } from '../context/HolterContext';
import { format, addHours, parseISO } from 'date-fns';
import { HolterRecord } from '../types';

export default function HolterTracking() {
  const { haRecords, ecgRecords } = useHolter();

  const calculateStats = (records: HolterRecord[], totalMachines: number) => {
    const dangDeoRecords = records.filter(r => r.status === 'Đang lắp');
    const dangDeo = dangDeoRecords.length;
    const dangCho = records.filter(r => r.status === 'Chưa lắp').length;
    const mayTrong = Math.max(0, totalMachines - dangDeo);

    let khiNaoTrong = 'Sẵn sàng';
    if (dangDeo >= totalMachines) {
      const finishTimes = dangDeoRecords.map(r => addHours(parseISO(r.scheduledDate), 24));
      finishTimes.sort((a, b) => a.getTime() - b.getTime());
      if (finishTimes.length > 0) {
        khiNaoTrong = format(finishTimes[0], 'HH:mm dd/MM/yyyy');
      }
    }

    return { dangDeo, dangCho, mayTrong, khiNaoTrong };
  };

  const haStats = useMemo(() => calculateStats(haRecords, 1), [haRecords]);
  const ecgStats = useMemo(() => calculateStats(ecgRecords, 2), [ecgRecords]);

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
