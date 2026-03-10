import React, { createContext, useContext, useState, useEffect } from 'react';
import { DailyDutyReport, DailyStatisticsReport, ProductivityTargets } from '../types';

interface ProductivityContextType {
  dutyReports: DailyDutyReport[];
  setDutyReports: (reports: DailyDutyReport[]) => void;
  statsReports: DailyStatisticsReport[];
  setStatsReports: (reports: DailyStatisticsReport[]) => void;
  targets: ProductivityTargets;
  setTargets: (targets: ProductivityTargets) => void;
  avgTreatmentDays: number;
  setAvgTreatmentDays: (days: number) => void;
}

const ProductivityContext = createContext<ProductivityContextType | undefined>(undefined);

export const ProductivityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dutyReports, setDutyReports] = useState<DailyDutyReport[]>([]);
  const [statsReports, setStatsReports] = useState<DailyStatisticsReport[]>([]);
  const [targets, setTargets] = useState<ProductivityTargets>({
    ultrasound: 160,
    holterHA: 24,
    holterECG: 45,
    emg: 60,
    respiratoryFunction: 120,
    jointInjection: 30,
  });
  const [avgTreatmentDays, setAvgTreatmentDays] = useState<number>(7);

  useEffect(() => {
    const savedDuty = localStorage.getItem('dutyReports');
    if (savedDuty) setDutyReports(JSON.parse(savedDuty));
    const savedStats = localStorage.getItem('statsReports');
    if (savedStats) setStatsReports(JSON.parse(savedStats));
    const savedTargets = localStorage.getItem('productivityTargets');
    if (savedTargets) setTargets(JSON.parse(savedTargets));
    const savedAvgDays = localStorage.getItem('avgTreatmentDays');
    if (savedAvgDays) setAvgTreatmentDays(JSON.parse(savedAvgDays));
  }, []);

  useEffect(() => {
    localStorage.setItem('dutyReports', JSON.stringify(dutyReports));
    localStorage.setItem('statsReports', JSON.stringify(statsReports));
    localStorage.setItem('productivityTargets', JSON.stringify(targets));
    localStorage.setItem('avgTreatmentDays', JSON.stringify(avgTreatmentDays));
  }, [dutyReports, statsReports, targets, avgTreatmentDays]);

  return (
    <ProductivityContext.Provider value={{ dutyReports, setDutyReports, statsReports, setStatsReports, targets, setTargets, avgTreatmentDays, setAvgTreatmentDays }}>
      {children}
    </ProductivityContext.Provider>
  );
};

export const useProductivity = () => {
  const context = useContext(ProductivityContext);
  if (!context) throw new Error('useProductivity must be used within ProductivityProvider');
  return context;
};
