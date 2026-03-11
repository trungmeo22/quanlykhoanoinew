import React, { createContext, useContext, useState, useEffect } from 'react';
import { DailyDutyReport, DailyStatisticsReport, ProductivityTargets, DutyReport } from '../types';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, setDoc, getDocs, updateDoc, query, orderBy } from 'firebase/firestore';

interface ProductivityContextType {
  dutyReports: DailyDutyReport[];
  statsReports: DailyStatisticsReport[];
  addStatsReport: (report: Omit<DailyStatisticsReport, 'id'>) => Promise<void>;
  updateStatsReport: (id: string, report: Partial<DailyStatisticsReport>) => Promise<void>;
  deleteStatsReport: (id: string) => Promise<void>;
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
    bedTarget: 75,
  });
  const [avgTreatmentDays, setAvgTreatmentDaysState] = useState<number>(7);

  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setIsAuthReady(!!user);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady) {
      setDutyReportsState([]);
      setStatsReportsState([]);
      return;
    }

    // Listen to duty_reports and map them to DailyDutyReport for productivity dashboard
    const qDuty = query(collection(db, 'duty_reports'), orderBy('date', 'asc'));
    const unsubDuty = onSnapshot(qDuty, (snapshot) => {
      const mappedReports: DailyDutyReport[] = snapshot.docs.map(d => {
        const data = d.data() as DutyReport;
        return {
          id: d.id,
          date: data.date,
          patientRemaining: parseInt(data.stats.remaining) || 0,
          patientIn: parseInt(data.stats.in) || 0,
          patientOut: parseInt(data.stats.out) || 0
        };
      });
      setDutyReportsState(mappedReports);
    });

    const qStats = query(collection(db, 'daily_statistics_reports'), orderBy('date', 'asc'));
    const unsubStats = onSnapshot(qStats, (snapshot) => {
      setStatsReportsState(snapshot.docs.map(d => ({ ...d.data(), id: d.id } as DailyStatisticsReport)));
    });

    const unsubTargets = onSnapshot(doc(db, 'productivity_targets', 'targets'), (docSnap) => {
      if (docSnap.exists()) {
        setTargetsState(docSnap.data() as ProductivityTargets);
      }
    });

    return () => {
      unsubDuty();
      unsubStats();
      unsubTargets();
    };
  }, [isAuthReady]);

  const addStatsReport = async (report: Omit<DailyStatisticsReport, 'id'>) => {
    try {
      await addDoc(collection(db, 'daily_statistics_reports'), report);
    } catch (error) {
      console.error("Error adding stats report:", error);
    }
  };

  const updateStatsReport = async (id: string, report: Partial<DailyStatisticsReport>) => {
    try {
      await updateDoc(doc(db, 'daily_statistics_reports', id), report);
    } catch (error) {
      console.error("Error updating stats report:", error);
    }
  };

  const deleteStatsReport = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'daily_statistics_reports', id));
    } catch (error) {
      console.error("Error deleting stats report:", error);
    }
  };

  const setTargets = async (newTargets: ProductivityTargets) => {
    try {
      await setDoc(doc(db, 'productivity_targets', 'targets'), newTargets);
    } catch (error) {
      console.error("Error setting targets:", error);
    }
  };

  return (
    <ProductivityContext.Provider value={{ 
      dutyReports, 
      statsReports, 
      addStatsReport,
      updateStatsReport,
      deleteStatsReport,
      targets, 
      setTargets, 
      avgTreatmentDays, 
      setAvgTreatmentDays: setAvgTreatmentDaysState 
    }}>
      {children}
    </ProductivityContext.Provider>
  );
};

export const useProductivity = () => {
  const context = useContext(ProductivityContext);
  if (!context) throw new Error('useProductivity must be used within ProductivityProvider');
  return context;
};
