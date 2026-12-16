import { BGRecord, DailyVitalSign, NewVitalSignRecord, PresentPatient } from '../types';
import { normalizeName } from './clinicalAlerts';
import { parseClinicalDateTime } from './shiftWindow';

/**
 * Computes 08:00:00.000 local time on the calendar day AFTER `dischargedAt`.
 * Discharged patients are removed from the active ward list once `now >= removeAt`.
 */
export function computeNextDay8AM(dischargedAt: Date | string): Date {
  const base =
    typeof dischargedAt === 'string' ? new Date(dischargedAt) : new Date(dischargedAt.getTime());
  const validBase = isNaN(base.getTime()) ? new Date() : base;
  return new Date(
    validBase.getFullYear(),
    validBase.getMonth(),
    validBase.getDate() + 1,
    8,
    0,
    0,
    0
  );
}

/**
 * Computes the exact local Date when a discharged/transferred patient should be removed
 * from `present_patients` based on their scheduled discharge/transfer time.
 */
export function computeDischargeRemoveAt(
  scheduledOrTransferAt?: string,
  fallbackDate?: Date
): Date {
  const parsed = scheduledOrTransferAt ? parseClinicalDateTime(scheduledOrTransferAt) : null;
  if (parsed && !isNaN(parsed.getTime())) {
    return parsed;
  }
  return fallbackDate ? new Date(fallbackDate.getTime()) : new Date();
}

/**
 * Returns true if a discharged patient has reached or passed their removal cutoff (`removeAt`).
 */
export function isPresentPatientExpired(
  patient: Pick<PresentPatient, 'status' | 'dischargedAt' | 'removeAt'>,
  now: Date = new Date()
): boolean {
  if (patient.status !== 'discharged') return false;
  const cutoff = patient.removeAt
    ? new Date(patient.removeAt)
    : patient.dischargedAt
      ? computeNextDay8AM(patient.dischargedAt)
      : null;
  if (!cutoff || isNaN(cutoff.getTime())) return false;
  return now.getTime() >= cutoff.getTime();
}

export function sortPresentPatients(list: PresentPatient[]): PresentPatient[] {
  return [...list].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'active' ? -1 : 1;
    }
    const aDt = parseClinicalDateTime(a.admittedAt || a.createdAt);
    const bDt = parseClinicalDateTime(b.admittedAt || b.createdAt);
    const aMs = aDt ? aDt.getTime() : Number.MAX_SAFE_INTEGER;
    const bMs = bDt ? bDt.getTime() : Number.MAX_SAFE_INTEGER;
    if (aMs !== bMs) return aMs - bMs;
    const roomCmp = (a.room || '').localeCompare(b.room || '', 'vi', { numeric: true });
    if (roomCmp !== 0) return roomCmp;
    return (a.patientName || '').localeCompare(b.patientName || '', 'vi');
  });
}

/**
 * Checks whether a specific `new_vs_records` row was the exact admission record
 * ticked/linked to a `PresentPatient`, preventing older same-name history records
 * from falsely matching.
 */
export function isNewVitalLinkedToPresent(
  record: NewVitalSignRecord,
  present: PresentPatient
): boolean {
  if (present.sourceNewVitalId) {
    return record.id === present.sourceNewVitalId;
  }
  if (normalizeName(record.patientName) !== normalizeName(present.patientName)) {
    return false;
  }
  if (!record.datetime || !present.admittedAt) {
    return false;
  }
  if (record.datetime === present.admittedAt) {
    return true;
  }
  const rDt = parseClinicalDateTime(record.datetime);
  const pDt = parseClinicalDateTime(present.admittedAt);
  if (!rDt || !pDt) return false;
  return rDt.getTime() === pDt.getTime();
}

function getPresentAdmissionMs(
  present: Pick<PresentPatient, 'admittedAt' | 'createdAt'>
): number | null {
  const dt = parseClinicalDateTime(present.admittedAt || present.createdAt);
  return dt ? dt.getTime() : null;
}

/**
 * Checks whether a daily vital sign record belongs to this specific `PresentPatient`
 * admission (preferring explicit `presentPatientId`, otherwise strictly requiring timestamp
 * at or after `admittedAt` so historical same-name admissions are excluded).
 */
export function doesDailyVitalBelongToPresent(
  v: DailyVitalSign,
  present: PresentPatient,
  hasDuplicateNameInPresent = false
): boolean {
  if (v.presentPatientId) {
    return v.presentPatientId === present.id;
  }
  if (normalizeName(v.patientName) !== normalizeName(present.patientName)) {
    return false;
  }
  if (hasDuplicateNameInPresent && v.room?.trim() && present.room?.trim()) {
    if (v.room.trim().toLowerCase() !== present.room.trim().toLowerCase()) {
      return false;
    }
  }
  const admitMs = getPresentAdmissionMs(present);
  const vRaw = v.timestamp || (v.date ? `${v.date}T${v.time || '00:00'}` : '');
  const vDt = parseClinicalDateTime(vRaw);
  if (admitMs === null || !vDt) return false;
  return vDt.getTime() >= admitMs;
}

/**
 * Checks whether a blood glucose record belongs to this specific `PresentPatient`
 * admission (preferring explicit `presentPatientId`, otherwise strictly requiring timestamp
 * at or after `admittedAt`).
 */
export function doesBgRecordBelongToPresent(
  rec: BGRecord,
  present: PresentPatient
): boolean {
  if (rec.presentPatientId) {
    return rec.presentPatientId === present.id;
  }
  const admitMs = getPresentAdmissionMs(present);
  const recRaw = rec.date ? `${rec.date}T${rec.time || '00:00'}` : '';
  const rDt = parseClinicalDateTime(recRaw);
  if (admitMs === null || !rDt) return false;
  return rDt.getTime() >= admitMs;
}
