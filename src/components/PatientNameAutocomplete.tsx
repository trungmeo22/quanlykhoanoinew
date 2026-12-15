import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Users } from 'lucide-react';
import { useWardData } from '../context/WardDataContext';
import { PatientPrefill, PresentPatient } from '../types';
import { presentToPrefill } from './QuickPatientPicker';

interface PatientNameAutocompleteProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSelectPatient: (patient: PatientPrefill) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  disableSuggestions?: boolean;
  openOnFocus?: boolean;
}

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

export default function PatientNameAutocomplete({
  value,
  onChange,
  onSelectPatient,
  placeholder = 'Nhập họ tên hoặc chọn BN hiện có...',
  required = false,
  className = '',
  autoFocus = false,
  disabled = false,
  disableSuggestions = false,
  openOnFocus = true,
}: PatientNameAutocompleteProps) {
  const { presentPatients } = useWardData();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState<{
    left: number;
    width: number;
    top?: number;
    bottom?: number;
    maxHeight: number;
  } | null>(null);

  const availablePatients = useMemo(() => {
    return presentPatients
      .filter(
        (p) =>
          p.status === 'active' ||
          (p.status === 'discharged' &&
            p.disposition !== 'transfer_dept' &&
            p.disposition !== 'transfer_hosp')
      )
      .slice()
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
        return (a.patientName || '').localeCompare(b.patientName || '', 'vi');
      });
  }, [presentPatients]);

  const filtered = useMemo(() => {
    const raw = value.trim();
    if (!raw) return availablePatients.slice(0, 30);
    const q = stripAccents(raw);
    return availablePatients
      .filter((p) => {
        const haystack = stripAccents(
          [p.patientName, p.room, p.doctor, p.birthYear, p.diagnosis].filter(Boolean).join(' ')
        );
        return haystack.includes(q);
      })
      .slice(0, 30);
  }, [availablePatients, value]);

  const updatePosition = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vh = window.visualViewport?.height || window.innerHeight;
    const vw = window.innerWidth;
    const spaceBelow = vh - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUpward = spaceBelow < 190 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(270, openUpward ? spaceAbove : spaceBelow));
    const desiredWidth = Math.min(Math.max(rect.width, 280), vw - 16);
    const left = Math.max(8, Math.min(rect.left, vw - desiredWidth - 8));

    setCoords(
      openUpward
        ? { left, width: desiredWidth, bottom: vh - rect.top + 4, maxHeight }
        : { left, width: desiredWidth, top: rect.bottom + 4, maxHeight }
    );
  }, []);

  useLayoutEffect(() => {
    if (!open || disableSuggestions) return;
    updatePosition();
  }, [open, disableSuggestions, updatePosition, filtered.length, value]);

  useEffect(() => {
    if (!open || disableSuggestions) return;
    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      vv?.removeEventListener('resize', handleReposition);
    };
  }, [open, disableSuggestions, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !inputRef.current?.contains(target) &&
        !dropdownRef.current?.contains(target)
      ) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [open]);

  const handlePick = (p: PresentPatient) => {
    onSelectPatient(presentToPrefill(p));
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disableSuggestions || !open) return;

    if (e.key === 'ArrowDown') {
      if (filtered.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (e.key === 'ArrowUp') {
      if (filtered.length === 0) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? filtered.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && activeIndex >= 0 && filtered[activeIndex]) {
      e.preventDefault();
      handlePick(filtered[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const normalizedVal = stripAccents(value.trim());

  const dropdownNode =
    open && !disableSuggestions && coords && availablePatients.length > 0
      ? createPortal(
          <div
            ref={dropdownRef}
            role="listbox"
            style={{
              position: 'fixed',
              left: coords.left,
              width: coords.width,
              top: coords.top,
              bottom: coords.bottom,
              maxHeight: coords.maxHeight,
              zIndex: 80,
            }}
            className="bg-white dark:bg-slate-900 border border-[#DFD8FA] dark:border-violet-800/70 rounded-xl shadow-xl shadow-slate-900/15 dark:shadow-black/50 flex flex-col overflow-hidden"
          >
            <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 bg-[#F7F4FF] dark:bg-slate-950/70 flex items-center justify-between gap-2 shrink-0 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-violet-800 dark:text-violet-300 truncate">
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>Gợi ý BN hiện có ({filtered.length})</span>
              </span>
              <span className="text-slate-400 dark:text-slate-500 whitespace-nowrap">
                Chọn để tự điền
              </span>
            </div>

            {filtered.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">
                Không trùng tên trong DS hiện có — giữ nguyên tên vừa nhập.
              </div>
            ) : (
              <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((p, idx) => {
                  const isActive = idx === activeIndex;
                  const isExactMatch =
                    Boolean(normalizedVal) &&
                    stripAccents((p.patientName || '').trim()) === normalizedVal;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="option"
                      aria-selected={isActive || isExactMatch}
                      onMouseDown={(e) => e.preventDefault()}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handlePick(p)}
                      className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                        isActive
                          ? 'bg-[#F3EEFF] dark:bg-violet-950/60'
                          : 'hover:bg-[#FAF8FF] dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-1.5">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {p.patientName}
                          </span>
                          {(p.birthYear || p.age) && (
                            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              · {p.birthYear || `${p.age}t`}
                            </span>
                          )}
                          {p.status === 'discharged' && (
                            <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                              · Chờ ra viện
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                          <span>Phòng {p.room || '—'}</span>
                          {p.doctor ? <span> · BS {p.doctor}</span> : null}
                          {p.diagnosis ? <span> · {p.diagnosis}</span> : null}
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-semibold text-violet-600 dark:text-violet-400 whitespace-nowrap inline-flex items-center gap-1">
                        {isExactMatch ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          'Chọn'
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <input
        ref={inputRef}
        type="text"
        required={required}
        disabled={disabled}
        autoFocus={autoFocus}
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        value={value}
        placeholder={placeholder}
        onFocus={() => {
          if (!disableSuggestions && openOnFocus && availablePatients.length > 0) {
            setOpen(true);
            setActiveIndex(-1);
          }
        }}
        onBlur={() => {
          setOpen(false);
          setActiveIndex(-1);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          if (!disableSuggestions && availablePatients.length > 0) {
            setOpen(true);
            setActiveIndex(-1);
          }
        }}
        onKeyDown={handleKeyDown}
        className={className}
      />
      {dropdownNode}
    </>
  );
}
