import React from 'react';
import { ChevronDown } from 'lucide-react';

interface LoadMoreDaysFooterProps {
  remainingItems: number;
  remainingDays: number;
  isExpanded: boolean;
  collapseLabel?: string;
  itemUnit?: string;
  onLoadMore: () => void;
  onCollapse: () => void;
}

export default function LoadMoreDaysFooter({
  remainingItems,
  remainingDays,
  isExpanded,
  collapseLabel = 'Thu gọn về 5 ngày gần nhất',
  itemUnit = 'mục',
  onLoadMore,
  onCollapse,
}: LoadMoreDaysFooterProps) {
  if (remainingItems <= 0 && !isExpanded) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
      {remainingItems > 0 && (
        <button
          type="button"
          onClick={onLoadMore}
          className="h-10 px-4 rounded-xl border border-[#DFD8FA] dark:border-violet-800/60 bg-[#F5F2FF] dark:bg-violet-950/30 hover:bg-[#ECE6FE] dark:hover:bg-violet-950/50 text-xs sm:text-sm font-semibold text-violet-700 dark:text-violet-300 inline-flex items-center gap-1.5 transition-colors"
        >
          <ChevronDown className="w-4 h-4" />
          <span>
            Xem thêm ({remainingItems} {itemUnit} · {remainingDays} ngày trước)
          </span>
        </button>
      )}
      {isExpanded && (
        <button
          type="button"
          onClick={onCollapse}
          className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-400 text-xs font-medium text-slate-600 dark:text-slate-300 transition-colors"
        >
          {collapseLabel}
        </button>
      )}
    </div>
  );
}
