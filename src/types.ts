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
}

export interface ErrorReport {
  id: string;
  date: string; // YYYY-MM-DD
  error_description: string;
  error_group: 'Vào viện' | 'Hàng ngày' | 'Ra viện' | 'Khác';
  responsibility: 'Bác sĩ' | 'Điều dưỡng' | 'Khác';
  created_at: string; // ISO string
}
