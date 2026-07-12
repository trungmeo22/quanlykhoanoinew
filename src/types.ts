import React from 'react';

export type HolterStatus = 'Chưa lắp' | 'Đang lắp' | 'Đã tháo' | 'Khác';

export interface HolterRecord {
  id: string;
  patientName: string;
  roomOrDept: string;
  status: HolterStatus;
  scheduledDate: string; // ISO string
  type: 'HA' | 'ECG';
}

export interface HolterDevice {
  id: string;
  name: string;
  type: 'HA' | 'ECG';
  status: HolterStatus;
  expectedEmptyTime?: string; // ISO string or formatted string
  patientName?: string;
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
  name: string;
  age: string;
  room: string;
  diagnosis: string;
  transferTo: string;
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
  events: PatientEvent[];
}

export interface NewPatient {
  id: string;
  name: string;
  age: string;
  room: string;
  diagnosis: string;
}

export interface DutyReport {
  id: string;
  date: string;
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

export interface CriticalPatient {
  id: string;
  patientName: string;
  age: string;
  room: string;
  doctor: string;
  diagnosis: string;
  note: string;
  createdAt: string; // ISO string for sorting
}

export interface MenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  color: string;
  action: () => void;
  textColor?: string;
  iconColor?: string;
}
