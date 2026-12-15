import React, { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { UserPlus, Users, Search, ChevronDown, ChevronUp, Check } from 'lucide-react';
import { useWardData } from '../context/WardDataContext';
import { NewVitalSignRecord, PatientPrefill, PresentPatient } from '../types';

interface QuickPatientPickerProps {
  onSelect: (patient: PatientPrefill) => void;
  label?: string;
  compact?: boolean;
  source?: 'new' | 'present';
}

export function recordToPrefill(r: NewVitalSignRecord): PatientPrefill {
  let derivedAge = r.age || '';
  if (!derivedAge && r.birthYear) {
    const y = parseInt(r.birthYear, 10);
    const curY = new Date().getFullYear();
    if (!isNaN(y) && y >= 1900 && y <= curY) {
      derivedAge = String(curY - y);
    }
  }
  return {
    sourceId: r.id,
    patientName: r.patientName || '',
    room: r.room || '',
    birthYear: r.birthYear || '',
    age: derivedAge,
    doctor: r.doctor || '',
    diagnosis: r.diagnosis || '',
    phone: r.phone || '',
    bloodPressure: r.bloodPressure || '',
    pulse: r.pulse !== '' && r.pulse !== undefined ? String(r.pulse) : '',
    temperature: r.temperature !== '' && r.temperature !== undefined ? String(r.temperature) : '',
    spo2: r.spO2 !== '' && r.spO2 !== undefined ? String(r.spO2) : '',
    note: r.note || '',
    datetime: r.datetime,
  };
}

export function presentToPrefill(p: PresentPatient): PatientPrefill {
  let derivedAge = p.age || '';
  if (!derivedAge && p.birthYear) {
    const y = parseInt(p.birthYear, 10);
    const curY = new Date().getFullYear();
    if (!isNaN(y) && y >= 1900 && y <= curY) {
      derivedAge = String(curY - y);
    }
  }
  return {
    sourceId: p.id,
    patientName: p.patientName || '',
    room: p.room || '',
    birthYear: p.birthYear || '',
    age: derivedAge,
    doctor: p.doctor || '',
    diagnosis: p.diagnosis || '',
    note: p.note || '',
    datetime: p.admittedAt,
  };
}

interface PickerItem {
  id: string;
  patientName: string;
  room: string;
  birthYear?: string;
  age?: string;
  doctor?: string;
  diagnosis?: string;
  note?: string;
  datetime?: string;
  bloodPressure?: string;
  prefill: PatientPrefill;
}

export default function QuickPatientPicker({
  onSelect,
  label,
  source = 'new',
}: QuickPatientPickerProps) {
  const { newVitals, presentPatients } = useWardData();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const effectiveLabel =
    label || (source === 'present' ? 'Chọn từ bệnh nhân hiện diện' : 'Chọn bệnh nhân mới');

  const uniquePatients = useMemo<PickerItem[]>(() => {
    if (source === 'present') {
      return presentPatients
        .filter(
          (p) =>
            p.status === 'active' ||
            (p.status === 'discharged' &&
              p.disposition !== 'transfer_dept' &&
              p.disposition !== 'transfer_hosp')
        )
        .map((p) => ({
          id: p.id,
          patientName: p.patientName,
          room: p.room,
          birthYear: p.birthYear,
          age: p.age,
          doctor: p.doctor,
          diagnosis: p.diagnosis,
          note: p.note,
          datetime: p.admittedAt,
          prefill: presentToPrefill(p),
        }));
    }

    const seen = new Set<string>();
    const list: PickerItem[] = [];
    for (const r of newVitals) {
      const key = `${(r.patientName || '').trim().toLowerCase()}|${(r.room || '').trim().toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push({
          id: r.id,
          patientName: r.patientName,
          room: r.room,
          birthYear: r.birthYear,
          age: r.age,
          doctor: r.doctor,
          diagnosis: r.diagnosis,
          note: r.note,
          datetime: r.datetime,
          bloodPressure: r.bloodPressure,
          prefill: recordToPrefill(r),
        });
      }
    }
    return list;
  }, [source, newVitals, presentPatients]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = !q
      ? source === 'present'
        ? uniquePatients
        : uniquePatients.slice(0, 20)
      : uniquePatients.filter(
          (r) =>
            r.patientName?.toLowerCase().includes(q) ||
            r.room?.toLowerCase().includes(q) ||
            r.doctor?.toLowerCase().includes(q) ||
            r.diagnosis?.toLowerCase().includes(q) ||
            r.birthYear?.includes(q) ||
            r.note?.toLowerCase().includes(q)
        );
    return source === 'present' ? base : base.slice(0, 25);
  }, [uniquePatients, query, source]);

  const handlePick = (item: PickerItem) => {
    setSelectedId(item.id);
    onSelect(item.prefill);
    setOpen(false);
  };

  const formatTime = (dt?: string) => {
    if (!dt) return '';
    const parsed = parseISO(dt);
    return isNaN(parsed.getTime()) ? dt : format(parsed, 'HH:mm dd/MM');
  };

  return (
    <div className="rounded-xl border border-[#DFD8FA] dark:border-violet-900/60 bg-[#F3EEFF]/80 dark:bg-violet-950/25 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-[#ECE5FF] dark:hover:bg-violet-950/40"
      >
        <div className="flex items-center gap-2 min-w-0">
          {source === 'present' ? (
            <Users className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
          ) : (
            <UserPlus className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
          )}
          <span className="text-xs sm:text-sm font-semibold text-violet-950 dark:text-violet-200 truncate">
            {effectiveLabel}
          </span>
          <span className="font-mono text-xs text-violet-600/80 dark:text-violet-400/80 tabular-nums shrink-0">
            ({uniquePatients.length})
          </span>
        </div>
        <div className="flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-300 shrink-0 whitespace-nowrap">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-[#DFD8FA] dark:border-violet-900/50 bg-white dark:bg-slate-900 p-3 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm tên bệnh nhân, số phòng, bác sĩ..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#E5E0F5] dark:border-slate-700 bg-[#FAF8FF] dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500/25 focus:border-violet-500"
            />
          </div>

          {filtered.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center">
              {source === 'present'
                ? 'Không tìm thấy bệnh nhân hiện diện phù hợp.'
                : 'Không tìm thấy bệnh nhân mới phù hợp.'}
            </p>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => handlePick(r)}
                  className="w-full flex items-center justify-between gap-3 py-2.5 px-2 text-left hover:bg-[#FAF8FF] dark:hover:bg-slate-800/70 rounded-lg transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {r.patientName}
                      {r.birthYear ? (
                        <span className="font-normal text-slate-500 dark:text-slate-400 font-mono">
                          {' '}· {r.birthYear}
                        </span>
                      ) : r.age ? (
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          {' '}· {r.age}t
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                      <span>Phòng {r.room || '—'}</span>
                      {r.doctor ? <span> · BS {r.doctor}</span> : null}
                      {r.diagnosis ? <span> · {r.diagnosis}</span> : null}
                      {r.datetime ? <span> · {formatTime(r.datetime)}</span> : null}
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    {r.bloodPressure && (
                      <span className="hidden sm:inline font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                        HA {r.bloodPressure}
                      </span>
                    )}
                    {selectedId === r.id ? (
                      <Check className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                    ) : (
                      <span className="text-xs font-semibold text-violet-600 dark:text-violet-400 whitespace-nowrap">
                        Điền vào
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
