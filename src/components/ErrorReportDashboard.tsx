import React, { useState, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { AlertCircle, Plus, Save, Edit, Trash2, Search } from 'lucide-react';
import { useError } from '../context/ErrorContext';
import { ErrorReport } from '../types';
import { format, subDays, subWeeks, subMonths, startOfWeek, endOfWeek, startOfMonth, endOfMonth, parseISO, isWithinInterval } from 'date-fns';

export default function ErrorReportDashboard() {
  const { errorReports, addErrorReports, updateErrorReport, deleteErrorReport } = useError();
  const [timeRange, setTimeRange] = useState<'Ngày' | 'Tuần' | 'Tháng'>('Ngày');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<ErrorReport | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [newErrors, setNewErrors] = useState<Omit<ErrorReport, 'id' | 'created_at'>[]>([{ date: format(new Date(), 'yyyy-MM-dd'), error_description: '', error_group: 'Khác', responsibility: 'Khác' }]);

  const filteredErrors = useMemo(() => {
    const now = new Date();
    let startDate: Date;
    if (timeRange === 'Ngày') startDate = subDays(now, 7);
    else if (timeRange === 'Tuần') startDate = subWeeks(now, 4);
    else startDate = subMonths(now, 6);
    return errorReports.filter(r => parseISO(r.date) >= startDate);
  }, [errorReports, timeRange]);

  const chartData = useMemo(() => {
    const now = new Date();
    const data: any[] = [];
    const groups = ['Vào viện', 'Hàng ngày', 'Ra viện', 'Khác'];

    if (timeRange === 'Ngày') {
      for (let i = 6; i >= 0; i--) {
        const date = subDays(now, i);
        const dateStr = format(date, 'yyyy-MM-dd');
        const label = format(date, 'dd/MM');
        const item: any = { name: label };
        groups.forEach(g => {
          item[g] = errorReports.filter(r => r.date === dateStr && r.error_group === g).length;
        });
        data.push(item);
      }
    } else if (timeRange === 'Tuần') {
      for (let i = 3; i >= 0; i--) {
        const date = subWeeks(now, i);
        const start = startOfWeek(date);
        const end = endOfWeek(date);
        const label = `T${i === 0 ? ' này' : `-${i}`}`;
        const item: any = { name: label, fullLabel: `Tuần ${format(start, 'dd/MM')} - ${format(end, 'dd/MM')}` };
        groups.forEach(g => {
          item[g] = errorReports.filter(r => {
            const d = parseISO(r.date);
            return isWithinInterval(d, { start, end }) && r.error_group === g;
          }).length;
        });
        data.push(item);
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const date = subMonths(now, i);
        const start = startOfMonth(date);
        const end = endOfMonth(date);
        const label = format(start, 'MM/yy');
        const item: any = { name: label };
        groups.forEach(g => {
          item[g] = errorReports.filter(r => {
            const d = parseISO(r.date);
            return isWithinInterval(d, { start, end }) && r.error_group === g;
          }).length;
        });
        data.push(item);
      }
    }
    return data;
  }, [errorReports, timeRange]);

  const respData = useMemo(() => {
    const counts: Record<string, number> = {};
    filteredErrors.forEach(e => {
      const key = e.responsibility;
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [filteredErrors]);

  const handleSave = async () => {
    await addErrorReports(newErrors);
    setIsFormOpen(false);
    setNewErrors([{ date: format(new Date(), 'yyyy-MM-dd'), error_description: '', error_group: 'Khác', responsibility: 'Khác' }]);
  };

  const handleUpdate = async () => {
    if (editingReport) {
      const { id, created_at, ...data } = editingReport;
      await updateErrorReport(id, data);
      setEditingReport(null);
    }
  };

  const handleDelete = async () => {
    if (deleteConfirmId) {
      await deleteErrorReport(deleteConfirmId);
      setDeleteConfirmId(null);
    }
  };

  const tableData = useMemo(() => {
    return errorReports.filter(r => 
      r.error_description.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.error_group.toLowerCase().includes(searchTerm.toLowerCase()) ||
      r.responsibility.toLowerCase().includes(searchTerm.toLowerCase())
    );
  }, [errorReports, searchTerm]);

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
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Thống kê nhóm lỗi theo thời gian</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} />
              <YAxis axisLine={false} tickLine={false} />
              <Tooltip 
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                labelFormatter={(label, payload) => payload[0]?.payload?.fullLabel || label}
              />
              <Legend verticalAlign="top" align="right" iconType="circle" />
              <Bar dataKey="Vào viện" stackId="a" fill="var(--primary-600)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Hàng ngày" stackId="a" fill="var(--primary-500)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Ra viện" stackId="a" fill="var(--primary-400)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Khác" stackId="a" fill="var(--primary-300)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Trách nhiệm lỗi</h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie data={respData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} fill="var(--primary-600)" label>
                {respData.map((entry, index) => <Cell key={`cell-${index}`} fill={[`var(--primary-600)`, `var(--primary-500)`, `var(--primary-400)`][index % 3]} />)}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white">Danh sách lỗi đã nhập</h3>
          <div className="relative w-full md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Tìm kiếm lỗi..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-sm focus:ring-2 focus:ring-primary-500 outline-none"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-gray-50 dark:bg-gray-900/50">
              <tr>
                <th className="px-6 py-4 text-sm font-semibold text-gray-600 dark:text-gray-300">Ngày</th>
                <th className="px-6 py-4 text-sm font-semibold text-gray-600 dark:text-gray-300">Mô tả lỗi</th>
                <th className="px-6 py-4 text-sm font-semibold text-gray-600 dark:text-gray-300">Nhóm lỗi</th>
                <th className="px-6 py-4 text-sm font-semibold text-gray-600 dark:text-gray-300">Trách nhiệm</th>
                <th className="px-6 py-4 text-sm font-semibold text-gray-600 dark:text-gray-300 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {tableData.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-500 dark:text-gray-400">
                    Chưa có báo cáo lỗi nào
                  </td>
                </tr>
              ) : (
                tableData.map((report) => (
                  <tr key={report.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4 text-sm text-gray-700 dark:text-gray-300">
                      {format(parseISO(report.date), 'dd/MM/yyyy')}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900 dark:text-white font-medium">
                      {report.error_description}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <span className={`px-2 py-1 rounded-md text-xs font-medium ${
                        report.error_group === 'Vào viện' ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400' :
                        report.error_group === 'Hàng ngày' ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400' :
                        report.error_group === 'Ra viện' ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400' :
                        'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                      }`}>
                        {report.error_group}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <span className={`px-2 py-1 rounded-md text-xs font-medium ${
                        report.responsibility === 'Bác sĩ' ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400' :
                        report.responsibility === 'Điều dưỡng' ? 'bg-primary-100 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400' :
                        'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                      }`}>
                        {report.responsibility}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button 
                        onClick={() => setEditingReport(report)}
                        className="p-2 text-gray-400 hover:text-primary-600 dark:hover:text-primary-400 transition-colors"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button 
                        onClick={() => setDeleteConfirmId(report.id)}
                        className="p-2 text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      {editingReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg p-6">
            <h2 className="text-xl font-bold mb-6 text-gray-900 dark:text-white">Sửa báo cáo lỗi</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ngày</label>
                <input 
                  type="date" 
                  value={editingReport.date} 
                  onChange={e => setEditingReport({...editingReport, date: e.target.value})} 
                  className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-primary-500 outline-none" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Mô tả lỗi</label>
                <textarea 
                  value={editingReport.error_description} 
                  onChange={e => setEditingReport({...editingReport, error_description: e.target.value})} 
                  className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-primary-500 outline-none min-h-[100px]" 
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Nhóm lỗi</label>
                  <select 
                    value={editingReport.error_group} 
                    onChange={e => setEditingReport({...editingReport, error_group: e.target.value as any})} 
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-primary-500 outline-none"
                  >
                    {['Vào viện', 'Hàng ngày', 'Ra viện', 'Khác'].map(g => <option key={g} value={g}>{g}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Trách nhiệm</label>
                  <select 
                    value={editingReport.responsibility} 
                    onChange={e => setEditingReport({...editingReport, responsibility: e.target.value as any})} 
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-primary-500 outline-none"
                  >
                    {['Bác sĩ', 'Điều dưỡng', 'Khác'].map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-8">
              <button 
                onClick={() => setEditingReport(null)} 
                className="px-4 py-2 text-gray-600 dark:text-gray-400 font-medium hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors"
              >
                Hủy
              </button>
              <button 
                onClick={handleUpdate} 
                className="px-6 py-2 bg-primary-600 text-white rounded-xl font-bold hover:bg-primary-700 transition-colors flex items-center gap-2"
              >
                <Save className="w-4 h-4" /> Cập nhật
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="text-xl font-bold mb-2 text-gray-900 dark:text-white">Xác nhận xóa</h2>
            <p className="text-gray-600 dark:text-gray-400 mb-6">Bạn có chắc chắn muốn xóa báo cáo lỗi này không? Hành động này không thể hoàn tác.</p>
            <div className="flex justify-end gap-3">
              <button 
                onClick={() => setDeleteConfirmId(null)} 
                className="px-4 py-2 text-gray-600 dark:text-gray-400 font-medium hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors"
              >
                Hủy
              </button>
              <button 
                onClick={handleDelete} 
                className="px-6 py-2 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-colors"
              >
                Xóa
              </button>
            </div>
          </div>
        </div>
      )}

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
