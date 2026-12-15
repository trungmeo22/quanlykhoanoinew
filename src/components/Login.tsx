import React, { useState } from 'react';
import { signInAnonymously } from 'firebase/auth';
import { Lock, ArrowRight, Sun, Moon } from 'lucide-react';
import { auth } from '../firebase';
import { useTheme } from '../context/ThemeContext';

export const APP_ACCESS_PASSWORD = '123';

interface LoginProps {
  onLogin: () => void;
}

export default function Login({ onLogin }: LoginProps) {
  const { theme, toggleTheme } = useTheme();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.trim() !== APP_ACCESS_PASSWORD) {
      setError('Mật khẩu truy cập không chính xác.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await signInAnonymously(auth);
      onLogin();
    } catch (err: any) {
      console.error('Login error:', err);
      if (err?.code === 'auth/admin-restricted-operation') {
        setError('Anonymous Authentication chưa được bật trên Firebase Console.');
      } else {
        setError('Không thể kết nối máy chủ dữ liệu. Vui lòng thử lại.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-gradient-to-br from-[#FAF9FE] via-[#F4F0FF] to-[#FDF2F8] dark:from-[#0A0B18] dark:via-[#111227] dark:to-[#191024] px-4 py-6">
      <div className="flex items-center justify-between max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-2.5">
          <img
            src="/app-logo-192.png"
            alt="Logo Khoa Nội Tổng Hợp"
            className="w-9 h-9 rounded-lg object-contain bg-white border border-emerald-200/80 dark:border-emerald-900/60 shadow-xs shrink-0"
          />
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Khoa Nội Tổng Hợp
          </span>
        </div>
        <button
          type="button"
          onClick={toggleTheme}
          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#E5E1F4] dark:border-[#242742] bg-white/90 dark:bg-[#13152A] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors"
          aria-label="Chuyển chế độ sáng tối"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      <div className="w-full max-w-sm mx-auto my-auto py-8">
        <div className="bg-white/95 dark:bg-[#121428] border border-[#E6E2F5] dark:border-[#242742] rounded-2xl p-6 sm:p-7 shadow-sm shadow-violet-950/5">
          <div className="flex flex-col items-center mb-5">
            <img
              src="/app-logo-512.png"
              alt="Logo Khoa Nội Tổng Hợp — BV Hữu Nghị Đa Khoa Nghệ An Giai Đoạn 2"
              className="w-32 h-32 rounded-2xl object-contain bg-white border border-emerald-100 dark:border-emerald-900/40 shadow-xs mb-3"
            />
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Đăng nhập hệ thống
            </h1>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="ward-password"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="ward-password"
                  type="password"
                  autoFocus
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Nhập mật khẩu..."
                  className="w-full h-11 pl-10 pr-4 rounded-xl border border-[#E5E1F4] dark:border-[#2B2E4A] bg-[#FAF9FE] dark:bg-[#0B0D1C] text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500 transition-colors"
                />
              </div>
            </div>

            {error && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{error}</p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 dark:from-violet-500 dark:to-indigo-500 dark:hover:from-violet-400 dark:hover:to-indigo-400 text-white text-sm font-semibold shadow-sm shadow-violet-600/20 transition-all disabled:opacity-50"
            >
              <span>{loading ? 'Đang kết nối...' : 'Đăng nhập'}</span>
              {!loading && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>

      <div className="h-4" />
    </div>
  );
}
