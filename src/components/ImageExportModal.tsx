import React, { useMemo, useState } from 'react';
import { Copy, Download, Share2, X, Check, Image as ImageIcon } from 'lucide-react';
import { GeneratedExportImage } from '../utils/dailyExportImage';
import { useToast } from '../context/ToastContext';

interface ImageExportModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  loading?: boolean;
  emptyMessage?: string;
  image: GeneratedExportImage | null;
  controls?: React.ReactNode;
  onClose: () => void;
}

export default function ImageExportModal({
  open,
  title,
  subtitle,
  loading = false,
  emptyMessage = 'Không có kết quả đo trong ngày đã chọn.',
  image,
  controls,
  onClose,
}: ImageExportModalProps) {
  const { showToast } = useToast();
  const [copied, setCopied] = useState(false);

  const canShareFile = useMemo(() => {
    if (typeof navigator === 'undefined' || !navigator.share || !navigator.canShare || !image) {
      return false;
    }
    try {
      const file = new File([image.blob], image.filename, { type: 'image/png' });
      return navigator.canShare({ files: [file] });
    } catch {
      return false;
    }
  }, [image]);

  if (!open) return null;

  const handleDownload = () => {
    if (!image) return;
    const link = document.createElement('a');
    link.download = image.filename;
    link.href = image.dataUrl;
    link.click();
    showToast('Đã tải ảnh danh sách kết quả.');
  };

  const handleCopy = async () => {
    if (!image) return;
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
        showToast('Trình duyệt không hỗ trợ sao chép ảnh trực tiếp. Hãy bấm Tải ảnh.', 'info');
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': image.blob })]);
      setCopied(true);
      showToast('Đã sao chép ảnh — dán trực tiếp vào nhóm chat!');
      window.setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Copy image error:', err);
      showToast('Không thể sao chép ảnh tự động. Hãy bấm Tải ảnh PNG.', 'info');
    }
  };

  const handleShare = async () => {
    if (!image) return;
    try {
      const file = new File([image.blob], image.filename, { type: 'image/png' });
      await navigator.share({
        files: [file],
        title,
      });
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.error('Share image error:', err);
        showToast('Không thể mở chia sẻ. Hãy bấm Tải ảnh PNG.', 'info');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div className="relative z-10 w-full sm:max-w-4xl max-h-[92dvh] bg-white dark:bg-[#111325] border border-[#EAE6F6] dark:border-[#242640] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#EAE6F6] dark:border-[#242640] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Controls Bar */}
        {controls && (
          <div className="px-4 sm:px-5 py-2.5 border-b border-[#EAE6F6] dark:border-[#242640] bg-[#FAF9FE] dark:bg-slate-950/40 flex flex-wrap items-center gap-2.5 shrink-0">
            {controls}
          </div>
        )}

        {/* Preview Canvas Frame */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5 bg-slate-100/80 dark:bg-[#0A0B18]">
          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
              Đang tạo ảnh kết quả...
            </div>
          ) : !image ? (
            <div className="py-16 text-center space-y-2">
              <ImageIcon className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto" />
              <p className="text-sm text-slate-500 dark:text-slate-400">{emptyMessage}</p>
            </div>
          ) : (
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white shadow-sm">
              <img
                src={image.dataUrl}
                alt={title}
                className="w-full h-auto block"
              />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-5 py-3 border-t border-[#EAE6F6] dark:border-[#242640] bg-white dark:bg-[#111325] flex flex-wrap items-center justify-end gap-2 shrink-0 pb-safe">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Đóng
          </button>

          {image && (
            <>
              <button
                type="button"
                onClick={handleCopy}
                className="h-10 px-3.5 rounded-xl border border-[#DFD8FA] dark:border-violet-800 bg-[#F4F1FF] dark:bg-violet-950/40 hover:bg-[#EAE3FF] dark:hover:bg-violet-950/60 text-violet-700 dark:text-violet-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Đã sao chép' : 'Sao chép ảnh'}</span>
              </button>

              {canShareFile && (
                <button
                  type="button"
                  onClick={handleShare}
                  className="h-10 px-3.5 rounded-xl border border-sky-200 dark:border-sky-800 bg-[#EEF5FF] dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-950/60 text-blue-700 dark:text-sky-300 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Chia sẻ</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownload}
                className="h-10 px-4 rounded-xl bg-violet-600 hover:bg-violet-700 dark:bg-violet-500 dark:hover:bg-violet-400 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Tải ảnh PNG</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
