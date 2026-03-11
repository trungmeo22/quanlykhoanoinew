import React, { createContext, useContext, useState, useEffect } from 'react';
import { DailyDutyReport, DailyStatisticsReport, ProductivityTargets } from '../types';
import { db, auth } from '../firebase';
import { collection, onSnapshot, addDoc, deleteDoc, doc, setDoc, getDocs } from 'firebase/firestore';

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

    const unsubDuty = onSnapshot(collection(db, 'daily_duty_reports'), (snapshot) => {
      setDutyReportsState(snapshot.docs.map(d => d.data() as DailyDutyReport));
    });

    const unsubStats = onSnapshot(collection(db, 'daily_statistics_reports'), (snapshot) => {
      setStatsReportsState(snapshot.docs.map(d => d.data() as DailyStatisticsReport));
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

  const setDutyReports = async (reports: DailyDutyReport[]) => {
    try {
      const snapshot = await getDocs(collection(db, 'daily_duty_reports'));
      for (const docSnap of snapshot.docs) {
        await deleteDoc(docSnap.ref);
      }
      for (const report of reports) {
        await addDoc(collection(db, 'daily_duty_reports'), report);
      }
    } catch (error) {
      console.error("Error setting duty reports:", error);
    }
  };

  const setStatsReports = async (reports: DailyStatisticsReport[]) => {
    try {
      const snapshot = await getDocs(collection(db, 'daily_statistics_reports'));
      for (const docSnap of snapshot.docs) {
        await deleteDoc(docSnap.ref);
      }
      for (const report of reports) {
        await addDoc(collection(db, 'daily_statistics_reports'), report);
      }
    } catch (error) {
      console.error("Error setting stats reports:", error);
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
