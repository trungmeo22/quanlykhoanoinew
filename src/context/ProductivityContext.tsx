import React, { createContext, useContext, useState, useEffect } from 'react';
import { DailyDutyReport, DailyStatisticsReport, ProductivityTargets } from '../types';
import { supabase } from '../supabaseClient';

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
  const [dutyReports, setDutyReportsState] = useState<DailyDutyReport[]>([]);
  const [statsReports, setStatsReportsState] = useState<DailyStatisticsReport[]>([]);
  const [targets, setTargetsState] = useState<ProductivityTargets>({
    ultrasound: 160,
    holterHA: 24,
    holterECG: 45,
    emg: 60,
    respiratoryFunction: 120,
    jointInjection: 30,
  });
  const [avgTreatmentDays, setAvgTreatmentDaysState] = useState<number>(7);

  useEffect(() => {
    const fetchData = async () => {
      const { data: dutyData } = await supabase.from('duty_reports').select('report_data');
      if (dutyData) setDutyReportsState(dutyData.map(d => d.report_data));

      const { data: statsData } = await supabase.from('stats_reports').select('stats_data');
      if (statsData) setStatsReportsState(statsData.map(d => d.stats_data));

      const { data: targetsData } = await supabase.from('productivity_targets').select('targets_data').single();
      if (targetsData) setTargetsState(targetsData.targets_data);
    };
    fetchData();
  }, []);

  const setDutyReports = async (reports: DailyDutyReport[]) => {
    setDutyReportsState(reports);
    await supabase.from('duty_reports').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('duty_reports').insert(reports.map(r => ({ report_data: r })));
  };

  const setStatsReports = async (reports: DailyStatisticsReport[]) => {
    setStatsReportsState(reports);
    await supabase.from('stats_reports').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    await supabase.from('stats_reports').insert(reports.map(r => ({ stats_data: r })));
  };

  const setTargets = async (newTargets: ProductivityTargets) => {
    setTargetsState(newTargets);
    await supabase.from('productivity_targets').upsert({ id: '00000000-0000-0000-0000-000000000000', targets_data: newTargets });
  };

  return (
    <ProductivityContext.Provider value={{ dutyReports, setDutyReports, statsReports, setStatsReports, targets, setTargets, avgTreatmentDays, setAvgTreatmentDays: setAvgTreatmentDaysState }}>
      {children}
    </ProductivityContext.Provider>
  );
};

export const useProductivity = () => {
  const context = useContext(ProductivityContext);
  if (!context) throw new Error('useProductivity must be used within ProductivityProvider');
  return context;
};
