import React, { createContext, useContext, useState } from 'react';
import { HolterRecord } from '../types';

interface HolterContextType {
  haRecords: HolterRecord[];
  setHaRecords: React.Dispatch<React.SetStateAction<HolterRecord[]>>;
  ecgRecords: HolterRecord[];
  setEcgRecords: React.Dispatch<React.SetStateAction<HolterRecord[]>>;
}

const INITIAL_HA_DATA: HolterRecord[] = [
  {
    id: '1',
    patientName: 'Nguyễn Văn A',
    roomOrDept: 'Phòng 301',
    status: 'Chưa lắp',
    scheduledDate: new Date().toISOString(),
  },
  {
    id: '2',
    patientName: 'Trần Văn B',
    roomOrDept: 'ICU',
    status: 'Chưa lắp',
    scheduledDate: new Date().toISOString(),
  },
  {
    id: '3',
    patientName: 'Lê Văn C',
    roomOrDept: 'Phòng 205',
    status: 'Đang lắp',
    scheduledDate: new Date().toISOString(),
  },
  {
    id: '4',
    patientName: 'Phạm Văn D',
    roomOrDept: 'Nội tổng hợp',
    status: 'Đã tháo',
    scheduledDate: new Date().toISOString(),
  }
];

const INITIAL_ECG_DATA: HolterRecord[] = [
  {
    id: '1',
    patientName: 'Nguyễn Văn A',
    roomOrDept: 'Phòng 301',
    status: 'Chưa lắp',
    scheduledDate: new Date().toISOString(),
  },
  {
    id: '2',
    patientName: 'Trần Văn B',
    roomOrDept: 'ICU',
    status: 'Chưa lắp',
    scheduledDate: new Date().toISOString(),
  },
  {
    id: '3',
    patientName: 'Lê Văn C',
    roomOrDept: 'Phòng 205',
    status: 'Đang lắp',
    scheduledDate: new Date().toISOString(),
  },
  {
    id: '4',
    patientName: 'Phạm Văn D',
    roomOrDept: 'Nội tổng hợp',
    status: 'Đã tháo',
    scheduledDate: new Date().toISOString(),
  }
];

const HolterContext = createContext<HolterContextType | undefined>(undefined);

export function HolterProvider({ children }: { children: React.ReactNode }) {
  const [haRecords, setHaRecords] = useState<HolterRecord[]>(INITIAL_HA_DATA);
  const [ecgRecords, setEcgRecords] = useState<HolterRecord[]>(INITIAL_ECG_DATA);

  return (
    <HolterContext.Provider value={{ haRecords, setHaRecords, ecgRecords, setEcgRecords }}>
      {children}
    </HolterContext.Provider>
  );
}

export function useHolter() {
  const context = useContext(HolterContext);
  if (context === undefined) {
    throw new Error('useHolter must be used within a HolterProvider');
  }
  return context;
}
