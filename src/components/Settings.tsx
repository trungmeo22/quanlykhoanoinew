import React, { useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useSettings, CustomField } from '../context/SettingsContext';
import { Moon, Sun, Palette, Building2, Plus, X, ListPlus, Edit2, Trash2, Monitor } from 'lucide-react';

export default function Settings() {
  const { themeColor, setThemeColor, themeMode, setThemeMode } = useTheme();
  const { departments, addDepartment, removeDepartment, updateDepartment, functionFields, addField, removeField, haMachines, ecgMachines, updateMachines, loading } = useSettings();

  const [newDept, setNewDept] = useState('');
  const [editingDept, setEditingDept] = useState<string | null>(null);
  const [editDeptName, setEditDeptName] = useState('');
  
  // Custom Field Form State
  const [selectedFunction, setSelectedFunction] = useState('hoichan');
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldType, setNewFieldType] = useState<'text' | 'number' | 'date' | 'textarea'>('text');
  const [newFieldRequired, setNewFieldRequired] = useState(false);

  // Machines state
  const [tempHaMachines, setTempHaMachines] = useState(haMachines.toString());
  const [tempEcgMachines, setTempEcgMachines] = useState(ecgMachines.toString());

  // Update temp states when context changes
  React.useEffect(() => {
    setTempHaMachines(haMachines.toString());
    setTempEcgMachines(ecgMachines.toString());
  }, [haMachines, ecgMachines]);

  const handleUpdateMachines = () => {
    const ha = parseInt(tempHaMachines) || 0;
    const ecg = parseInt(tempEcgMachines) || 0;
    updateMachines(ha, ecg);
  };

  const colors = [
    { id: 'blue', name: 'Xanh dương (Mặc định)', class: 'bg-blue-500' },
    { id: 'green', name: 'Xanh lá', class: 'bg-green-500' },
    { id: 'purple', name: 'Tím', class: 'bg-purple-500' },
    { id: 'orange', name: 'Cam', class: 'bg-orange-500' },
  ] as const;

  const FUNCTIONS = [
    { id: 'hoichan', name: 'Quản lý hội chẩn' },
    { id: 'ravien', name: 'Báo ra viện' },
    { id: 'dhst-moi', name: 'Báo DHST mới' },
    { id: 'dhst-ngay', name: 'Báo DHST hàng ngày' },
    { id: 'holter-ha', name: 'Holter HA' },
    { id: 'holter-ecg', name: 'Holter ECG' },
    { id: 'duonghuyet', name: 'Báo đường huyết' },
    { id: 'cls', name: 'Báo CLS trả sau' },
    { id: 'baocaotruc', name: 'Báo cáo trực' },
    { id: 'congviectuan', name: 'Báo công việc tuần' },
  ];

  const handleAddDept = (e: React.FormEvent) => {
    e.preventDefault();
    if (newDept.trim() && !loading) {
      addDepartment(newDept.trim());
      setNewDept('');
    }
  };

  const handleUpdateDept = (oldDept: string) => {
    if (editDeptName.trim() && editDeptName !== oldDept && !loading) {
      updateDepartment(oldDept, editDeptName.trim());
      setEditingDept(null);
    } else {
      setEditingDept(null);
    }
  };

  const handleAddField = (e: React.FormEvent) => {
    e.preventDefault();
    if (newFieldName.trim()) {
      addField(selectedFunction, {
        id: Date.now().toString(),
        name: newFieldName.trim(),
        type: newFieldType,
        required: newFieldRequired
      });
      setNewFieldName('');
      setNewFieldType('text');
      setNewFieldRequired(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-500 pb-20">
      <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">Cài Đặt Hệ Thống</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-8">
          {/* Theme Mode */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
              {themeMode === 'light' ? <Sun className="w-5 h-5 mr-2" /> : <Moon className="w-5 h-5 mr-2" />}
              Chế độ hiển thị
            </h3>
            <div className="flex space-x-4">
              <button
                onClick={() => setThemeMode('light')}
                className={`flex-1 py-3 px-4 rounded-xl border-2 flex items-center justify-center transition-all ${
                  themeMode === 'light' 
                    ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400' 
                    : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                }`}
              >
                <Sun className="w-5 h-5 mr-2" /> Sáng
              </button>
              <button
                onClick={() => setThemeMode('dark')}
                className={`flex-1 py-3 px-4 rounded-xl border-2 flex items-center justify-center transition-all ${
                  themeMode === 'dark' 
                    ? 'border-primary-500 bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-400' 
                    : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                }`}
              >
                <Moon className="w-5 h-5 mr-2" /> Tối
              </button>
            </div>
          </div>

          {/* Theme Color */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
              <Palette className="w-5 h-5 mr-2" />
              Màu chủ đạo
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {colors.map((color) => (
                <button
                  key={color.id}
                  onClick={() => setThemeColor(color.id)}
                  className={`flex flex-col items-center p-4 rounded-xl border-2 transition-all ${
                    themeColor === color.id
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                      : 'border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-full ${color.class} mb-2 shadow-sm`} />
                  <span className={`text-sm font-medium ${
                    themeColor === color.id ? 'text-primary-700 dark:text-primary-400' : 'text-gray-600 dark:text-gray-400'
                  }`}>
                    {color.name}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Department Management */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
              <Building2 className="w-5 h-5 mr-2" />
              Quản lý Khoa
            </h3>
            
            <form onSubmit={handleAddDept} className="flex gap-2 mb-4">
              <input
                type="text"
                value={newDept}
                onChange={(e) => setNewDept(e.target.value)}
                placeholder="Nhập tên khoa mới..."
                className="flex-1 px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
              />
              <button
                type="submit"
                disabled={!newDept.trim()}
                className="px-4 py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-xl font-medium transition-colors flex items-center"
              >
                <Plus className="w-5 h-5" />
              </button>
            </form>

            <div className="space-y-2">
              {departments.map(dept => (
                <div key={dept} className="flex items-center justify-between bg-gray-50 dark:bg-gray-900/50 p-3 rounded-xl border border-gray-100 dark:border-gray-700">
                  {editingDept === dept ? (
                    <div className="flex-1 flex gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={editDeptName}
                        onChange={(e) => setEditDeptName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleUpdateDept(dept);
                          if (e.key === 'Escape') setEditingDept(null);
                        }}
                        className="flex-1 px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg outline-none dark:text-white text-sm"
                      />
                      <button
                        onClick={() => handleUpdateDept(dept)}
                        className="p-1.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 rounded-lg transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="text-sm font-medium text-gray-700 dark:text-gray-200">{dept}</span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setEditingDept(dept);
                            setEditDeptName(dept);
                          }}
                          className="p-1.5 text-gray-400 hover:text-primary-500 hover:bg-primary-50 dark:hover:bg-primary-900/30 rounded-lg transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => removeDepartment(dept)}
                          className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-8">
          {/* Machines Management */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
              <Monitor className="w-5 h-5 mr-2" />
              Quản lý máy Holter
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Số lượng Holter HA</label>
                <input
                  type="number"
                  value={tempHaMachines}
                  onChange={(e) => setTempHaMachines(e.target.value)}
                  min="0"
                  className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Số lượng Holter ECG</label>
                <input
                  type="number"
                  value={tempEcgMachines}
                  onChange={(e) => setTempEcgMachines(e.target.value)}
                  min="0"
                  className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={handleUpdateMachines}
                className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors text-sm font-medium shadow-sm"
              >
                Cập nhật số máy
              </button>
            </div>
          </div>

          {/* Custom Fields Management */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
              <ListPlus className="w-5 h-5 mr-2" />
              Trường dữ liệu tùy chỉnh
            </h3>
            
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Chọn chức năng để cấu hình
              </label>
              <select
                value={selectedFunction}
                onChange={(e) => setSelectedFunction(e.target.value)}
                className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none dark:text-white"
              >
                {FUNCTIONS.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>

            <form onSubmit={handleAddField} className="space-y-4 mb-6 p-4 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-200 dark:border-gray-700">
              <h4 className="text-sm font-semibold text-gray-900 dark:text-white mb-3">Thêm trường mới</h4>
              
              <div>
                <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Tên trường</label>
                <input
                  type="text"
                  required
                  value={newFieldName}
                  onChange={(e) => setNewFieldName(e.target.value)}
                  placeholder="VD: Ghi chú thêm..."
                  className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none dark:text-white text-sm"
                />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">Loại dữ liệu</label>
                  <select
                    value={newFieldType}
                    onChange={(e) => setNewFieldType(e.target.value as any)}
                    className="w-full px-3 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none dark:text-white text-sm"
                  >
                    <option value="text">Văn bản ngắn</option>
                    <option value="textarea">Văn bản dài</option>
                    <option value="number">Số</option>
                    <option value="date">Ngày tháng</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="flex items-center cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newFieldRequired}
                      onChange={(e) => setNewFieldRequired(e.target.checked)}
                      className="w-4 h-4 text-primary-600 border-gray-300 rounded focus:ring-primary-500"
                    />
                    <span className="ml-2 text-sm text-gray-700 dark:text-gray-300">Bắt buộc nhập</span>
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={!newFieldName.trim()}
                className="w-full py-2 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-lg font-medium transition-colors flex items-center justify-center text-sm"
              >
                <Plus className="w-4 h-4 mr-2" />
                Thêm trường
              </button>
            </form>

            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                Các trường tùy chỉnh hiện tại
              </h4>
              
              {(!functionFields[selectedFunction] || functionFields[selectedFunction].length === 0) ? (
                <p className="text-sm text-gray-500 dark:text-gray-400 italic">
                  Chưa có trường tùy chỉnh nào cho chức năng này.
                </p>
              ) : (
                <div className="space-y-2">
                  {functionFields[selectedFunction].map(field => (
                    <div key={field.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
                      <div>
                        <div className="flex items-center">
                          <span className="font-medium text-gray-900 dark:text-white text-sm">{field.name}</span>
                          {field.required && <span className="ml-2 text-[10px] uppercase tracking-wider bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400 px-1.5 py-0.5 rounded">Bắt buộc</span>}
                        </div>
                        <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                          Loại: {field.type === 'text' ? 'Văn bản ngắn' : field.type === 'textarea' ? 'Văn bản dài' : field.type === 'number' ? 'Số' : 'Ngày tháng'}
                        </div>
                      </div>
                      <button
                        onClick={() => removeField(selectedFunction, field.id)}
                        className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-md transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
