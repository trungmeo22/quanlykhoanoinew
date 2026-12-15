import { addHours, differenceInMinutes, format, isBefore, parseISO, startOfDay } from 'date-fns';
import {
  BGPatient,
  BGRecord,
  ClinicalAlert,
  CriticalPatient,
  DailyVitalSign,
  DelayedTestRecord,
  DutyReport,
  HolterRecord,
  NewVitalSignRecord,
} from '../types';

export function parseBP(bp?: string): { sys: number; dia: number } | null {
  if (!bp) return null;
  const match = bp.trim().match(/^(\d{2,3})\s*[/\\-]\s*(\d{2,3})$/);
  if (!match) return null;
  return { sys: Number(match[1]), dia: Number(match[2]) };
}

export function evaluateVitalIssues(v: {
  bloodPressure?: string;
  pulse?: string | number;
  temperature?: string | number;
  spo2?: string | number;
}): { severity: 'critical' | 'warning'; reasons: string[] } | null {
  const reasons: string[] = [];
  let severity: 'critical' | 'warning' = 'warning';

  const bp = parseBP(v.bloodPressure);
  if (bp) {
    if (bp.sys >= 180 || bp.dia >= 110) {
      reasons.push(`HA tăng cao ${bp.sys}/${bp.dia}`);
      severity = 'critical';
    } else if (bp.sys < 90 || bp.dia < 55) {
      reasons.push(`Tụt HA ${bp.sys}/${bp.dia}`);
      severity = 'critical';
    } else if (bp.sys >= 160 || bp.dia >= 100) {
      reasons.push(`HA cao ${bp.sys}/${bp.dia}`);
    }
  }

  const spo2Num = Number(v.spo2);
  if (!isNaN(spo2Num) && spo2Num > 0) {
    if (spo2Num < 90) {
      reasons.push(`SpO2 thấp ${spo2Num}%`);
      severity = 'critical';
    } else if (spo2Num < 94) {
      reasons.push(`SpO2 giảm ${spo2Num}%`);
    }
  }

  const pulseNum = Number(v.pulse);
  if (!isNaN(pulseNum) && pulseNum > 0) {
    if (pulseNum >= 130 || pulseNum < 45) {
      reasons.push(`Mạch bất thường ${pulseNum} l/p`);
      severity = 'critical';
    } else if (pulseNum > 110 || pulseNum < 50) {
      reasons.push(`Mạch ${pulseNum} l/p`);
    }
  }

  const tempNum = Number(v.temperature);
  if (!isNaN(tempNum) && tempNum > 0) {
    if (tempNum >= 39.5 || tempNum < 35.5) {
      reasons.push(`Nhiệt độ ${tempNum}°C`);
      severity = 'critical';
    } else if (tempNum >= 38.5) {
      reasons.push(`Sốt ${tempNum}°C`);
    }
  }

  if (reasons.length === 0) return null;
  return { severity, reasons };
}

export function buildClinicalAlerts(params: {
  dailyVitals: DailyVitalSign[];
  newVitals: NewVitalSignRecord[];
  bgPatients: BGPatient[];
  bgRecordsToday: BGRecord[];
  holterRecords: HolterRecord[];
  delayedTests: DelayedTestRecord[];
}): ClinicalAlert[] {
  const alerts: ClinicalAlert[] = [];
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const now = new Date();

  // 1. Today's daily vital signs
  const seenDaily = new Set<string>();
  params.dailyVitals
    .filter((v) => v.date === todayStr)
    .forEach((v) => {
      const key = `${v.patientName.toLowerCase()}-${v.room}`;
      if (seenDaily.has(key)) return;
      const issue = evaluateVitalIssues({
        bloodPressure: v.bloodPressure,
        pulse: v.pulse,
        temperature: v.temperature,
        spo2: v.spo2,
      });
      if (issue) {
        seenDaily.add(key);
        alerts.push({
          id: `vs-daily-${v.id}`,
          severity: issue.severity,
          category: 'Sinh hiệu',
          patientName: v.patientName,
          room: v.room,
          summary: issue.reasons.join(' · '),
          detail: `Đo lúc ${v.time}${v.note ? ` — ${v.note}` : ''}`,
          timestamp: v.timestamp,
          targetView: 'daily_vitals',
        });
      }
    });

  // 2. Today's admission vital signs (DHST mới)
  params.newVitals
    .filter((v) => v.datetime?.startsWith(todayStr))
    .forEach((v) => {
      const issue = evaluateVitalIssues({
        bloodPressure: v.bloodPressure,
        pulse: v.pulse,
        temperature: v.temperature,
        spo2: v.spO2,
      });
      if (issue) {
        alerts.push({
          id: `vs-new-${v.id}`,
          severity: issue.severity,
          category: 'Sinh hiệu',
          patientName: v.patientName,
          room: v.room,
          summary: `Lúc vào: ${issue.reasons.join(' · ')}`,
          detail: v.note || 'Bệnh nhân mới nhập khoa',
          timestamp: v.datetime,
          targetView: 'new_vitals',
        });
      }
    });

  // 3. Blood glucose alerts today
  const bgPatientMap = new Map(params.bgPatients.map((p) => [p.id, p]));
  params.bgRecordsToday.forEach((r) => {
    const val = Number(r.testResult);
    if (isNaN(val) || val <= 0) return;
    const p = bgPatientMap.get(r.patientId);
    if (!p) return;
    if (val < 3.9) {
      alerts.push({
        id: `bg-${r.id}`,
        severity: 'critical',
        category: 'Đường huyết',
        patientName: p.name,
        room: p.room,
        summary: `Hạ đường huyết ${val} mmol/L`,
        detail: `Lúc ${r.time}${r.note ? ` — ${r.note}` : ''}`,
        timestamp: `${r.date}T${r.time}`,
        targetView: 'blood_glucose',
      });
    } else if (val >= 16.5) {
      alerts.push({
        id: `bg-${r.id}`,
        severity: 'critical',
        category: 'Đường huyết',
        patientName: p.name,
        room: p.room,
        summary: `Đường huyết rất cao ${val} mmol/L`,
        detail: `Lúc ${r.time}${r.insulinType ? ` · ${r.insulinType} ${r.dose || ''} UI` : ''}`,
        timestamp: `${r.date}T${r.time}`,
        targetView: 'blood_glucose',
      });
    } else if (val >= 13.9) {
      alerts.push({
        id: `bg-${r.id}`,
        severity: 'warning',
        category: 'Đường huyết',
        patientName: p.name,
        room: p.room,
        summary: `Đường huyết tăng ${val} mmol/L`,
        detail: `Lúc ${r.time}${r.insulinType ? ` · ${r.insulinType} ${r.dose || ''} UI` : ''}`,
        timestamp: `${r.date}T${r.time}`,
        targetView: 'blood_glucose',
      });
    }
  });

  // 4. Holter due soon (within 2h) or overdue removal
  params.holterRecords
    .filter((h) => h.status === 'Đang lắp' && h.scheduledDate)
    .forEach((h) => {
      const start = parseISO(h.scheduledDate);
      if (isNaN(start.getTime())) return;
      const removeAt = addHours(start, 24);
      const minsLeft = differenceInMinutes(removeAt, now);
      if (minsLeft <= 0) {
        alerts.push({
          id: `holter-${h.id}`,
          severity: 'critical',
          category: 'Holter',
          patientName: h.patientName,
          room: h.roomOrDept,
          summary: `Holter ${h.type} quá hạn tháo`,
          detail: `Hẹn tháo ${format(removeAt, 'HH:mm dd/MM')}`,
          timestamp: removeAt.toISOString(),
          targetView: h.type === 'HA' ? 'holter_ha' : 'holter_ecg',
        });
      } else if (minsLeft <= 120) {
        alerts.push({
          id: `holter-${h.id}`,
          severity: 'warning',
          category: 'Holter',
          patientName: h.patientName,
          room: h.roomOrDept,
          summary: `Holter ${h.type} sắp đến giờ tháo (còn ${minsLeft} phút)`,
          detail: `Hẹn tháo ${format(removeAt, 'HH:mm dd/MM')}`,
          timestamp: removeAt.toISOString(),
          targetView: h.type === 'HA' ? 'holter_ha' : 'holter_ecg',
        });
      }
    });

  // 5. Overdue delayed tests
  const todayStart = startOfDay(now);
  params.delayedTests
    .filter((t) => t.status === 'Chưa trả' && t.returnDate)
    .forEach((t) => {
      const due = parseISO(t.returnDate);
      if (isNaN(due.getTime())) return;
      if (isBefore(due, todayStart) || t.returnDate === todayStr) {
        const overdue = isBefore(due, todayStart);
        alerts.push({
          id: `test-${t.id}`,
          severity: overdue ? 'warning' : 'warning',
          category: 'XN trả chậm',
          patientName: t.patientName,
          summary: overdue
            ? `Quá hẹn trả XN: ${t.testType}`
            : `Đến hẹn trả XN hôm nay: ${t.testType}`,
          detail: `Hẹn ${format(due, 'dd/MM/yyyy')}${t.doctor ? ` · BS ${t.doctor}` : ''}`,
          timestamp: t.returnDate,
          targetView: 'delayed_test',
        });
      }
    });

  // Critical first, then warning
  return alerts.sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'critical' ? -1 : 1;
  });
}

export function normalizeName(name?: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

export function formatShiftHandoverText(params: {
  latestReport?: DutyReport;
  criticalPatients: CriticalPatient[];
  newPatients24h: NewVitalSignRecord[];
  activeHolters: HolterRecord[];
  alerts: ClinicalAlert[];
}): string {
  const todayFormatted = format(new Date(), 'dd/MM/yyyy HH:mm');
  const lines: string[] = [];
  lines.push(`BẢN TIN GIAO BAN KHOA NỘI TỔNG HỢP (${todayFormatted})`);
  lines.push('----------------------------------------');

  if (params.latestReport) {
    const r = params.latestReport;
    lines.push(
      `1. Quân số (${r.date}): Cũ ${r.stats.old || '0'} | Vào ${r.stats.in || '0'} | Ra ${r.stats.out || '0'} | Chuyển khoa ${r.stats.transferDept || '0'} | Chuyển viện ${r.stats.transferHosp || '0'} | Hiện diện: ${r.stats.remaining || '0'}`
    );
    if (r.doctor || r.nurses) {
      lines.push(`   Ê-kíp trực: BS ${r.doctor || '—'} · ĐD ${r.nurses || '—'}`);
    }
  }

  lines.push(`\n2. Bệnh nhân nặng hiện tại (${params.criticalPatients.length} ca):`);
  if (params.criticalPatients.length === 0) {
    lines.push('   - Không có bệnh nhân nặng.');
  } else {
    params.criticalPatients.forEach((cp, idx) => {
      lines.push(
        `   ${idx + 1}. ${cp.patientName}${cp.age ? ` (${cp.age}t)` : ''} - P.${cp.room || '?'} | BS ${cp.doctor || '—'}: ${cp.diagnosis || 'Chưa ghi CĐ'}${cp.note ? ` [${cp.note}]` : ''}`
      );
    });
  }

  lines.push(`\n3. Bệnh nhân mới trong ngày 7h–7h (${params.newPatients24h.length} ca):`);
  if (params.newPatients24h.length === 0) {
    lines.push('   - Chưa ghi nhận bệnh nhân mới.');
  } else {
    params.newPatients24h.slice(0, 15).forEach((np, idx) => {
      const vitals = [
        np.bloodPressure ? `HA ${np.bloodPressure}` : '',
        np.pulse ? `M ${np.pulse}` : '',
        np.temperature ? `T ${np.temperature}°C` : '',
        np.spO2 ? `SpO2 ${np.spO2}%` : '',
      ]
        .filter(Boolean)
        .join(', ');
      lines.push(
        `   ${idx + 1}. ${np.patientName}${np.age ? ` (${np.age}t)` : ''} - P.${np.room || '?'}${np.diagnosis ? ` | ${np.diagnosis}` : ''}${vitals ? ` (${vitals})` : ''}`
      );
    });
  }

  if (params.activeHolters.length > 0) {
    lines.push(`\n4. Holter đang lắp (${params.activeHolters.length} máy):`);
    params.activeHolters.forEach((h) => {
      const start = h.scheduledDate ? parseISO(h.scheduledDate) : null;
      const dueStr =
        start && !isNaN(start.getTime()) ? format(addHours(start, 24), 'HH:mm dd/MM') : '—';
      lines.push(`   - Holter ${h.type}: ${h.patientName} (${h.roomOrDept}) — dự kiến tháo ${dueStr}`);
    });
  }

  const criticalAlerts = params.alerts.filter((a) => a.severity === 'critical');
  if (criticalAlerts.length > 0) {
    lines.push(`\n5. Lưu ý khẩn (${criticalAlerts.length}):`);
    criticalAlerts.slice(0, 8).forEach((a) => {
      lines.push(`   - [${a.category}] ${a.patientName}${a.room ? ` (P.${a.room})` : ''}: ${a.summary}`);
    });
  }

  return lines.join('\n');
}
