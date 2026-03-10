import React, { useState, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { AlertCircle, Plus, Save } from 'lucide-react';
import { useError } from '../context/ErrorContext';
import { ErrorReport } from '../types';
import { format, subDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth, parseISO } from 'date-fns';

export default function ErrorReportDashboard() {
  const { errorReports, addErrorReports } = useError();
  const [timeRange, setTimeRange] = useState<'Ngày' | 'Tuần' | 'Tháng'>('Ngày');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [newErrors, setNewErrors] = useState<Omit<ErrorReport, 'id' | 'created_at'>[]>([{ date: format(new Date(), 'yyyy-MM-dd'), error_description: '', error_group: 'Khác', responsibility: 'Khác' }]);

  const filteredErrors = useMemo(() => {
    const now = new Date();
    let startDate: Date;
    if (timeRange === 'Ngày') startDate = subDays(now, 7);
    else if (timeRange === 'Tuần') startDate = subDays(now, 30);
    else startDate = subDays(now, 365);
    return errorReports.filter(r => parseISO(r.date) >= startDate);
  }, [errorReports, timeRange]);

  const groupData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredErrors.forEach(e => {
      const key = e.error_group;
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [filteredErrors]);

  const respData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredErrors.forEach(e => {
      const key = e.responsibility;
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [filteredErrors]);

  const handleSave = () => {
    const reports: ErrorReport[] = newErrors.map(e => ({
      ...e,
      id: Math.random().toString(36).substr(2, 9),
      created_at: new Date().toISOString()
    }));
    addErrorReports(reports);
    setIsFormOpen(false);
    setNewErrors([{ date: format(new Date(), 'yyyy-MM-dd'), error_description: '', error_group: 'Khác', responsibility: 'Khác' }]);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col md:flex-row justify-between items-center gap-4">
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Báo cáo lỗi hồ sơ</h2>
        <div className="flex flex-wrap gap-2 justify-center">
          {['Ngày', 'Tuần', 'Tháng'].map(range => (
            <button key={range} onClick={() => setTimeRange(range as any)} className={`px-4 py-2 rounded-lg font-medium ${timeRange === range ? 'bg-primary-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300'}`}>
              {range}
            </button>
          ))}
        </div>
        <button onClick={() => setIsFormOpen(true)} className="px-6 py-3 bg-primary-600 text-white rounded-xl font-bold flex items-center gap-2">
          <Plus className="w-5 h-5" /> Báo cáo lỗi hàng ngày
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Thống kê nhóm lỗi</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={groupData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" />
              <YAxis />
              <Tooltip />
              <Bar dataKey="value" fill="#3b82f6" />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Trách nhiệm lỗi</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={respData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} fill="#8b5cf6" label>
                {respData.map((entry, index) => <Cell key={`cell-${index}`} fill={['#8b5cf6', '#10b981', '#f59e0b'][index % 3]} />)}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-4xl p-4 md:p-6 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold mb-4">Nhập lỗi hồ sơ</h2>
            {newErrors.map((err, idx) => (
              <div key={idx} className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-4 p-4 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <input type="date" value={err.date} onChange={e => setNewErrors(newErrors.map((n, i) => i === idx ? {...n, date: e.target.value} : n))} className="p-2 border rounded" />
                <input type="text" placeholder="Lỗi cụ thể" value={err.error_description} onChange={e => setNewErrors(newErrors.map((n, i) => i === idx ? {...n, error_description: e.target.value} : n))} className="p-2 border rounded" />
                <select value={err.error_group} onChange={e => setNewErrors(newErrors.map((n, i) => i === idx ? {...n, error_group: e.target.value as any} : n))} className="p-2 border rounded">
                  {['Vào viện', 'Hàng ngày', 'Ra viện', 'Khác'].map(g => <option key={g} value={g}>{g}</option>)}
                </select>
                <select value={err.responsibility} onChange={e => setNewErrors(newErrors.map((n, i) => i === idx ? {...n, responsibility: e.target.value as any} : n))} className="p-2 border rounded">
                  {['Bác sĩ', 'Điều dưỡng', 'Khác'].map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
            ))}
            <button onClick={() => setNewErrors([...newErrors, { date: format(new Date(), 'yyyy-MM-dd'), error_description: '', error_group: 'Khác', responsibility: 'Khác' }])} className="text-primary-600 font-bold mb-4">+ Thêm lỗi</button>
            <div className="flex justify-end gap-2">
              <button onClick={() => setIsFormOpen(false)} className="px-4 py-2 bg-gray-200 rounded">Hủy</button>
              <button onClick={handleSave} className="px-4 py-2 bg-primary-600 text-white rounded flex items-center gap-2"><Save className="w-4 h-4" /> Lưu báo cáo</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
