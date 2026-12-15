import React from 'react';
import { format } from 'date-fns';
import { Clock } from 'lucide-react';

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function parseTime24(value: string): { hour: string; minute: string } {
  const match = /^(\d{1,2}):(\d{1,2})/.exec((value || '').trim());
  if (!match) return { hour: '00', minute: '00' };
  const h = Math.min(23, Math.max(0, Number(match[1]) || 0));
  const m = Math.min(59, Math.max(0, Number(match[2]) || 0));
  return {
    hour: String(h).padStart(2, '0'),
    minute: String(m).padStart(2, '0'),
  };
}

interface Time24InputProps {
  value: string;
  onChange: (nextTime: string) => void;
  focusRef?: React.RefObject<HTMLSelectElement | null>;
  className?: string;
  compact?: boolean;
  highlighted?: boolean;
  ariaLabel?: string;
}

export function Time24Input({
  value,
  onChange,
  focusRef,
  className = '',
  compact = false,
  highlighted = false,
  ariaLabel = 'Giờ (24 giờ)',
}: Time24InputProps) {
  const { hour, minute } = parseTime24(value);

  return (
    <div
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-between rounded-xl border bg-slate-50 dark:bg-slate-950 font-mono text-slate-900 dark:text-slate-100 transition-colors focus-within:border-violet-500 ${
        highlighted
          ? 'border-violet-500 ring-2 ring-violet-500/20'
          : 'border-slate-200 dark:border-slate-700'
      } ${
        compact
          ? 'h-9 px-2 text-xs gap-0.5'
          : 'w-full h-9 sm:h-10 px-2.5 sm:px-3 text-xs sm:text-sm gap-1'
      } ${className}`}
    >
      <div className="flex items-center justify-center flex-1 min-w-0">
        <select
          ref={focusRef}
          aria-label="Giờ"
          value={hour}
          onChange={(e) => onChange(`${e.target.value}:${minute}`)}
          className="bg-transparent font-mono font-semibold text-center text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer appearance-none px-1 py-0.5 rounded hover:bg-slate-200/60 dark:hover:bg-slate-800/70"
        >
          {HOURS_24.map((h) => (
            <option key={h} value={h} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
              {h}
            </option>
          ))}
        </select>
        <span className="font-mono font-bold text-slate-400 dark:text-slate-500 select-none px-0.5">
          :
        </span>
        <select
          aria-label="Phút"
          value={minute}
          onChange={(e) => onChange(`${hour}:${e.target.value}`)}
          className="bg-transparent font-mono font-semibold text-center text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer appearance-none px-1 py-0.5 rounded hover:bg-slate-200/60 dark:hover:bg-slate-800/70"
        >
          {MINUTES_60.map((m) => (
            <option key={m} value={m} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
              {m}
            </option>
          ))}
        </select>
      </div>
      {!compact && (
        <Clock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0 pointer-events-none" />
      )}
    </div>
  );
}

interface DateTime24InputProps {
  value: string;
  onChange: (nextDateTime: string) => void;
  required?: boolean;
  className?: string;
}

export function DateTime24Input({
  value,
  onChange,
  required = false,
  className = '',
}: DateTime24InputProps) {
  const [rawDate, rawTime] = (value || '').split('T');
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(rawDate || '')
    ? rawDate
    : format(new Date(), 'yyyy-MM-dd');
  const { hour, minute } = parseTime24(rawTime || format(new Date(), 'HH:mm'));
  const timePart = `${hour}:${minute}`;

  return (
    <div className={`grid grid-cols-[minmax(0,1fr)_104px] sm:grid-cols-[minmax(0,1fr)_116px] items-center gap-2 w-full min-w-0 ${className}`}>
      <input
        type="date"
        required={required}
        value={datePart}
        onChange={(e) => onChange(`${e.target.value}T${timePart}`)}
        className="w-full min-w-0 max-w-full h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-xs sm:text-sm font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-violet-500"
      />
      <Time24Input
        value={timePart}
        onChange={(nextTime) => onChange(`${datePart}T${nextTime}`)}
        className="w-full min-w-0 bg-[#FAF8FF] border-[#E5E0F5]"
      />
    </div>
  );
}
