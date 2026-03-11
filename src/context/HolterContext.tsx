import React, { createContext, useContext, useState, useEffect } from 'react';
import { HolterRecord } from '../types';
import { db, auth } from '../firebase';
import { collection, onSnapshot, query, where } from 'firebase/firestore';

interface HolterContextType {
  haRecords: HolterRecord[];
  setHaRecords: React.Dispatch<React.SetStateAction<HolterRecord[]>>;
  ecgRecords: HolterRecord[];
  setEcgRecords: React.Dispatch<React.SetStateAction<HolterRecord[]>>;
}

const HolterContext = createContext<HolterContextType | undefined>(undefined);

export function HolterProvider({ children }: { children: React.ReactNode }) {
  const [haRecords, setHaRecords] = useState<HolterRecord[]>([]);
  const [ecgRecords, setEcgRecords] = useState<HolterRecord[]>([]);

  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      setIsAuthReady(!!user);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!isAuthReady) {
      setHaRecords([]);
      setEcgRecords([]);
      return;
    }

    const haQuery = query(collection(db, 'holter_records'), where('type', '==', 'HA'));
    const unsubscribeHa = onSnapshot(haQuery, (snapshot) => {
      setHaRecords(snapshot.docs.map(d => ({ ...d.data(), id: d.id } as HolterRecord)));
    }, (error) => {
      console.error("Error fetching HA records:", error);
    });

    const ecgQuery = query(collection(db, 'holter_records'), where('type', '==', 'ECG'));
    const unsubscribeEcg = onSnapshot(ecgQuery, (snapshot) => {
      setEcgRecords(snapshot.docs.map(d => ({ ...d.data(), id: d.id } as HolterRecord)));
    }, (error) => {
      console.error("Error fetching ECG records:", error);
    });

    return () => {
      unsubscribeHa();
      unsubscribeEcg();
    };
  }, [isAuthReady]);
  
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
