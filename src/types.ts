export type ViewKey =
  | 'dashboard'
  | 'present_patients'
  | 'new_vitals'
  | 'critical_patients'
  | 'duty_report'
  | 'daily_vitals'
  | 'blood_glucose'
  | 'holter_ha'
  | 'holter_ecg'
  | 'consultation'
  | 'discharge'
  | 'delayed_test'
  | 'productivity'
  | 'error_report'
  | 'settings';

export type HolterStatus = 'Chưa lắp' | 'Đang lắp' | 'Đã tháo' | 'Khác';

export interface HolterRecord {
  id: string;
  patientName: string;
  roomOrDept: string;
  status: HolterStatus;
  scheduledDate: string; // ISO string or YYYY-MM-DDTHH:mm
  type: 'HA' | 'ECG';
}

export type TaskStatus = 'Chưa làm' | 'Đang làm' | 'Đã xong';

export interface WeeklyTask {
  id: string;
  title: string;
  assignee: string;
  status: TaskStatus;
  deadline: string; // YYYY-MM-DD
}

export interface TransferPatient {
  id: string;
  sourcePresentId?: string;
  transferType?: 'transfer_dept' | 'transfer_hosp';
  name: string;
  age: string;
  room: string;
  diagnosis: string;
  transferTo: string;
  reason?: string;
}

export interface PatientEvent {
  id: string;
  time: string;
  description: string;
}

export interface ProgressPatient {
  id: string;
  name: string;
  room: string;
  diagnosis?: string;
  events: PatientEvent[];
}

export interface NewPatient {
  id: string;
  sourceId?: string;
  name: string;
  age: string;
  birthYear?: string;
  room: string;
  diagnosis: string;
}

export interface DutyReport {
  id: string;
  date: string;
  leaderDoctor?: string;
  doctor: string;
  nurses: string;
  stats: {
    old: string;
    in: string;
    out: string;
    transferDept: string;
    transferHosp: string;
    remaining: string;
  };
  transferPatients: TransferPatient[];
  progressPatients: ProgressPatient[];
  newPatients: NewPatient[];
  otherIssues: string;
  signature: string;
  createdAt: string;
}

export interface DailyDutyReport {
  id: string;
  date: string; // YYYY-MM-DD
  patientRemaining: number;
  patientIn: number;
  patientOut: number;
}

export interface DailyStatisticsReport {
  id: string;
  date: string; // YYYY-MM-DD
  ultrasound: number;
  holterHA: number;
  holterECG: number;
  emg: number;
  respiratoryFunction: number;
  jointInjection: number;
}

export interface ProductivityTargets {
  ultrasound: number;
  holterHA: number;
  holterECG: number;
  emg: number;
  respiratoryFunction: number;
  jointInjection: number;
  bedTarget: number;
  avgTreatmentDays?: number;
}

export interface ErrorReport {
  id: string;
  date: string; // YYYY-MM-DD
  error_description: string;
  error_group: 'Vào viện' | 'Hàng ngày' | 'Ra viện' | 'Khác';
  responsibility: 'Bác sĩ' | 'Điều dưỡng' | 'Khác';
  created_at: string; // ISO string
}

export interface DailyVitalSign {
  id: string;
  presentPatientId?: string;
  patientName: string;
  room: string;
  pulse: string;
  bloodPressure: string;
  temperature: string;
  spo2: string;
  note: string;
  time: string; // HH:mm
  timestamp: string; // ISO string for sorting
  date: string; // YYYY-MM-DD for grouping
}

/**
 * Stored in `new_vs_records` collection.
 * Preserves 100% of original fields while adding optional patient metadata
 * so entering New Vital Signs simultaneously registers a New Patient usable across modules.
 */
export interface NewVitalSignRecord {
  id: string;
  patientName: string;
  room: string;
  datetime: string; // YYYY-MM-DDTHH:mm or ISO
  bloodPressure: string;
  pulse: number | '';
  temperature: number | '';
  spO2: number | '';
  note: string;
  // Backward-compatible optional patient metadata
  birthYear?: string;
  age?: string;
  doctor?: string;
  diagnosis?: string;
  phone?: string;
}

export interface CriticalPatient {
  id: string;
  patientName: string;
  age: string;
  room: string;
  doctor: string;
  diagnosis: string;
  note: string;
  createdAt: string; // ISO string
  updatedAt?: string;
  updatedBy?: string;
}

export type PresentPatientStatus = 'active' | 'discharged';
export type PresentDisposition = 'discharge' | 'transfer_dept' | 'transfer_hosp';

export interface PresentPatient {
  id: string;
  sourceNewVitalId?: string;
  patientName: string;
  room: string;
  birthYear?: string;
  age?: string;
  doctor?: string;
  diagnosis?: string;
  note?: string;
  status: PresentPatientStatus;
  disposition?: PresentDisposition;
  transferTo?: string;
  transferReason?: string;
  transferAt?: string;
  transferReportSyncedDate?: string;
  admittedAt: string; // YYYY-MM-DDTHH:mm or ISO
  dischargedAt?: string; // ISO string when marked discharged
  removeAt?: string; // ISO string for scheduled discharge/transfer removal time
  createdAt: string; // ISO string
  updatedAt?: string;
  updatedBy?: string;
}

export interface DischargedArchiveRecord {
  id: string;
  sourcePresentId: string;
  patientName: string;
  room: string;
  birthYear?: string;
  age?: string;
  doctor?: string;
  diagnosis?: string;
  note?: string;
  disposition: PresentDisposition;
  transferTo?: string;
  transferReason?: string;
  admittedAt?: string;
  dischargedAt?: string;
  archivedAt: string; // ISO string when moved to archive
  archivedDate: string; // YYYY-MM-DD for quick grouping/sorting
}

export interface BGPatient {
  id: string;
  name: string;
  room: string;
  doctor: string;
  createdAt?: string;
}

export interface BGRecord {
  id: string;
  patientId: string;
  presentPatientId?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  slotType?: '06:00' | '11:00' | '17:00' | '21:00' | 'other';
  testResult?: number | '';
  insulinType?: string;
  dose?: number | '';
  note?: string;
  createdAt?: string;
}

export interface Consultation {
  id: string;
  patientName: string;
  age: number;
  department: string;
  doctor: string;
  diagnosis: string;
  plan: string;
  date: string;
  customData?: Record<string, any>;
  createdAt?: string;
}

export interface DischargeRecord {
  id: string;
  patientName: string;
  room: string;
  doctor?: string;
  note: string;
  date: string; // YYYY-MM-DD
  dischargeTime?: string; // HH:mm
  scheduledAt?: string; // YYYY-MM-DDTHH:mm
  admittedAt?: string; // YYYY-MM-DDTHH:mm or ISO
  isSuddenDischarge?: boolean;
  disposition?: PresentDisposition;
  transferTo?: string;
  createdAt: string;
}

export type TestStatus = 'Chưa trả' | 'Đã trả';

export interface DelayedTestRecord {
  id: string;
  patientName: string;
  phone: string;
  testType: string;
  returnDate: string; // YYYY-MM-DD
  doctor: string;
  status: TestStatus;
  createdAt: string;
}

export interface CustomField {
  id: string;
  name: string;
  type: 'text' | 'number' | 'date' | 'select';
  options?: string[];
  required?: boolean;
}

/**
 * Shared payload used when selecting a New Patient from `new_vs_records`
 * to prefill any downstream clinical module.
 */
export interface PatientPrefill {
  sourceId?: string;
  patientName: string;
  room: string;
  birthYear?: string;
  age?: string;
  doctor?: string;
  diagnosis?: string;
  phone?: string;
  bloodPressure?: string;
  pulse?: string;
  temperature?: string;
  spo2?: string;
  note?: string;
  datetime?: string;
}

export interface ClinicalAlert {
  id: string;
  severity: 'critical' | 'warning';
  category: 'Sinh hiệu' | 'Đường huyết' | 'Holter' | 'XN trả chậm';
  patientName: string;
  room?: string;
  summary: string;
  detail: string;
  timestamp?: string;
  targetView: ViewKey;
}
