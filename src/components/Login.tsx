import React, { useState } from 'react';
import { Stethoscope, Lock, LogIn } from 'lucide-react';
import { signInAnonymously } from 'firebase/auth';
import { auth } from '../firebase';

interface LoginProps {
  onLogin: () => void;
}

export default function Login({ onLogin }: LoginProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== 'khoanoitonghop') {
      setError('Mật khẩu không chính xác');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await signInAnonymously(auth);
      onLogin();
    } catch (err: any) {
      console.error("Login error:", err);
      if (err.code === 'auth/admin-restricted-operation') {
        setError('Lỗi: Anonymous Authentication chưa được bật trong Firebase Console. Vui lòng bật nó trong phần Authentication > Sign-in method.');
      } else {
        setError('Đăng nhập thất bại. Vui lòng thử lại.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 p-4">
      <div className="max-w-md w-full bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 space-y-6">
        <div className="text-center">
          <div className="mx-auto h-16 w-16 bg-blue-100 dark:bg-blue-900 rounded-full flex items-center justify-center mb-4">
            <Stethoscope className="h-8 w-8 text-blue-600 dark:text-blue-400" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Hệ Thống Quản Lý</h1>
          <p className="text-gray-500 dark:text-gray-400 mt-2">Khoa Nội Bệnh Viện</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4 pt-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Mật khẩu truy cập
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu..."
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-sm text-sm font-medium transition-colors disabled:opacity-50"
          >
            <LogIn className="w-5 h-5" />
            {loading ? 'Đang kết nối...' : 'Đăng nhập'}
          </button>
          
          {error && <p className="text-center text-sm text-red-600 dark:text-red-400">{error}</p>}
        </form>
      </div>
    </div>
  );
}
