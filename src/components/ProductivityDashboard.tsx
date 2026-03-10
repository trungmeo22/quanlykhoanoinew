import React, { useState, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line, PieChart, Pie, Cell } from 'recharts';
import { Users, UserMinus, Activity, AlertTriangle, Plus, Edit2, Settings } from 'lucide-react';
import { useProductivity } from '../context/ProductivityContext';
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, isWithinInterval, parseISO } from 'date-fns';

const StatCard = ({ title, value, icon: Icon, colorClass, onClick }: any) => (
  <div className="bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm border border-gray-100 dark:border-gray-700 flex items-center cursor-pointer" onClick={onClick}>
    <div className={`p-4 rounded-xl ${colorClass} mr-4`}>
      <Icon className="w-8 h-8 text-white" />
    </div>
    <div>
      <p className="text-sm font-medium text-gray-500 dark:text-gray-400">{title}</p>
      <p className="text-2xl font-bold text-gray-900 dark:text-white">{value}</p>
    </div>
  </div>
);

export default function ProductivityDashboard() {
  const { dutyReports, statsReports, targets, setTargets, avgTreatmentDays, setAvgTreatmentDays } = useProductivity();
  const [timeRange, setTimeRange] = useState<'Ngày' | 'Tuần' | 'Tháng'>('Ngày');
  const [isStatsFormOpen, setIsStatsFormOpen] = useState(false);
  const [isTargetsFormOpen, setIsTargetsFormOpen] = useState(false);
  const [isAvgDaysFormOpen, setIsAvgDaysFormOpen] = useState(false);

  const filteredDutyReports = useMemo(() => {
    const now = new Date();
    let startDate: Date;
    if (timeRange === 'Ngày') startDate = subDays(now, 7);
    else if (timeRange === 'Tuần') startDate = subDays(now, 30);
    else startDate = subDays(now, 365);

    return dutyReports.filter(r => parseISO(r.date) >= startDate);
  }, [dutyReports, timeRange]);

  const aggregatedData = useMemo(() => {
    return filteredDutyReports;
  }, [filteredDutyReports, timeRange]);

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard Năng Suất</h2>
        <div className="flex gap-2">
          {['Ngày', 'Tuần', 'Tháng'].map(range => (
            <button key={range} onClick={() => setTimeRange(range as any)} className={`px-4 py-2 rounded-lg font-medium ${timeRange === range ? 'bg-primary-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300'}`}>
              {range}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <button onClick={() => setIsStatsFormOpen(true)} className="px-6 py-3 bg-primary-600 text-white rounded-xl font-bold">Báo cáo số liệu hàng ngày</button>
        <button onClick={() => setIsTargetsFormOpen(true)} className="px-6 py-3 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-xl font-bold">Mục tiêu</button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Bệnh nhân còn" value={aggregatedData[aggregatedData.length - 1]?.patientRemaining || 0} icon={Users} colorClass="bg-blue-500" />
        <StatCard title="Bệnh nhân vào" value={aggregatedData.reduce((sum, r) => sum + r.patientIn, 0)} icon={Plus} colorClass="bg-emerald-500" />
        <StatCard title="Bệnh nhân ra" value={aggregatedData.reduce((sum, r) => sum + r.patientOut, 0)} icon={UserMinus} colorClass="bg-purple-500" />
        <StatCard title="Ngày ĐT TB" value={avgTreatmentDays} icon={Activity} colorClass="bg-orange-500" onClick={() => setIsAvgDaysFormOpen(true)} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Hoạt động bệnh nhân</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={aggregatedData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="patientRemaining" name="Bệnh còn" fill="#3b82f6" />
              <Line type="monotone" dataKey="patientIn" name="Bệnh vào" stroke="#10b981" />
              <Line type="monotone" dataKey="patientOut" name="Bệnh ra" stroke="#ef4444" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col items-center">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Công suất giường</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie data={[{ name: 'Còn', value: (aggregatedData[aggregatedData.length - 1]?.patientRemaining || 0) }, { name: 'Trống', value: 75 - (aggregatedData[aggregatedData.length - 1]?.patientRemaining || 0) }]} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={60} outerRadius={80} fill="#8884d8">
                <Cell fill="#3b82f6" />
                <Cell fill="#e5e7eb" />
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">
            {Math.round(((aggregatedData[aggregatedData.length - 1]?.patientRemaining || 0) / 75) * 100)}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Số lượt điều trị</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={aggregatedData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="patientIn" name="Tổng bệnh vào" fill="#10b981" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Tiến độ chỉ tiêu CLS</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={[{ name: 'Siêu âm', progress: 80 }, { name: 'Holter HA', progress: 50 }, { name: 'Holter ECG', progress: 70 }, { name: 'Điện cơ', progress: 60 }, { name: 'Đo CNHH', progress: 40 }, { name: 'Tiêm khớp', progress: 90 }]}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="progress" name="% đạt chỉ tiêu" fill="#8b5cf6" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Bảng cận lâm sàng hàng ngày</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left text-gray-500 dark:text-gray-400">
          <thead className="text-xs text-gray-700 uppercase bg-gray-50 dark:bg-gray-700 dark:text-gray-400">
            <tr>
              <th className="px-6 py-3">Ngày</th>
              <th className="px-6 py-3">Holter HA</th>
              <th className="px-6 py-3">Holter ECG</th>
              <th className="px-6 py-3">Siêu âm</th>
              <th className="px-6 py-3">Điện cơ</th>
              <th className="px-6 py-3">Đo CNHH</th>
              <th className="px-6 py-3">Tiêm khớp</th>
            </tr>
          </thead>
          <tbody>
            {statsReports.slice(-5).map((r) => (
              <tr key={r.id} className="bg-white border-b dark:bg-gray-800 dark:border-gray-700">
                <td className="px-6 py-4">{r.date}</td>
                <td className="px-6 py-4">-</td>
                <td className="px-6 py-4">-</td>
                <td className="px-6 py-4">{r.ultrasound}</td>
                <td className="px-6 py-4">{r.emg}</td>
                <td className="px-6 py-4">{r.respiratoryFunction}</td>
                <td className="px-6 py-4">{r.jointInjection}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {isStatsFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg p-6">
            <h2 className="text-xl font-bold mb-4">Báo cáo số liệu hàng ngày</h2>
            <form onSubmit={(e) => { e.preventDefault(); setIsStatsFormOpen(false); }}>
              <input type="number" placeholder="Siêu âm" className="w-full p-2 mb-2 border rounded" />
              <input type="number" placeholder="Điện cơ" className="w-full p-2 mb-2 border rounded" />
              <input type="number" placeholder="Đo CNHH" className="w-full p-2 mb-2 border rounded" />
              <input type="number" placeholder="Tiêm khớp" className="w-full p-2 mb-4 border rounded" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsStatsFormOpen(false)} className="px-4 py-2 bg-gray-200 rounded">Hủy</button>
                <button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded">Lưu</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isTargetsFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg p-6">
            <h2 className="text-xl font-bold mb-4">Chỉnh sửa mục tiêu</h2>
            <form onSubmit={(e) => { e.preventDefault(); setIsTargetsFormOpen(false); }}>
              {Object.entries(targets).map(([key, value]) => (
                <div key={key} className="mb-2">
                  <label className="block text-sm font-medium">{key}</label>
                  <input type="number" defaultValue={value} className="w-full p-2 border rounded" />
                </div>
              ))}
              <div className="flex justify-end gap-2 mt-4">
                <button type="button" onClick={() => setIsTargetsFormOpen(false)} className="px-4 py-2 bg-gray-200 rounded">Hủy</button>
                <button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded">Lưu</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isAvgDaysFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="text-xl font-bold mb-4">Số ngày điều trị TB</h2>
            <form onSubmit={(e) => { e.preventDefault(); setIsAvgDaysFormOpen(false); }}>
              <input type="number" defaultValue={avgTreatmentDays} className="w-full p-2 mb-4 border rounded" />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsAvgDaysFormOpen(false)} className="px-4 py-2 bg-gray-200 rounded">Hủy</button>
                <button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded">Lưu</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
