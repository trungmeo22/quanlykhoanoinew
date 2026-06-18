import React, { useState, useMemo } from 'react';
import { ComposedChart, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Line, PieChart, Pie, Cell } from 'recharts';
import { Users, UserMinus, Activity, AlertTriangle, Plus, Edit2, Settings, Trash2, Save, X, Calendar } from 'lucide-react';
import { useProductivity } from '../context/ProductivityContext';
import { useHolter } from '../context/HolterContext';
import { DailyStatisticsReport, HolterRecord } from '../types';
import { format, subDays, subWeeks, subMonths, startOfWeek, endOfWeek, startOfMonth, endOfMonth, isWithinInterval, parseISO, eachDayOfInterval } from 'date-fns';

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
  const { 
    dutyReports, 
    statsReports, 
    addStatsReport, 
    updateStatsReport, 
    deleteStatsReport, 
    targets, 
    setTargets, 
    avgTreatmentDays, 
    setAvgTreatmentDays 
  } = useProductivity();
  const { haRecords, ecgRecords } = useHolter();
  const [timeRange, setTimeRange] = useState<'Ngày' | 'Tuần' | 'Tháng'>('Ngày');
  const [isStatsFormOpen, setIsStatsFormOpen] = useState(false);
  const [editingStats, setEditingStats] = useState<DailyStatisticsReport | null>(null);
  const [isTargetsFormOpen, setIsTargetsFormOpen] = useState(false);
  const [isAvgDaysFormOpen, setIsAvgDaysFormOpen] = useState(false);
  const [visibleStatsCount, setVisibleStatsCount] = useState(3);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const [statsFormData, setStatsFormData] = useState<Partial<DailyStatisticsReport>>({
    date: format(new Date(), 'yyyy-MM-dd'),
    ultrasound: 0,
    holterHA: 0,
    holterECG: 0,
    emg: 0,
    respiratoryFunction: 0,
    jointInjection: 0
  });

  const filteredDutyReports = useMemo(() => {
    const now = new Date();
    let startDate: Date;
    if (timeRange === 'Ngày') startDate = subDays(now, 7);
    else if (timeRange === 'Tuần') startDate = subWeeks(now, 4);
    else startDate = subMonths(now, 6);

    return dutyReports.filter(r => parseISO(r.date) >= startDate);
  }, [dutyReports, timeRange]);

  const chartData = useMemo(() => {
    const now = new Date();
    const data: any[] = [];

    if (timeRange === 'Ngày') {
      for (let i = 6; i >= 0; i--) {
        const date = subDays(now, i);
        const dateStr = format(date, 'yyyy-MM-dd');
        const report = dutyReports.find(r => r.date === dateStr);
        data.push({
          name: format(date, 'dd/MM'),
          patientRemaining: report?.patientRemaining || 0,
          patientIn: report?.patientIn || 0,
          patientOut: report?.patientOut || 0,
        });
      }
    } else if (timeRange === 'Tuần') {
      for (let i = 3; i >= 0; i--) {
        const date = subWeeks(now, i);
        const start = startOfWeek(date);
        const end = endOfWeek(date);
        const label = `T${i === 0 ? ' này' : `-${i}`}`;
        const weekReports = dutyReports.filter(r => {
          const d = parseISO(r.date);
          return isWithinInterval(d, { start, end });
        });
        
        data.push({
          name: label,
          fullLabel: `Tuần ${format(start, 'dd/MM')} - ${format(end, 'dd/MM')}`,
          patientRemaining: weekReports.length > 0 ? Math.round(weekReports.reduce((sum, r) => sum + r.patientRemaining, 0) / weekReports.length) : 0,
          patientIn: weekReports.reduce((sum, r) => sum + r.patientIn, 0),
          patientOut: weekReports.reduce((sum, r) => sum + r.patientOut, 0),
        });
      }
    } else {
      for (let i = 5; i >= 0; i--) {
        const date = subMonths(now, i);
        const start = startOfMonth(date);
        const end = endOfMonth(date);
        const label = format(start, 'MM/yy');
        const monthReports = dutyReports.filter(r => {
          const d = parseISO(r.date);
          return isWithinInterval(d, { start, end });
        });

        data.push({
          name: label,
          patientRemaining: monthReports.length > 0 ? Math.round(monthReports.reduce((sum, r) => sum + r.patientRemaining, 0) / monthReports.length) : 0,
          patientIn: monthReports.reduce((sum, r) => sum + r.patientIn, 0),
          patientOut: monthReports.reduce((sum, r) => sum + r.patientOut, 0),
        });
      }
    }
    return data;
  }, [dutyReports, timeRange]);

  const clsProgressData = useMemo(() => {
    const now = new Date();
    const data = [];

    // Calculate for the last 6 months
    for (let i = 5; i >= 0; i--) {
      const monthDate = subMonths(now, i);
      const startOfM = startOfMonth(monthDate);
      const endOfM = endOfMonth(monthDate);
      const monthLabel = format(monthDate, 'MM/yy');

      const monthStats = statsReports.filter(r => {
        const d = parseISO(r.date);
        return isWithinInterval(d, { start: startOfM, end: endOfM });
      });
      
      const getHolterCountInMonth = (records: HolterRecord[]) => {
        return records.filter(r => {
          const d = parseISO(r.scheduledDate);
          return isWithinInterval(d, { start: startOfM, end: endOfM }) && 
                 (r.status === 'Đang lắp' || r.status === 'Đã tháo');
        }).length;
      };

      const totals = {
        ultrasound: monthStats.reduce((sum, r) => sum + (r.ultrasound || 0), 0),
        holterHA: getHolterCountInMonth(haRecords),
        holterECG: getHolterCountInMonth(ecgRecords),
        emg: monthStats.reduce((sum, r) => sum + (r.emg || 0), 0),
        respiratoryFunction: monthStats.reduce((sum, r) => sum + (r.respiratoryFunction || 0), 0),
        jointInjection: monthStats.reduce((sum, r) => sum + (r.jointInjection || 0), 0),
      };

      data.push({
        name: monthLabel,
        'Siêu âm': Math.min(100, Math.round((totals.ultrasound / (targets.ultrasound || 1)) * 100)),
        'Holter HA': Math.min(100, Math.round((totals.holterHA / (targets.holterHA || 1)) * 100)),
        'Holter ECG': Math.min(100, Math.round((totals.holterECG / (targets.holterECG || 1)) * 100)),
        'Điện cơ': Math.min(100, Math.round((totals.emg / (targets.emg || 1)) * 100)),
        'Đo CNHH': Math.min(100, Math.round((totals.respiratoryFunction / (targets.respiratoryFunction || 1)) * 100)),
        'Tiêm khớp': Math.min(100, Math.round((totals.jointInjection / (targets.jointInjection || 1)) * 100)),
      });
    }

    return data;
  }, [statsReports, targets, haRecords, ecgRecords]);

  const currentStats = useMemo(() => {
    const latest = dutyReports[dutyReports.length - 1];
    return {
      remaining: latest?.patientRemaining || 0,
      in: filteredDutyReports.reduce((sum, r) => sum + r.patientIn, 0),
      out: filteredDutyReports.reduce((sum, r) => sum + r.patientOut, 0),
    };
  }, [dutyReports, filteredDutyReports]);

  const handleStatsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingStats) {
      await updateStatsReport(editingStats.id, statsFormData);
    } else {
      await addStatsReport(statsFormData as Omit<DailyStatisticsReport, 'id'>);
    }
    setIsStatsFormOpen(false);
    setEditingStats(null);
    setStatsFormData({
      date: format(new Date(), 'yyyy-MM-dd'),
      ultrasound: 0,
      holterHA: 0,
      holterECG: 0,
      emg: 0,
      respiratoryFunction: 0,
      jointInjection: 0
    });
  };

  const handleEditStats = (report: DailyStatisticsReport) => {
    setEditingStats(report);
    setStatsFormData(report);
    setIsStatsFormOpen(true);
  };

  const getHolterCountForDate = (records: HolterRecord[], dateStr: string) => {
    return records.filter(r => {
      const recordDate = format(parseISO(r.scheduledDate), 'yyyy-MM-dd');
      return recordDate === dateStr && (r.status === 'Đang lắp' || r.status === 'Đã tháo');
    }).length;
  };

  // Auto-calculate Holter counts when date changes
  React.useEffect(() => {
    if (statsFormData.date) {
      const haCount = getHolterCountForDate(haRecords, statsFormData.date);
      const ecgCount = getHolterCountForDate(ecgRecords, statsFormData.date);
      setStatsFormData(prev => ({
        ...prev,
        holterHA: haCount,
        holterECG: ecgCount
      }));
    }
  }, [statsFormData.date, haRecords, ecgRecords]);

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

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <StatCard title="Bệnh nhân còn" value={currentStats.remaining} icon={Users} colorClass="bg-primary-500" />
        <StatCard title="Ngày ĐT TB" value={avgTreatmentDays} icon={Activity} colorClass="bg-primary-500" onClick={() => setIsAvgDaysFormOpen(true)} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Hoạt động bệnh nhân</h3>
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} />
              <YAxis axisLine={false} tickLine={false} />
              <Tooltip 
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                labelFormatter={(label, payload) => payload[0]?.payload?.fullLabel || label}
              />
              <Legend verticalAlign="top" align="right" iconType="circle" />
              <Bar dataKey="patientRemaining" name="Bệnh còn" fill="var(--primary-500)" radius={[4, 4, 0, 0]} />
              <Line type="monotone" dataKey="patientIn" name="Bệnh vào" stroke="#10b981" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
              <Line type="monotone" dataKey="patientOut" name="Bệnh ra" stroke="#f59e0b" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col items-center">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Công suất giường</h3>
          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie 
                data={[
                  { name: 'Còn', value: currentStats.remaining }, 
                  { name: 'Trống', value: Math.max(0, targets.bedTarget - currentStats.remaining) }
                ]} 
                dataKey="value" 
                nameKey="name" 
                cx="50%" 
                cy="50%" 
                innerRadius={60} 
                outerRadius={80} 
                fill="#8884d8"
              >
                <Cell fill="var(--primary-500)" />
                <Cell fill="#e5e7eb" />
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">
            {Math.round((currentStats.remaining / targets.bedTarget) * 100)}%
          </p>
          <p className="text-sm text-gray-500 mt-2">Dựa trên {currentStats.remaining}/{targets.bedTarget} giường</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Số lượt điều trị</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} />
              <YAxis axisLine={false} tickLine={false} />
              <Tooltip 
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                labelFormatter={(label, payload) => payload[0]?.payload?.fullLabel || label}
              />
              <Bar dataKey="patientIn" name="Tổng bệnh vào" fill="var(--primary-500)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 mb-4">Tiến độ chỉ tiêu CLS (%)</h3>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={clsProgressData}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
              <XAxis dataKey="name" axisLine={false} tickLine={false} />
              <YAxis axisLine={false} tickLine={false} domain={[0, 100]} />
              <Tooltip 
                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                formatter={(value: number) => [`${value}%`, '']}
              />
              <Legend verticalAlign="top" align="right" iconType="circle" />
              <Bar dataKey="Siêu âm" fill="var(--primary-600)" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Holter HA" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Holter ECG" fill="#f59e0b" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Điện cơ" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Đo CNHH" fill="#ef4444" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Tiêm khớp" fill="#06b6d4" radius={[4, 4, 0, 0]} />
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
              <th className="px-6 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {statsReports.slice().reverse().slice(0, visibleStatsCount).map((r) => (
              <tr key={r.id} className="bg-white border-b dark:bg-gray-800 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">{format(parseISO(r.date), 'dd/MM/yyyy')}</td>
                <td className="px-6 py-4">{getHolterCountForDate(haRecords, r.date)}</td>
                <td className="px-6 py-4">{getHolterCountForDate(ecgRecords, r.date)}</td>
                <td className="px-6 py-4">{r.ultrasound}</td>
                <td className="px-6 py-4">{r.emg}</td>
                <td className="px-6 py-4">{r.respiratoryFunction}</td>
                <td className="px-6 py-4">{r.jointInjection}</td>
                <td className="px-6 py-4 text-right space-x-2">
                  <button onClick={() => handleEditStats(r)} className="p-2 text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/30 rounded-lg transition-colors">
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button onClick={() => setDeleteConfirmId(r.id)} className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        
        {statsReports.length > visibleStatsCount && (
          <div className="mt-4 flex justify-center">
            <button 
              onClick={() => setVisibleStatsCount(prev => prev + 5)}
              className="px-6 py-2 text-sm font-bold text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-xl border border-primary-200 dark:border-primary-800 transition-colors"
            >
              Xem thêm
            </button>
          </div>
        )}
      </div>

      {isStatsFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg p-6">
            <h2 className="text-xl font-bold mb-6 text-gray-900 dark:text-white">
              {editingStats ? 'Sửa báo cáo số liệu' : 'Báo cáo số liệu hàng ngày'}
            </h2>
            <form onSubmit={handleStatsSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Thời gian</label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input 
                    type="date" 
                    value={statsFormData.date} 
                    onChange={e => setStatsFormData({...statsFormData, date: e.target.value})}
                    className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-primary-500 outline-none"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Siêu âm</label>
                  <input 
                    type="number" 
                    value={statsFormData.ultrasound} 
                    onChange={e => setStatsFormData({...statsFormData, ultrasound: parseInt(e.target.value) || 0})}
                    className="w-full p-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-primary-500 outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Điện cơ</label>
                  <input 
                    type="number" 
                    value={statsFormData.emg} 
                    onChange={e => setStatsFormData({...statsFormData, emg: parseInt(e.target.value) || 0})}
                    className="w-full p-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-primary-500 outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Holter HA (Tự động)</label>
                  <input 
                    type="number" 
                    value={statsFormData.holterHA} 
                    readOnly
                    className="w-full p-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 text-gray-500 cursor-not-allowed outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Holter ECG (Tự động)</label>
                  <input 
                    type="number" 
                    value={statsFormData.holterECG} 
                    readOnly
                    className="w-full p-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800 text-gray-500 cursor-not-allowed outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Đo CNHH</label>
                  <input 
                    type="number" 
                    value={statsFormData.respiratoryFunction} 
                    onChange={e => setStatsFormData({...statsFormData, respiratoryFunction: parseInt(e.target.value) || 0})}
                    className="w-full p-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-primary-500 outline-none" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Tiêm khớp</label>
                  <input 
                    type="number" 
                    value={statsFormData.jointInjection} 
                    onChange={e => setStatsFormData({...statsFormData, jointInjection: parseInt(e.target.value) || 0})}
                    className="w-full p-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 focus:ring-2 focus:ring-primary-500 outline-none" 
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-700">
                <button 
                  type="button" 
                  onClick={() => { setIsStatsFormOpen(false); setEditingStats(null); }} 
                  className="px-4 py-2 text-gray-600 dark:text-gray-400 font-medium hover:bg-gray-100 dark:hover:bg-gray-700 rounded-xl transition-colors"
                >
                  Hủy
                </button>
                <button 
                  type="submit" 
                  className="px-6 py-2 bg-primary-600 text-white rounded-xl font-bold hover:bg-primary-700 transition-colors flex items-center gap-2"
                >
                  <Save className="w-4 h-4" /> {editingStats ? 'Cập nhật' : 'Lưu báo cáo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isTargetsFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg p-6">
            <h2 className="text-xl font-bold mb-4">Chỉnh sửa mục tiêu</h2>
            <form onSubmit={(e) => { 
              e.preventDefault(); 
              const formData = new FormData(e.currentTarget);
              const newTargets = {
                ultrasound: parseInt(formData.get('ultrasound') as string) || 0,
                holterHA: parseInt(formData.get('holterHA') as string) || 0,
                holterECG: parseInt(formData.get('holterECG') as string) || 0,
                emg: parseInt(formData.get('emg') as string) || 0,
                respiratoryFunction: parseInt(formData.get('respiratoryFunction') as string) || 0,
                jointInjection: parseInt(formData.get('jointInjection') as string) || 0,
                bedTarget: parseInt(formData.get('bedTarget') as string) || 0,
              };
              setTargets(newTargets);
              setIsTargetsFormOpen(false); 
            }}>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Siêu âm (tháng)</label>
                  <input name="ultrasound" type="number" defaultValue={targets.ultrasound} className="w-full p-2 border rounded-xl dark:bg-gray-700 dark:border-gray-600" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Holter HA (tháng)</label>
                  <input name="holterHA" type="number" defaultValue={targets.holterHA} className="w-full p-2 border rounded-xl dark:bg-gray-700 dark:border-gray-600" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Holter ECG (tháng)</label>
                  <input name="holterECG" type="number" defaultValue={targets.holterECG} className="w-full p-2 border rounded-xl dark:bg-gray-700 dark:border-gray-600" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Điện cơ (tháng)</label>
                  <input name="emg" type="number" defaultValue={targets.emg} className="w-full p-2 border rounded-xl dark:bg-gray-700 dark:border-gray-600" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Đo CNHH (tháng)</label>
                  <input name="respiratoryFunction" type="number" defaultValue={targets.respiratoryFunction} className="w-full p-2 border rounded-xl dark:bg-gray-700 dark:border-gray-600" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Tiêm khớp (tháng)</label>
                  <input name="jointInjection" type="number" defaultValue={targets.jointInjection} className="w-full p-2 border rounded-xl dark:bg-gray-700 dark:border-gray-600" />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium mb-1">Số giường (ngày)</label>
                  <input name="bedTarget" type="number" defaultValue={targets.bedTarget} className="w-full p-2 border rounded-xl dark:bg-gray-700 dark:border-gray-600" />
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-6">
                <button type="button" onClick={() => setIsTargetsFormOpen(false)} className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-xl">Hủy</button>
                <button type="submit" className="px-6 py-2 bg-primary-600 text-white rounded-xl font-bold">Lưu mục tiêu</button>
              </div>
            </form>
          </div>
        </div>
      )}
      {isAvgDaysFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="text-xl font-bold mb-4">Số ngày điều trị TB</h2>
            <form onSubmit={(e) => { 
              e.preventDefault(); 
              const formData = new FormData(e.currentTarget);
              const val = parseFloat(formData.get('avgDays') as string) || 0;
              setAvgTreatmentDays(val);
              setIsAvgDaysFormOpen(false); 
            }}>
              <input 
                name="avgDays"
                type="number" 
                step="0.1"
                defaultValue={avgTreatmentDays} 
                className="w-full p-2 mb-4 border rounded dark:bg-gray-700 dark:border-gray-600 dark:text-white" 
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsAvgDaysFormOpen(false)} className="px-4 py-2 bg-gray-200 dark:bg-gray-700 dark:text-gray-200 rounded-xl">Hủy</button>
                <button type="submit" className="px-4 py-2 bg-primary-600 text-white rounded-xl font-bold">Lưu</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-sm overflow-hidden transform transition-all duration-200 scale-100 animate-in zoom-in-95">
            <div className="p-6 text-center">
              <div className="w-16 h-16 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-8 h-8" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Xác nhận xóa</h3>
              <p className="text-gray-500 dark:text-gray-400">Bạn có đồng ý xóa không?</p>
            </div>
            <div className="p-5 bg-gray-50 dark:bg-gray-800/50 flex gap-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 px-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-xl font-bold hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
              >
                Hủy
              </button>
              <button
                onClick={() => {
                  deleteStatsReport(deleteConfirmId);
                  setDeleteConfirmId(null);
                }}
                className="flex-1 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold transition-colors shadow-sm"
              >
                Đồng ý
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
