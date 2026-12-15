import {
  DutyReport,
  NewPatient,
  NewVitalSignRecord,
  PresentPatient,
  TransferPatient,
} from '../types';

function normalizeText(value?: string): string {
  return (value || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function mapVitalRecordToDutyNewPatient(
  record: NewVitalSignRecord,
  fallbackIndex = 0
): NewPatient {
  const by = record.birthYear?.trim() || record.age?.trim() || '';
  return {
    id: record.id || `${Date.now()}-${fallbackIndex}`,
    sourceId: record.id || '',
    name: (record.patientName || '').trim(),
    birthYear: by,
    age: by,
    room: (record.room || '').trim(),
    diagnosis: (record.diagnosis || '').trim(),
  };
}

function findMatchingPatientIndex(
  existingList: NewPatient[],
  record: NewVitalSignRecord
): number {
  const recId = (record.id || '').trim();
  if (recId) {
    const byId = existingList.findIndex(
      (np) =>
        np.sourceId === recId ||
        np.id === recId ||
        (typeof np.id === 'string' && np.id.startsWith(`${recId}-`))
    );
    if (byId >= 0) return byId;
  }

  const recName = normalizeText(record.patientName);
  if (!recName) return -1;

  const recBirth = normalizeText(record.birthYear || record.age);
  return existingList.findIndex((np) => {
    if (normalizeText(np.name) !== recName) return false;
    const npBirth = normalizeText(np.birthYear || np.age);
    if (recBirth && npBirth && recBirth !== npBirth) return false;
    return true;
  });
}

function sanitizeNewPatient(np: NewPatient): NewPatient {
  const clean: NewPatient = {
    id: np.id || Date.now().toString(),
    name: np.name || '',
    age: np.age || '',
    birthYear: np.birthYear ?? np.age ?? '',
    room: np.room || '',
    diagnosis: np.diagnosis || '',
  };
  if (np.sourceId) {
    clean.sourceId = np.sourceId;
  }
  return clean;
}

/**
 * Merges a newly saved/updated NewVitalSignRecord into an existing DutyReport
 * without overwriting any manually entered fields or manually added rows.
 */
export function mergeNewVitalIntoDutyReport(
  report: DutyReport,
  record: NewVitalSignRecord
): {
  changed: boolean;
  newPatients: NewPatient[];
  stats: DutyReport['stats'];
} {
  const currentList = (Array.isArray(report.newPatients) ? report.newPatients : []).map(
    sanitizeNewPatient
  );
  const currentStats: DutyReport['stats'] = {
    old: report.stats?.old || '',
    in: report.stats?.in || '',
    out: report.stats?.out || '',
    transferDept: report.stats?.transferDept || '0',
    transferHosp: report.stats?.transferHosp || '0',
    remaining: report.stats?.remaining || '',
  };

  const matchIdx = findMatchingPatientIndex(currentList, record);
  const incomingBy = record.birthYear?.trim() || record.age?.trim() || '';
  const incomingRoom = (record.room || '').trim();
  const incomingName = (record.patientName || '').trim();
  const incomingDiag = (record.diagnosis || '').trim();

  if (matchIdx >= 0) {
    const existing = currentList[matchIdx];
    const nextName = existing.name.trim() ? existing.name : incomingName;
    const existingBy = (existing.birthYear || existing.age || '').trim();
    const nextBy = existingBy ? existing.birthYear || existing.age || '' : incomingBy;
    const nextAge = (existing.age || '').trim() ? existing.age : incomingBy;
    const nextRoom = existing.room.trim() ? existing.room : incomingRoom;
    const nextDiag = existing.diagnosis.trim() ? existing.diagnosis : incomingDiag;
    const nextSourceId = existing.sourceId || (record.id ? record.id : undefined);

    const rowChanged =
      nextName !== existing.name ||
      nextBy !== (existing.birthYear ?? '') ||
      nextAge !== existing.age ||
      nextRoom !== existing.room ||
      nextDiag !== existing.diagnosis ||
      nextSourceId !== existing.sourceId;

    if (!rowChanged) {
      return { changed: false, newPatients: currentList, stats: currentStats };
    }

    const updated = currentList.map((item, idx) =>
      idx === matchIdx
        ? sanitizeNewPatient({
            ...item,
            sourceId: nextSourceId,
            name: nextName,
            birthYear: nextBy,
            age: nextAge,
            room: nextRoom,
            diagnosis: nextDiag,
          })
        : item
    );

    return { changed: true, newPatients: updated, stats: currentStats };
  }

  // Brand-new admission not yet in this report -> append without touching existing rows
  const appended = sanitizeNewPatient(mapVitalRecordToDutyNewPatient(record, currentList.length));
  const nextList = [...currentList, appended];

  const inRaw = currentStats.in.trim();
  const inNum = parseInt(inRaw, 10);
  const nextInNum =
    inRaw === ''
      ? nextList.length
      : !isNaN(inNum)
        ? Math.max(0, inNum) + 1
        : nextList.length;

  const remRaw = currentStats.remaining.trim();
  const remNum = parseInt(remRaw, 10);
  const oldRaw = currentStats.old.trim();
  const oldNum = parseInt(oldRaw, 10);

  let nextRemaining = currentStats.remaining;
  if (remRaw !== '' && !isNaN(remNum)) {
    nextRemaining = String(Math.max(0, remNum + 1));
  } else if (oldRaw !== '' && !isNaN(oldNum)) {
    const outNum = parseInt(currentStats.out || '0', 10) || 0;
    const tdNum = parseInt(currentStats.transferDept || '0', 10) || 0;
    const thNum = parseInt(currentStats.transferHosp || '0', 10) || 0;
    nextRemaining = String(Math.max(0, oldNum + nextInNum - outNum - tdNum - thNum));
  }

  return {
    changed: true,
    newPatients: nextList,
    stats: {
      ...currentStats,
      in: String(nextInNum),
      remaining: nextRemaining,
    },
  };
}

function sanitizeTransferPatient(tp: TransferPatient): TransferPatient {
  const clean: TransferPatient = {
    id: tp.id || `tr_${Date.now()}`,
    name: tp.name || '',
    age: tp.age || '',
    room: tp.room || '',
    diagnosis: tp.diagnosis || '',
    transferTo: tp.transferTo || '',
    reason: tp.reason || '',
  };
  if (tp.sourcePresentId) clean.sourcePresentId = tp.sourcePresentId;
  if (tp.transferType) clean.transferType = tp.transferType;
  return clean;
}

function resolveAgeString(patient: Pick<PresentPatient, 'age' | 'birthYear'>): string {
  if (patient.age?.trim()) return patient.age.trim();
  const y = parseInt((patient.birthYear || '').trim(), 10);
  const curY = new Date().getFullYear();
  if (!isNaN(y) && y >= 1900 && y <= curY) {
    return String(curY - y);
  }
  return '';
}

export function buildTransferPatientFromPresent(
  patient: PresentPatient,
  details: {
    transferType: 'transfer_dept' | 'transfer_hosp';
    transferTo: string;
    diagnosis: string;
    reason: string;
  }
): TransferPatient {
  return sanitizeTransferPatient({
    id: `tr_${patient.id}`,
    sourcePresentId: patient.id,
    transferType: details.transferType,
    name: patient.patientName.trim(),
    age: resolveAgeString(patient),
    room: (patient.room || '').trim(),
    diagnosis: details.diagnosis.trim(),
    transferTo: details.transferTo.trim(),
    reason: details.reason.trim(),
  });
}

function findMatchingTransferIndex(
  existingList: TransferPatient[],
  incoming: TransferPatient
): number {
  if (incoming.sourcePresentId) {
    const bySource = existingList.findIndex(
      (tp) =>
        tp.sourcePresentId === incoming.sourcePresentId ||
        tp.id === `tr_${incoming.sourcePresentId}`
    );
    if (bySource >= 0) return bySource;
  }
  const incName = normalizeText(incoming.name);
  const incRoom = normalizeText(incoming.room);
  const incTo = normalizeText(incoming.transferTo);
  if (!incName) return -1;
  return existingList.findIndex(
    (tp) =>
      normalizeText(tp.name) === incName &&
      (!incRoom || !tp.room || normalizeText(tp.room) === incRoom) &&
      (!incTo || !tp.transferTo || normalizeText(tp.transferTo) === incTo)
  );
}

export function mergeTransferIntoDutyReport(
  report: DutyReport,
  incoming: TransferPatient
): {
  changed: boolean;
  transferPatients: TransferPatient[];
  stats: DutyReport['stats'];
} {
  const currentList = (Array.isArray(report.transferPatients) ? report.transferPatients : []).map(
    sanitizeTransferPatient
  );
  const currentStats: DutyReport['stats'] = {
    old: report.stats?.old || '',
    in: report.stats?.in || '',
    out: report.stats?.out || '',
    transferDept: report.stats?.transferDept || '0',
    transferHosp: report.stats?.transferHosp || '0',
    remaining: report.stats?.remaining || '',
  };

  const cleanIncoming = sanitizeTransferPatient(incoming);
  const matchIdx = findMatchingTransferIndex(currentList, cleanIncoming);

  if (matchIdx >= 0) {
    const existing = currentList[matchIdx];
    const nextRow = sanitizeTransferPatient({
      ...existing,
      sourcePresentId: existing.sourcePresentId || cleanIncoming.sourcePresentId,
      transferType: cleanIncoming.transferType || existing.transferType,
      name: cleanIncoming.name || existing.name,
      age: cleanIncoming.age || existing.age,
      room: cleanIncoming.room || existing.room,
      diagnosis: cleanIncoming.diagnosis || existing.diagnosis,
      transferTo: cleanIncoming.transferTo || existing.transferTo,
      reason: cleanIncoming.reason || existing.reason,
    });
    const rowChanged =
      nextRow.name !== existing.name ||
      nextRow.room !== existing.room ||
      nextRow.diagnosis !== existing.diagnosis ||
      nextRow.transferTo !== existing.transferTo ||
      nextRow.reason !== existing.reason ||
      nextRow.sourcePresentId !== existing.sourcePresentId ||
      nextRow.transferType !== existing.transferType;

    if (!rowChanged) {
      return { changed: false, transferPatients: currentList, stats: currentStats };
    }

    const updated = currentList.map((item, i) => (i === matchIdx ? nextRow : item));
    return { changed: true, transferPatients: updated, stats: currentStats };
  }

  const nextList = [...currentList, cleanIncoming];
  const isHosp = cleanIncoming.transferType === 'transfer_hosp';
  const tdNum = parseInt(currentStats.transferDept || '0', 10) || 0;
  const thNum = parseInt(currentStats.transferHosp || '0', 10) || 0;
  const nextTd = isHosp ? tdNum : tdNum + 1;
  const nextTh = isHosp ? thNum + 1 : thNum;

  const remRaw = currentStats.remaining.trim();
  const remNum = parseInt(remRaw, 10);
  const oldRaw = currentStats.old.trim();
  const oldNum = parseInt(oldRaw, 10);

  let nextRemaining = currentStats.remaining;
  if (remRaw !== '' && !isNaN(remNum)) {
    nextRemaining = String(Math.max(0, remNum - 1));
  } else if (oldRaw !== '' && !isNaN(oldNum)) {
    const inNum = parseInt(currentStats.in || '0', 10) || 0;
    const outNum = parseInt(currentStats.out || '0', 10) || 0;
    nextRemaining = String(Math.max(0, oldNum + inNum - outNum - nextTd - nextTh));
  }

  return {
    changed: true,
    transferPatients: nextList,
    stats: {
      ...currentStats,
      transferDept: String(nextTd),
      transferHosp: String(nextTh),
      remaining: nextRemaining,
    },
  };
}

export function removeTransferFromDutyReport(
  report: DutyReport,
  patient: Pick<PresentPatient, 'id' | 'patientName' | 'disposition'>
): {
  changed: boolean;
  transferPatients: TransferPatient[];
  stats: DutyReport['stats'];
} {
  const currentList = (Array.isArray(report.transferPatients) ? report.transferPatients : []).map(
    sanitizeTransferPatient
  );
  const currentStats: DutyReport['stats'] = {
    old: report.stats?.old || '',
    in: report.stats?.in || '',
    out: report.stats?.out || '',
    transferDept: report.stats?.transferDept || '0',
    transferHosp: report.stats?.transferHosp || '0',
    remaining: report.stats?.remaining || '',
  };

  const idx = currentList.findIndex(
    (tp) => tp.sourcePresentId === patient.id || tp.id === `tr_${patient.id}`
  );
  if (idx < 0) {
    return { changed: false, transferPatients: currentList, stats: currentStats };
  }

  const removed = currentList[idx];
  const nextList = currentList.filter((_, i) => i !== idx);
  const isHosp =
    removed.transferType === 'transfer_hosp' || patient.disposition === 'transfer_hosp';
  const tdNum = parseInt(currentStats.transferDept || '0', 10) || 0;
  const thNum = parseInt(currentStats.transferHosp || '0', 10) || 0;
  const nextTd = isHosp ? tdNum : Math.max(0, tdNum - 1);
  const nextTh = isHosp ? Math.max(0, thNum - 1) : thNum;

  const remRaw = currentStats.remaining.trim();
  const remNum = parseInt(remRaw, 10);
  let nextRemaining = currentStats.remaining;
  if (remRaw !== '' && !isNaN(remNum)) {
    nextRemaining = String(Math.max(0, remNum + 1));
  }

  return {
    changed: true,
    transferPatients: nextList,
    stats: {
      ...currentStats,
      transferDept: String(nextTd),
      transferHosp: String(nextTh),
      remaining: nextRemaining,
    },
  };
}
