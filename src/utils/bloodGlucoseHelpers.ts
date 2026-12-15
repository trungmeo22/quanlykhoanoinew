import { format, parseISO } from 'date-fns';
import { BGPatient, BGRecord } from '../types';

export type BGSlotId = '06:00' | '11:00' | '17:00' | '21:00';
export type BGAnySlot = BGSlotId | 'other';

export const BG_SLOTS: { id: BGSlotId; shortLabel: string; timeLabel: string; periodLabel: string }[] = [
  { id: '06:00', shortLabel: '06h', timeLabel: '06:00', periodLabel: 'sáng' },
  { id: '11:00', shortLabel: '11h', timeLabel: '11:00', periodLabel: 'trưa' },
  { id: '17:00', shortLabel: '17h', timeLabel: '17:00', periodLabel: 'chiều' },
  { id: '21:00', shortLabel: '21h', timeLabel: '21:00', periodLabel: 'tối' },
];

export type BGLevel = 'empty' | 'low' | 'target' | 'elevated' | 'high';

export function getBGLevel(val?: number | string): BGLevel {
  if (val === undefined || val === null || val === '') return 'empty';
  const n = Number(val);
  if (isNaN(n) || n <= 0) return 'empty';
  if (n < 3.9) return 'low';
  if (n < 9.0) return 'target';
  if (n < 12.0) return 'elevated';
  return 'high';
}

export function getBGLevelClasses(level: BGLevel): {
  pillBg: string;
  text: string;
  dotColor: string;
} {
  switch (level) {
    case 'low':
      return {
        pillBg: 'bg-red-50 dark:bg-red-950/50',
        text: 'text-red-700 dark:text-red-400',
        dotColor: '#dc2626',
      };
    case 'target':
      return {
        pillBg: 'bg-emerald-50 dark:bg-emerald-950/40',
        text: 'text-emerald-700 dark:text-emerald-400',
        dotColor: '#16a34a',
      };
    case 'elevated':
      return {
        pillBg: 'bg-amber-50 dark:bg-amber-950/45',
        text: 'text-amber-700 dark:text-amber-400',
        dotColor: '#d97706',
      };
    case 'high':
      return {
        pillBg: 'bg-red-50 dark:bg-red-950/50',
        text: 'text-red-600 dark:text-red-400',
        dotColor: '#dc2626',
      };
    default:
      return {
        pillBg: 'bg-transparent',
        text: 'text-slate-300 dark:text-slate-700',
        dotColor: '#94a3b8',
      };
  }
}

/**
 * Maps any HH:mm timestamp to one of the 4 clinical slots:
 * 00:00-08:59 -> 06:00, 09:00-14:59 -> 11:00, 15:00-19:59 -> 17:00, 20:00-23:59 -> 21:00
 */
export function mapTimeToSlot(time?: string): BGSlotId {
  if (!time) return '06:00';
  const hour = parseInt(time.split(':')[0], 10);
  if (isNaN(hour) || hour < 9) return '06:00';
  if (hour < 15) return '11:00';
  if (hour < 20) return '17:00';
  return '21:00';
}

export function mapRecordToSlot(record: BGRecord): BGAnySlot {
  if (record.slotType === 'other') return 'other';
  if (
    record.slotType === '06:00' ||
    record.slotType === '11:00' ||
    record.slotType === '17:00' ||
    record.slotType === '21:00'
  ) {
    return record.slotType;
  }
  return mapTimeToSlot(record.time);
}

export function formatInsulinCompact(record?: BGRecord): string {
  if (!record) return '';
  const type = (record.insulinType || '').trim();
  const hasDose = record.dose !== undefined && record.dose !== '' && Number(record.dose) > 0;
  if (!type && !hasDose) return '';
  if (type && hasDose) return `${type} ${record.dose}U`;
  if (type) return type;
  return `${record.dose}U`;
}

const WEEKDAY_FULL = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export function getVietnameseWeekday(dateStr: string): { full: string; short: string; ddmm: string } {
  const d = parseISO(dateStr);
  if (isNaN(d.getTime())) {
    return { full: '', short: '', ddmm: dateStr };
  }
  const day = d.getDay();
  return {
    full: WEEKDAY_FULL[day],
    short: WEEKDAY_SHORT[day],
    ddmm: format(d, 'dd/MM'),
  };
}

export interface DaySlotMatrixRow {
  date: string;
  ddmm: string;
  weekdayFull: string;
  weekdayShort: string;
  slots: Record<BGSlotId, BGRecord[]>;
  otherRecords: BGRecord[];
}

export function buildDayMatrix(records: BGRecord[]): DaySlotMatrixRow[] {
  const byDate = new Map<
    string,
    { slots: Record<BGSlotId, BGRecord[]>; otherRecords: BGRecord[] }
  >();

  records.forEach((r) => {
    if (!r.date) return;
    if (!byDate.has(r.date)) {
      byDate.set(r.date, {
        slots: { '06:00': [], '11:00': [], '17:00': [], '21:00': [] },
        otherRecords: [],
      });
    }
    const entry = byDate.get(r.date)!;
    const slot = mapRecordToSlot(r);
    if (slot === 'other') {
      entry.otherRecords.push(r);
    } else {
      entry.slots[slot].push(r);
    }
  });

  // Sort records inside each cell chronologically
  byDate.forEach((entry) => {
    BG_SLOTS.forEach(({ id }) => {
      entry.slots[id].sort((a, b) => (a.time || '').localeCompare(b.time || ''));
    });
    entry.otherRecords.sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  });

  return Array.from(byDate.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, entry]) => {
      const wd = getVietnameseWeekday(date);
      return {
        date,
        ddmm: wd.ddmm,
        weekdayFull: wd.full,
        weekdayShort: wd.short,
        slots: entry.slots,
        otherRecords: entry.otherRecords,
      };
    });
}

export interface InsulinAdjustment {
  id: string;
  date: string;
  ddmm: string;
  slotLabel: string;
  summary: string;
}

export function computeInsulinAdjustments(rowsDesc: DaySlotMatrixRow[]): InsulinAdjustment[] {
  const rowsAsc = [...rowsDesc].reverse();
  const adjustments: InsulinAdjustment[] = [];
  const prevBySlot: Partial<Record<BGSlotId, { type: string; dose: number }>> = {};

  rowsAsc.forEach((row) => {
    BG_SLOTS.forEach(({ id, periodLabel }) => {
      const recs = row.slots[id];
      if (!recs || recs.length === 0) return;
      const latestRec = recs[recs.length - 1];
      const curType = (latestRec.insulinType || '').trim();
      const curDose =
        latestRec.dose !== undefined && latestRec.dose !== '' ? Number(latestRec.dose) || 0 : 0;

      const prev = prevBySlot[id];
      if (prev) {
        const prevHas = prev.dose > 0 || prev.type !== '';
        const curHas = curDose > 0 || curType !== '';

        if (prevHas && !curHas) {
          adjustments.push({
            id: `${row.date}-${id}`,
            date: row.date,
            ddmm: row.ddmm,
            slotLabel: periodLabel,
            summary: `ngưng ${prev.type || 'insulin'} ${periodLabel}`,
          });
        } else if (!prevHas && curHas) {
          adjustments.push({
            id: `${row.date}-${id}`,
            date: row.date,
            ddmm: row.ddmm,
            slotLabel: periodLabel,
            summary: `thêm ${curType || 'insulin'} ${periodLabel} ${curDose > 0 ? `${curDose}U` : ''}`.trim(),
          });
        } else if (prevHas && curHas) {
          if (curType.toLowerCase() !== prev.type.toLowerCase()) {
            adjustments.push({
              id: `${row.date}-${id}`,
              date: row.date,
              ddmm: row.ddmm,
              slotLabel: periodLabel,
              summary: `đổi ${periodLabel}: ${prev.type || 'Insulin'} ${prev.dose}U → ${curType || 'Insulin'} ${curDose}U`,
            });
          } else if (curDose !== prev.dose) {
            const verb = curDose > prev.dose ? 'tăng' : 'giảm';
            adjustments.push({
              id: `${row.date}-${id}`,
              date: row.date,
              ddmm: row.ddmm,
              slotLabel: periodLabel,
              summary: `${verb} ${curType || 'insulin'} ${periodLabel} từ ${prev.dose}U ${curDose > prev.dose ? 'lên' : 'xuống'} ${curDose}U`,
            });
          }
        }
      }

      prevBySlot[id] = { type: curType, dose: curDose };
    });
  });

  return adjustments.reverse();
}

/**
 * Exports a crisp 2x Retina PNG table of the patient's multi-day blood glucose records.
 */
export function exportBloodGlucosePng(
  patient: BGPatient,
  rows: DaySlotMatrixRow[],
  rangeLabel: string
): boolean {
  try {
    const scale = 2;
    const width = 920;
    const padding = 32;
    const headerH = 84;
    const tableHeaderH = 42;
    const rowH = 62;
    const footerH = 48;
    const displayRows = rows.slice(0, 21);
    const height = padding * 2 + headerH + tableHeaderH + Math.max(1, displayRows.length) * rowH + footerH;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.scale(scale, scale);

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);

    // Title
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 22px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(`Diễn tiến đường huyết — ${patient.name}`, padding, padding + 24);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 13px "Plus Jakarta Sans", -apple-system, sans-serif';
    const metaParts = [
      patient.room ? `Phòng ${patient.room}` : '',
      patient.doctor ? `BS ${patient.doctor}` : '',
      rangeLabel,
    ].filter(Boolean);
    ctx.fillText(metaParts.join(' · '), padding, padding + 48);

    const tableX = padding;
    const tableY = padding + headerH;
    const tableW = width - padding * 2;
    const colDateW = 136;
    const colSlotW = (tableW - colDateW) / 4;

    // Outer border
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    const tableTotalH = tableHeaderH + Math.max(1, displayRows.length) * rowH;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(tableX, tableY, tableW, tableHeaderH);
    ctx.strokeRect(tableX, tableY, tableW, tableTotalH);

    // Column headers
    ctx.fillStyle = '#334155';
    ctx.font = '700 13px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Ngày', tableX + 16, tableY + 26);

    BG_SLOTS.forEach((slot, i) => {
      const cx = tableX + colDateW + i * colSlotW + colSlotW / 2;
      ctx.textAlign = 'center';
      ctx.fillText(slot.timeLabel, cx, tableY + 26);
    });

    // Rows
    displayRows.forEach((row, rIdx) => {
      const y = tableY + tableHeaderH + rIdx * rowH;
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(tableX, y);
      ctx.lineTo(tableX + tableW, y);
      ctx.stroke();

      // Date cell
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 14px "JetBrains Mono", monospace';
      ctx.fillText(row.ddmm, tableX + 16, y + 27);
      ctx.fillStyle = '#64748b';
      ctx.font = '500 12px "Plus Jakarta Sans", -apple-system, sans-serif';
      ctx.fillText(row.weekdayFull, tableX + 16, y + 46);

      // Slot cells
      BG_SLOTS.forEach((slot, sIdx) => {
        const cellX = tableX + colDateW + sIdx * colSlotW;
        const cx = cellX + colSlotW / 2;
        const recs = row.slots[slot.id];
        const rec = recs[recs.length - 1];

        ctx.strokeStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.moveTo(cellX, tableY + tableHeaderH);
        ctx.lineTo(cellX, tableY + tableTotalH);
        ctx.stroke();

        if (!rec) {
          ctx.textAlign = 'center';
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '500 14px "JetBrains Mono", monospace';
          ctx.fillText('—', cx, y + 36);
          return;
        }

        const level = getBGLevel(rec.testResult);
        const bgColor =
          level === 'target'
            ? '#ecfdf5'
            : level === 'elevated'
              ? '#fffbeb'
              : level === 'high' || level === 'low'
                ? '#fef2f2'
                : '#f8fafc';
        const fgColor =
          level === 'target'
            ? '#047857'
            : level === 'elevated'
              ? '#b45309'
              : level === 'high' || level === 'low'
                ? '#dc2626'
                : '#64748b';

        // Soft tinted value box
        const boxW = colSlotW - 24;
        const boxH = 26;
        ctx.fillStyle = bgColor;
        ctx.fillRect(cellX + 12, y + 9, boxW, boxH);

        ctx.textAlign = 'center';
        ctx.fillStyle = fgColor;
        ctx.font = '700 14px "JetBrains Mono", monospace';
        const valText =
          rec.testResult !== undefined && rec.testResult !== ''
            ? `${rec.testResult} mmol/L`
            : '—';
        ctx.fillText(valText, cx, y + 27);

        const insText = formatInsulinCompact(rec) || 'Không dùng';
        ctx.fillStyle = formatInsulinCompact(rec) ? '#334155' : '#94a3b8';
        ctx.font = '500 11.5px "Plus Jakarta Sans", -apple-system, sans-serif';
        ctx.fillText(insText, cx, y + 51);
      });
    });

    // Footer legend
    const footY = tableY + tableTotalH + 28;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#475569';
    ctx.font = '600 12px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText('Đường huyết (mmol/L):', padding, footY);

    const legends = [
      { color: '#16a34a', label: '3.9 – 8.9' },
      { color: '#d97706', label: '9.0 – 11.9' },
      { color: '#dc2626', label: '≥ 12.0 / < 3.9' },
    ];
    let lx = padding + 160;
    legends.forEach((leg) => {
      ctx.fillStyle = leg.color;
      ctx.beginPath();
      ctx.arc(lx, footY - 4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.font = '500 12px "JetBrains Mono", monospace';
      ctx.fillText(leg.label, lx + 11, footY);
      lx += 120;
    });

    const link = document.createElement('a');
    const safeName = (patient.name || 'benh_nhan').replace(/\s+/g, '_');
    link.download = `Duong_Huyet_${safeName}_${format(new Date(), 'ddMMyyyy')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    return true;
  } catch (err) {
    console.error('Export PNG failed:', err);
    return false;
  }
}
