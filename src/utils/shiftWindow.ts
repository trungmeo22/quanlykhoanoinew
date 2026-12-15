import { addDays, format, parseISO, subDays } from 'date-fns';

export interface ClinicalDayWindow {
  start: Date;
  end: Date;
  key: string;
  label: string;
}

/**
 * Clinical day runs from 07:00 to 07:00 the following morning.
 * Before 07:00, the active clinical day started at 07:00 yesterday.
 */
export function getClinicalDayWindow(now: Date = new Date()): ClinicalDayWindow {
  const start = new Date(now);
  start.setHours(7, 0, 0, 0);
  if (now.getHours() < 7) {
    start.setDate(start.getDate() - 1);
  }
  const end = addDays(start, 1);
  return {
    start,
    end,
    key: format(start, 'yyyy-MM-dd'),
    label: `07:00 ${format(start, 'dd/MM')} – 07:00 ${format(end, 'dd/MM')}`,
  };
}

export function parseClinicalDateTime(datetime?: string): Date | null {
  if (!datetime) return null;
  const parsed = parseISO(datetime);
  if (!isNaN(parsed.getTime())) return parsed;
  const fallback = new Date(datetime);
  return isNaN(fallback.getTime()) ? null : fallback;
}

export function isInClinicalDay(datetime?: string, now: Date = new Date()): boolean {
  const dt = parseClinicalDateTime(datetime);
  if (!dt) return false;
  const { start, end } = getClinicalDayWindow(now);
  const t = dt.getTime();
  return t >= start.getTime() && t < end.getTime();
}

export function isInClinicalDayForDate(datetime: string | undefined, dateStr: string): boolean {
  const dt = parseClinicalDateTime(datetime);
  const base = parseISO(dateStr);
  if (!dt || isNaN(base.getTime())) return false;
  const start = new Date(base);
  start.setHours(7, 0, 0, 0);
  const end = addDays(start, 1);
  const t = dt.getTime();
  return t >= start.getTime() && t < end.getTime();
}

export function getClinicalDayStartForDaysBack(daysBack: number, now: Date = new Date()): Date {
  const { start } = getClinicalDayWindow(now);
  return subDays(start, Math.max(0, daysBack - 1));
}

export function getClinicalDayKey(datetime?: string): string {
  const dt = parseClinicalDateTime(datetime);
  if (!dt) return 'Khác';
  const shiftDate = dt.getHours() < 7 ? subDays(dt, 1) : dt;
  return format(shiftDate, 'yyyy-MM-dd');
}

/**
 * Night duty shift within the active clinical day:
 * runs from 16:00 of the clinical day's start date to 07:00 the following morning.
 */
export function getDutyShiftWindow(now: Date = new Date()): { start: Date; end: Date } {
  const { start: clinicalStart, end } = getClinicalDayWindow(now);
  const start = new Date(clinicalStart);
  start.setHours(16, 0, 0, 0);
  return { start, end };
}

export function isInDutyShift(datetime?: string, now: Date = new Date()): boolean {
  const dt = parseClinicalDateTime(datetime);
  if (!dt) return false;
  const { start, end } = getDutyShiftWindow(now);
  const t = dt.getTime();
  return t >= start.getTime() && t < end.getTime();
}
