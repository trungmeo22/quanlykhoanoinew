import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Cài đặt ứng dụng về màn hình chính"
        className={
          compact
            ? 'h-8 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-950 transition-colors shrink-0'
            : 'min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'Cài app' : 'Cài đặt ứng dụng (PWA)'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Hướng dẫn cài ứng dụng trên iPhone / iPad"
          className={
            compact
              ? 'h-8 px-2.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-950 transition-colors shrink-0'
              : 'min-h-[40px] px-4 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 transition-colors'
          }
        >
          <Share className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? 'Cài app' : 'Cài đặt trên iPhone / iPad'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
            <div
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
              onClick={() => setShowIOSGuide(false)}
            />
            <div className="relative z-10 w-full sm:max-w-sm bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl p-5 space-y-3 pb-safe">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Cài ứng dụng lên màn hình chính
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Đóng"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="text-sm text-slate-600 dark:text-slate-300 space-y-2 list-decimal pl-5">
                <li>
                  Mở trang bằng trình duyệt <strong>Safari</strong> trên iPhone/iPad.
                </li>
                <li>
                  Nhấn biểu tượng <strong>Chia sẻ (Share)</strong> ở thanh dưới màn hình.
                </li>
                <li>
                  Cuộn xuống và chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong>.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-10 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
