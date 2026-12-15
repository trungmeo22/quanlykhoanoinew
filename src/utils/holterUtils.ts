import { addHours, addMinutes, format, parseISO } from 'date-fns';
import { HolterRecord } from '../types';

export const checkCollision = (
  newRecord: Partial<HolterRecord>,
  records: HolterRecord[],
  maxMachines: number,
  editingId: string | null
): HolterRecord[] => {
  if (!newRecord.scheduledDate) return [];
  const newStart = parseISO(newRecord.scheduledDate);
  if (isNaN(newStart.getTime())) return [];
  if (maxMachines <= 0) {
    return records.filter(
      (r) =>
        (r.status === 'Chưa lắp' || r.status === 'Đang lắp') &&
        r.id !== editingId
    );
  }
  const newEnd = addHours(newStart, 24);

  const relevantRecords = records.filter(
    (r) =>
      (r.status === 'Chưa lắp' || r.status === 'Đang lắp') &&
      r.id !== editingId
  );

  const events: { time: Date; type: 'start' | 'end'; record: HolterRecord | 'new' }[] = [];
  events.push({ time: newStart, type: 'start', record: 'new' });
  events.push({ time: newEnd, type: 'end', record: 'new' });

  relevantRecords.forEach((r) => {
    if (!r.scheduledDate) return;
    const start = parseISO(r.scheduledDate);
    if (isNaN(start.getTime())) return;
    const end = addHours(start, 24);
    if (newStart < end && newEnd > start) {
      events.push({ time: start, type: 'start', record: r });
      events.push({ time: end, type: 'end', record: r });
    }
  });

  events.sort((a, b) => {
    const diff = a.time.getTime() - b.time.getTime();
    if (diff !== 0) return diff;
    if (a.type === 'end' && b.type === 'start') return -1;
    if (a.type === 'start' && b.type === 'end') return 1;
    return 0;
  });

  let currentConcurrent = 0;
  const activeRecords = new Set<HolterRecord | 'new'>();
  const resultCollisionRecords = new Set<HolterRecord>();

  for (const event of events) {
    if (event.type === 'start') {
      currentConcurrent++;
      activeRecords.add(event.record);
      if (currentConcurrent > maxMachines && activeRecords.has('new')) {
        activeRecords.forEach((rec) => {
          if (rec !== 'new') resultCollisionRecords.add(rec);
        });
      }
    } else {
      currentConcurrent--;
      activeRecords.delete(event.record);
    }
  }

  return Array.from(resultCollisionRecords);
};

/**
 * Finds the earliest 24-hour slot >= `requestedDateStr` where concurrent
 * active/scheduled Holter machines stay strictly within `maxMachines`.
 */
export function findNearestAvailableHolterSlot(
  requestedDateStr: string,
  records: HolterRecord[],
  maxMachines: number,
  editingId: string | null
): Date | null {
  if (maxMachines <= 0 || !requestedDateStr) return null;
  const parsedRequested = parseISO(requestedDateStr);
  if (isNaN(parsedRequested.getTime())) return null;

  const relevantRecords = records.filter(
    (r) =>
      (r.status === 'Chưa lắp' || r.status === 'Đang lắp') &&
      r.id !== editingId
  );

  const candidateMs = new Set<number>([parsedRequested.getTime()]);
  relevantRecords.forEach((r) => {
    if (!r.scheduledDate) return;
    const s = parseISO(r.scheduledDate);
    if (isNaN(s.getTime())) return;
    const end = addHours(s, 24);
    // Align up to minute boundary if seconds are non-zero
    const normalizedEnd =
      end.getSeconds() > 0 || end.getMilliseconds() > 0
        ? new Date(
            end.getFullYear(),
            end.getMonth(),
            end.getDate(),
            end.getHours(),
            end.getMinutes() + 1,
            0,
            0
          )
        : end;
    if (normalizedEnd.getTime() > parsedRequested.getTime()) {
      candidateMs.add(normalizedEnd.getTime());
    }
  });

  const sortedCandidates = Array.from(candidateMs).sort((a, b) => a - b);

  for (const ms of sortedCandidates) {
    const candidate = new Date(ms);
    const formatted = format(candidate, "yyyy-MM-dd'T'HH:mm");
    const conflicts = checkCollision(
      { scheduledDate: formatted },
      records,
      maxMachines,
      editingId
    );
    if (conflicts.length === 0) {
      return candidate;
    }
  }

  return null;
}

/**
 * Checks if requesting a slot starting right now/past is blocked by machines still
 * physically marked 'Đang lắp' past their 24h window.
 */
export function getNowOverdueBlockingRecords(
  requestedDateStr: string,
  records: HolterRecord[],
  maxMachines: number,
  editingId: string | null,
  now: Date = new Date()
): HolterRecord[] {
  if (!requestedDateStr || maxMachines <= 0) return [];
  const requestedStart = parseISO(requestedDateStr);
  if (isNaN(requestedStart.getTime())) return [];
  if (requestedStart.getTime() > addMinutes(now, 1).getTime()) return [];

  const relevant = records.filter(
    (r) =>
      (r.status === 'Chưa lắp' || r.status === 'Đang lắp') &&
      r.id !== editingId
  );

  const occupiedNow = relevant.filter((r) => {
    if (r.status === 'Đang lắp') return true;
    const s = r.scheduledDate ? parseISO(r.scheduledDate) : null;
    if (!s || isNaN(s.getTime())) return false;
    return now >= s && now < addHours(s, 24);
  });

  if (occupiedNow.length < maxMachines) return [];

  return occupiedNow.filter((r) => {
    if (r.status !== 'Đang lắp') return false;
    const s = r.scheduledDate ? parseISO(r.scheduledDate) : null;
    if (!s || isNaN(s.getTime())) return true;
    return addHours(s, 24) <= now;
  });
}
